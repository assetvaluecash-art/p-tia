"""Business-facing Knowledge Impact Report for one ingestion run."""
from __future__ import annotations

import html
import re
from datetime import datetime
from pathlib import Path, PurePosixPath, PureWindowsPath
from typing import Any

from kbfabric_ingest.utils.logger import get_logger

STAGE_LABELS: dict[str, str] = {
    "run.queued": "Ingestion queued",
    "run.validated": "Scope confirmed",
    "context.frozen": "Knowledge context locked",
    "dependencies.ready": "AI services ready",
    "documents.parsed": "Sources read",
    "blocks.prepared": "Content organized",
    "privacy.applied": "Privacy safeguards applied",
    "lane2.pass1": "Document intent understood",
    "lane2.pass2": "Business knowledge extracted",
    "ontology.admission": "Ontology alignment checked",
    "entity.mapping": "Knowledge matched to your graph",
    "relationship.resolution": "Connections explored",
    "admission.plan": "Admission decisions prepared",
    "stores.write": "Knowledge published",
    "run.verify_report": "Run evidence ready",
}

HITL_MODE_LABELS = {
    "review_all": "Review All",
    "review_ambiguous": "Review Ambiguous",
    "auto_write": "Auto Write",
}

# Refreshable sections are delimited so the download route can replace them
# with the latest persisted HITL/audit state without regenerating the report.
_SECTIONS = ("next-step", "review", "provenance")


def _marker(name: str, edge: str) -> str:
    return f"<!-- kf-report:{name}:{edge} -->"


def _esc(value: Any) -> str:
    return html.escape("" if value is None else str(value))


def _int(value: Any) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def _num(value: Any) -> str:
    return f"{_int(value):,}"


def _plural(count: int, singular: str, plural: str | None = None) -> str:
    return singular if count == 1 else (plural or singular + "s")


def _text_time(value: Any) -> str:
    if isinstance(value, datetime):
        return value.isoformat()
    return "" if value is None else str(value)


def _basename(path: Any) -> str:
    text = str(path or "")
    if not text:
        return ""
    return PureWindowsPath(PurePosixPath(text).name).name


def _field(item: Any, name: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(name, default)
    return getattr(item, name, default)


def _humanize(value: Any) -> str:
    return str(value or "").replace("_", " ").strip().upper()


class UnifiedIngestionReportGenerator:
    """Generate the single-page Knowledge Impact Report (``{job_id}.html``)."""

    def __init__(self) -> None:
        self.logger = get_logger(__name__)

    def generate(
        self,
        *,
        domain: str,
        timestamp: str,
        job_id: str | None,
        run_summary: dict[str, Any],
        document_metrics: list[Any] | None,
        semantic_html: str,
        audit_html: str,
        kg_html: str,
        json_report_path: str | None,
        log_file_path: str | None,
        output_dir: Path | None = None,
    ) -> str:
        """Write the report and return its path.

        ``semantic_html``, ``audit_html``, ``kg_html``, ``json_report_path`` and
        ``log_file_path`` are accepted for caller compatibility. Their technical
        content is intentionally not embedded in the business report.
        """
        output_dir = output_dir or Path("reports")
        output_dir.mkdir(parents=True, exist_ok=True)

        run_summary = run_summary or {}
        job_details = run_summary.get("job_details") or {}
        report_base = job_id or f"ingestion_{domain}_{timestamp}"
        run_label = job_id or report_base

        hitl_summary = job_details.get("hitl_summary") or {}
        hitl_mode = run_summary.get("hitl_mode") or job_details.get("hitl_mode")
        audit_events = job_details.get("review_audit") or []
        snapshot_at = job_details.get("audit_snapshot_at") or timestamp
        provenance = self._provenance_values(run_summary, job_details)

        body = "\n".join([
            self._result_section(run_summary, hitl_summary),
            self._impact_section(domain, timestamp, run_summary, job_details, document_metrics, hitl_summary),
            self._stores_section(run_summary),
            self._wrap("next-step", self._next_step_section(run_summary, hitl_summary)),
            self._wrap("review", self._review_section(hitl_mode, hitl_summary, audit_events, snapshot_at)),
            self._paths_section(run_summary.get("sample_kg_paths") or []),
            self._coverage_section(document_metrics or []),
            self._journey_section(job_details.get("stages") or []),
            self._details_section(run_summary, provenance),
        ])

        report = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Knowledge Impact Report · {_esc(run_label)}</title>
  <style>{self._css()}</style>
</head>
<body>
  <main class="report">
{body}
    <footer class="footer">
      <div class="brand">Maveric Pulse AI · Knowledge Fabric</div>
      <div>Generated for run {_esc(run_label)}</div>
    </footer>
  </main>
</body>
</html>"""

        report_path = output_dir / f"{report_base}.html"
        report_path.write_text(report, encoding="utf-8")
        self.logger.info("Generated knowledge impact report", path=str(report_path))
        return str(report_path)

    def refresh_audit_sections(
        self,
        report_file: Path | str,
        run_details: dict[str, Any],
        audit_events: list[dict[str, Any]],
        snapshot_at: str,
    ) -> bool:
        """Replace the HITL and provenance sections with persisted state.

        Returns False when the report predates the refreshable layout.
        """
        path = Path(report_file)
        content = path.read_text(encoding="utf-8")
        if not all(_marker(name, "start") in content for name in _SECTIONS):
            return False

        run_details = run_details or {}
        hitl_summary = run_details.get("hitl_summary") or {}
        replacements = {
            "next-step": self._next_step_section({"status": run_details.get("status")}, hitl_summary),
            "review": self._review_section(
                run_details.get("hitl_mode"), hitl_summary, audit_events or [], snapshot_at,
            ),
            "provenance": self._provenance_section(
                self._provenance_values({"scope": run_details}, run_details)
            ),
        }
        for name, section in replacements.items():
            pattern = re.compile(
                re.escape(_marker(name, "start")) + r".*?" + re.escape(_marker(name, "end")),
                flags=re.DOTALL,
            )
            content = pattern.sub(lambda _match, s=section, n=name: self._wrap(n, s), content, count=1)
        path.write_text(content, encoding="utf-8")
        return True

    # ------------------------------------------------------------------ sections

    def _wrap(self, name: str, section: str) -> str:
        return f"{_marker(name, 'start')}\n{section}\n{_marker(name, 'end')}"

    def _counts(self, run_summary: dict[str, Any], hitl_summary: dict[str, Any]) -> dict[str, int]:
        admission = run_summary.get("kg_admission") or {}
        stores = run_summary.get("store_write_summary") or {}
        neo4j = stores.get("neo4j") or {}
        pending = hitl_summary.get("pending_decisions")
        if pending is None:
            pending = admission.get("hitl_queued", 0)
        return {
            "files": _int(run_summary.get("total_files")),
            "blocks": _int(run_summary.get("total_blocks")),
            "entities_extracted": _int(run_summary.get("entities_extracted")),
            "relationships_extracted": _int(run_summary.get("relationships_extracted")),
            "entities_admitted": _int(admission.get("entities_admitted")),
            "relationships_admitted": _int(admission.get("relationships_admitted")),
            "nodes_written": _int(neo4j.get("nodes_written")),
            "relationships_written": _int(neo4j.get("relationships_written")),
            "pending": _int(pending),
        }

    def _result_section(self, run_summary: dict[str, Any], hitl_summary: dict[str, Any]) -> str:
        c = self._counts(run_summary, hitl_summary)
        neo4j = (run_summary.get("store_write_summary") or {}).get("neo4j") or {}
        written_label = (
            "WRITTEN · VERIFIED" if neo4j.get("verification_status") == "VERIFIED"
            else "WRITTEN · WRITER-REPORTED"
        )
        cards = "".join(
            f"""<div class="card"><div class="card-label">{_esc(label)}</div>
<div class="card-value">{_num(value)}</div><div class="card-note">{_esc(note)}</div></div>"""
            for label, value, note in (
                ("Entities admitted", c["entities_admitted"], "Knowledge entities accepted by the admission policy"),
                ("Relationships admitted", c["relationships_admitted"], "Connections accepted after endpoint checks"),
                ("Items for review", c["pending"], "Pending HITL decisions"),
                ("Source blocks", c["blocks"], "Processed content units"),
            )
        )
        funnel = "".join(
            f"""<div class="funnel-step"><div class="eyebrow">{_esc(label)}</div>
<div class="funnel-value">{_esc(value)}</div></div>"""
            for label, value in (
                ("EXTRACTED", f"{_num(c['entities_extracted'])} entities · {_num(c['relationships_extracted'])} relationships"),
                ("ADMITTED", f"{_num(c['entities_admitted'])} entities · {_num(c['relationships_admitted'])} relationships"),
                (written_label, f"{_num(c['nodes_written'])} nodes · {_num(c['relationships_written'])} relationships"),
            )
        )
        return f"""<section class="panel hero">
  <div class="eyebrow">THE RESULT</div>
  <h2>Knowledge made useful</h2>
  <p class="muted">Extracted, admitted, and reviewed counts are shown separately.</p>
  <div class="cards">{cards}</div>
  <div class="funnel">{funnel}</div>
</section>"""

    def _impact_section(
        self,
        domain: str,
        timestamp: str,
        run_summary: dict[str, Any],
        job_details: dict[str, Any],
        document_metrics: list[Any] | None,
        hitl_summary: dict[str, Any],
    ) -> str:
        scope = run_summary.get("scope") or {}
        crumbs = [
            scope.get("customer_name") or scope.get("customer_id"),
            scope.get("industry_id"),
            scope.get("domain_id") or domain,
            scope.get("product_line_name") or scope.get("product_line_id"),
        ]
        breadcrumb = " › ".join(_esc(part) for part in crumbs if part)

        sources = [
            _basename(_field(metric, "document_path"))
            for metric in (document_metrics or [])
        ]
        sources = [name for name in sources if name]
        sources_html = "".join(f"<div class='source'>{_esc(name)}</div>" for name in sources)

        c = self._counts(run_summary, hitl_summary)
        files = c["files"] or len(sources)
        narrative = (
            f"{_num(files)} source {_plural(files, 'file')} produced {_num(c['blocks'])} content "
            f"{_plural(c['blocks'], 'block')} and {_num(c['entities_admitted'])} admitted "
            f"{_plural(c['entities_admitted'], 'entity', 'entities')} with "
            f"{_num(c['relationships_admitted'])} admitted "
            f"{_plural(c['relationships_admitted'], 'relationship')}."
        )
        if c["pending"]:
            verb = "awaits" if c["pending"] == 1 else "await"
            narrative += f" {_num(c['pending'])} {_plural(c['pending'], 'item')} {verb} reviewer attention."

        meta = [
            ("Run", job_details.get("run_id") or run_summary.get("job_id")),
            ("Batch", job_details.get("ingestion_batch_id")),
        ]
        meta_html = " ".join(
            f"<span class='meta'><b>{_esc(label)}</b> {_esc(value)}</span>"
            for label, value in meta if value
        )
        status = self._display_status(run_summary, c["pending"])
        return f"""<section class="panel">
  <div class="eyebrow">BUSINESS IMPACT</div>
  <h1>Knowledge Impact Report</h1>
  <p class="muted">What this run added, what needs review, and what happens next.</p>
  {f'<div class="breadcrumb">{breadcrumb}</div>' if breadcrumb else ''}
  {sources_html}
  <p>{_esc(narrative)}</p>
  <div class="meta-row">{meta_html} <span class="meta">{_esc(timestamp)}</span></div>
  <div class="status status-{_esc(status['tone'])}">{_esc(status['label'])}</div>
</section>"""

    def _display_status(self, run_summary: dict[str, Any], pending: int) -> dict[str, str]:
        raw = str(run_summary.get("status") or "").strip()
        upper = raw.upper()
        if upper in {"ERROR", "FAILED", "FAILURE"} or run_summary.get("error"):
            return {"label": "COMPLETED WITH ERRORS" if upper not in {"FAILED", "FAILURE"} else "FAILED", "tone": "bad"}
        if pending or upper == "COMPLETED_WITH_REVIEW_PENDING":
            return {"label": "COMPLETED WITH REVIEW PENDING", "tone": "warn"}
        if upper in {"", "SUCCESS", "SUCCEEDED", "COMPLETED"}:
            return {"label": "COMPLETED", "tone": "good"}
        return {"label": _humanize(raw), "tone": "neutral"}

    def _stores_section(self, run_summary: dict[str, Any]) -> str:
        stores = run_summary.get("store_write_summary") or {}
        weaviate = stores.get("weaviate") or {}
        neo4j = stores.get("neo4j") or {}
        statuses = {str(weaviate.get("status") or ""), str(neo4j.get("status") or "")}
        verified = neo4j.get("verification_status") == "VERIFIED"
        neo4j_ok = neo4j.get("status") == "SUCCEEDED"

        if "FAILED" in statuses or (neo4j_ok and not verified):
            banner = ("warn", "Reconciliation needs attention")
        elif stores:
            banner = ("good", "✓ Store outcomes recorded")
        else:
            banner = ("neutral", "Store outcomes not recorded for this run")

        if neo4j_ok and verified:
            neo4j_note = "Customer/product-line/batch read-back verified"
        elif neo4j_ok:
            neo4j_note = "Writer-reported · scoped read-back unavailable"
        else:
            neo4j_note = _esc(neo4j.get("reason") or neo4j.get("error_code") or "")

        rows = f"""
  <div class="store"><div class="store-head"><b>Weaviate</b><span class="pill">{_esc(weaviate.get('status') or 'NOT RECORDED')}</span></div>
    <div class="store-value">{_num(weaviate.get('chunks_written'))}</div><div class="muted">source blocks</div></div>
  <div class="store"><div class="store-head"><b>Neo4j</b><span class="pill">{_esc(neo4j.get('status') or 'NOT RECORDED')}</span></div>
    <div class="store-value">{_num(neo4j.get('nodes_written'))} nodes · {_num(neo4j.get('relationships_written'))} relationships</div>
    <div class="muted">{_esc(neo4j_note)}</div></div>"""
        return f"""<section class="panel">
  <div class="eyebrow">PUBLISHING</div>
  <h2>Knowledge stores</h2>
  <div class="banner banner-{banner[0]}">{_esc(banner[1])}</div>
  <div class="stores">{rows}</div>
  <p class="fine">These are run-scoped results, never total graph or vector-store inventory counts. Neo4j values are
  distinct graph objects confirmed by customer, product-line, and batch provenance when read-back verification is
  available; otherwise they are explicitly writer-reported.</p>
</section>"""

    def _next_step_section(self, run_summary: dict[str, Any], hitl_summary: dict[str, Any]) -> str:
        pending = _int(hitl_summary.get("pending_decisions"))
        pending_writes = _int(hitl_summary.get("pending_writes"))
        failed_writes = _int(hitl_summary.get("failed_writes"))
        status = str(run_summary.get("status") or "").upper()
        if status in {"ERROR", "FAILED"}:
            step = "Review the failure details and resume or resubmit the run."
        elif pending:
            step = f"Review {_num(pending)} pending HITL {_plural(pending, 'item')} in the scoped review queue."
        elif failed_writes:
            step = f"Retry {_num(failed_writes)} failed approved HITL {_plural(failed_writes, 'write')}."
        elif pending_writes:
            step = f"{_num(pending_writes)} approved {_plural(pending_writes, 'write')} are waiting to be published."
        else:
            step = "No action required. The admitted knowledge is available to downstream retrieval."
        return f"""<section class="panel">
  <div class="eyebrow">WHAT NOW</div>
  <h2>Recommended next step</h2>
  <p>{_esc(step)}</p>
</section>"""

    def _review_section(
        self,
        hitl_mode: Any,
        hitl_summary: dict[str, Any],
        audit_events: list[dict[str, Any]],
        snapshot_at: Any,
    ) -> str:
        mode = HITL_MODE_LABELS.get(str(hitl_mode or ""), _humanize(hitl_mode).title() or "Not recorded")
        tiles = "".join(
            f"<div class='tile'><div class='tile-value'>{_num(value)}</div><div class='muted'>{_esc(label)}</div></div>"
            for label, value in (
                ("Pending", hitl_summary.get("pending_decisions")),
                ("Approved", hitl_summary.get("approved_decisions")),
                ("Rejected", hitl_summary.get("rejected_decisions")),
                ("Approved writes pending", hitl_summary.get("pending_writes")),
            )
        )
        if audit_events:
            rows = "".join(self._audit_row(event) for event in audit_events)
            table = f"""<table><thead><tr><th>When</th><th>Review item</th><th>Action</th><th>Actor</th>
<th>Decision / write</th></tr></thead><tbody>{rows}</tbody></table>"""
        else:
            table = "<p class='muted'>No reviewer actions recorded for this run yet.</p>"
        return f"""<section class="panel">
  <div class="eyebrow">HUMAN REVIEW</div>
  <h2>Reviewer decisions</h2>
  <div class="policy">{_esc(mode)}</div>
  <div class="tiles">{tiles}</div>
  <h3>Audited actions</h3>
  {table}
  <p class="fine">This report summarizes the review state captured for this run. HITL activity shown through {_esc(_text_time(snapshot_at))}.</p>
</section>"""

    def _audit_row(self, event: dict[str, Any]) -> str:
        if event.get("event_type") == "WRITE_EXECUTION":
            details = event.get("event_details_json") or {}
            outcome = self._write_outcome(details.get("write_status"), details.get("write_result"))
        else:
            outcome = _esc(event.get("status_after"))
        return (
            "<tr>"
            f"<td>{_esc(_text_time(event.get('created_at')))}</td>"
            f"<td>{_esc(event.get('short_summary') or event.get('review_id'))}</td>"
            f"<td>{_esc(_humanize(event.get('action')))}</td>"
            f"<td>{_esc(event.get('reviewer_id'))}</td>"
            f"<td>{outcome}</td>"
            "</tr>"
        )

    def _write_outcome(self, status: Any, result: Any) -> str:
        parts = [str(status or "")]
        if isinstance(result, dict):
            counts = ", ".join(f"{key}: {value}" for key, value in result.items() if value not in (None, 0, "", [], {}))
            if counts:
                parts.append(counts)
        return _esc(" · ".join(part for part in parts if part))

    def _paths_section(self, paths: list[dict[str, Any]]) -> str:
        if not paths:
            body = "<p class='muted'>No graph connections were sampled for this run.</p>"
        else:
            body = "".join(
                f"<div class='path'>{_esc(p.get('from_name'))} <span class='rel'>· {_esc(p.get('rel_type'))} ·</span> {_esc(p.get('to_name'))}</div>"
                for p in paths[:10]
            )
        return f"""<section class="panel">
  <div class="eyebrow">KNOWLEDGE PREVIEW</div>
  <h2>Connections introduced</h2>
  <p class="muted">Representative graph paths sampled after publishing. Use the scoped Atlas view for full exploration.</p>
  {body}
</section>"""

    def _coverage_section(self, document_metrics: list[Any]) -> str:
        if not document_metrics:
            body = "<p class='muted'>No per-document metrics were recorded for this run.</p>"
        else:
            rows = "".join(
                "<tr>"
                f"<td>{_esc(_basename(_field(m, 'document_path')))}</td>"
                f"<td>{_num(_field(m, 'total_blocks'))}</td>"
                f"<td>{_num(_field(m, 'successful_blocks'))}</td>"
                f"<td>{_num(_field(m, 'failed_blocks'))}</td>"
                f"<td>{_num(_field(m, 'total_entities'))}</td>"
                f"<td>{_num(_field(m, 'total_relationships'))}</td>"
                "</tr>"
                for m in document_metrics
            )
            body = f"""<table><thead><tr><th>Source</th><th>Blocks</th><th>Successful</th><th>Failed</th>
<th>Entities</th><th>Relationships</th></tr></thead><tbody>{rows}</tbody></table>"""
        return f"""<section class="panel">
  <div class="eyebrow">SOURCE COVERAGE</div>
  <h2>Documents processed</h2>
  {body}
</section>"""

    def _journey_section(self, stages: list[dict[str, Any]]) -> str:
        if not stages:
            body = "<p class='muted'>Stage timeline was not recorded for this run.</p>"
        else:
            items = []
            for stage in stages:
                stage_id = str(stage.get("stage_id") or "")
                status = str(stage.get("status") or "PENDING")
                duration = stage.get("duration_ms")
                detail = status
                if isinstance(duration, (int, float)):
                    detail += f" · {duration / 1000:.1f}s"
                items.append(
                    f"<li class='stage stage-{_esc(status.lower())}'><b>{_esc(STAGE_LABELS.get(stage_id, stage_id))}</b>"
                    f"<span>{_esc(detail)}</span></li>"
                )
            body = f"<ol class='journey'>{''.join(items)}</ol>"
        return f"""<section class="panel">
  <div class="eyebrow">THE JOURNEY</div>
  <h2>From source to knowledge</h2>
  {body}
</section>"""

    def _details_section(self, run_summary: dict[str, Any], provenance: list[tuple[str, Any]]) -> str:
        admission = run_summary.get("kg_admission") or {}
        breakdown_rows = "".join(
            f"<tr><td>{_esc(label)}</td><td>{_num(admission.get(key))}</td></tr>"
            for key, label in (
                ("blocks_seen", "Blocks evaluated"),
                ("blocks_kg_eligible", "Blocks eligible for the graph"),
                ("entities_mapped", "Entities mapped"),
                ("write_now", "Entities written immediately"),
                ("hitl_queued", "Entities sent to review"),
                ("rejected", "Entities rejected"),
                ("relationships_resolved", "Relationships with resolved endpoints"),
                ("relationships_unresolved", "Relationships with unresolved endpoints"),
                ("relationships_withheld", "Relationships withheld"),
            )
            if key in admission
        ) or "<tr><td colspan='2'>No admission breakdown was recorded.</td></tr>"

        errors = run_summary.get("errors") or []
        error_html = ""
        if errors:
            error_rows = "".join(
                f"<tr><td>{_esc(item.get('step'))}</td><td>{_esc(item.get('error'))}</td></tr>"
                for item in errors if isinstance(item, dict)
            )
            error_html = f"""<details><summary>Issues recorded during the run</summary>
<table><thead><tr><th>Step</th><th>Detail</th></tr></thead><tbody>{error_rows}</tbody></table></details>"""

        return f"""<section class="panel">
  <details><summary>Decision and admission breakdown</summary>
    <table><tbody>{breakdown_rows}</tbody></table>
  </details>
  {self._wrap("provenance", self._provenance_section(provenance))}
  {error_html}
</section>"""

    def _provenance_values(self, run_summary: dict[str, Any], job_details: dict[str, Any]) -> list[tuple[str, Any]]:
        scope = run_summary.get("scope") or {}
        pick = lambda key: job_details.get(key) or scope.get(key)  # noqa: E731
        return [
            ("Submitted by", pick("submitted_by")),
            ("Auth source", pick("auth_source")),
            ("Submitted at", _text_time(pick("submitted_at"))),
            ("Customer", pick("customer_id")),
            ("Tenant", pick("tenant_id")),
            ("Industry", pick("industry_id")),
            ("Domain", pick("domain_id")),
            ("Product line", pick("product_line_id")),
            ("Customer ontology version", pick("customer_ontology_version")),
            ("Canonical ontology version", pick("canonical_ontology_version")),
            ("Extraction policy version", pick("extraction_policy_version")),
            ("Review policy", pick("hitl_mode") or run_summary.get("hitl_mode")),
            ("Run", pick("run_id")),
            ("Batch", pick("ingestion_batch_id")),
        ]

    def _provenance_section(self, values: list[tuple[str, Any]]) -> str:
        rows = "".join(
            f"<tr><td>{_esc(label)}</td><td>{_esc(value)}</td></tr>"
            for label, value in values if value not in (None, "")
        ) or "<tr><td colspan='2'>No provenance was recorded.</td></tr>"
        return f"""<details><summary>Run provenance and audit context</summary>
    <table><tbody>{rows}</tbody></table>
  </details>"""

    def _css(self) -> str:
        return """
:root { --navy:#0B1F3B; --magenta:#B0006D; --border:#D7DCE3; --soft:#F7F8FA; --text:#111111; --muted:#4B5563;
        --good:#137333; --warn:#B26A00; --bad:#B42318; }
* { box-sizing: border-box; }
body { margin:0; background:#F2F4F7; color:var(--text); font-family:"Segoe UI", Arial, sans-serif; line-height:1.45; }
.report { max-width:1080px; margin:0 auto; padding:32px 24px 48px; }
.panel { background:#FFFFFF; border:1px solid var(--border); border-radius:14px; padding:24px 28px; margin:0 0 18px; }
.hero { border-top:4px solid var(--magenta); }
.eyebrow { font-size:11px; font-weight:700; letter-spacing:.18em; color:var(--magenta); }
h1 { color:var(--navy); font-size:30px; margin:6px 0 4px; }
h2 { color:var(--navy); font-size:22px; margin:6px 0 6px; }
h3 { color:var(--navy); font-size:15px; margin:20px 0 8px; }
p { margin:8px 0; }
.muted { color:var(--muted); }
.fine { color:var(--muted); font-size:12px; margin-top:14px; }
.cards { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; margin-top:16px; }
.card { background:var(--soft); border:1px solid var(--border); border-radius:10px; padding:14px; }
.card-label { font-size:12px; font-weight:600; color:var(--muted); }
.card-value { font-size:34px; font-weight:700; color:var(--navy); margin:4px 0; }
.card-note { font-size:12px; color:var(--muted); }
.funnel { display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-top:16px; }
.funnel-step { border-left:3px solid var(--navy); padding:6px 12px; }
.funnel-value { font-weight:600; margin-top:4px; }
.breadcrumb { color:var(--navy); font-weight:600; margin:10px 0 4px; }
.source { font-family:Consolas, monospace; font-size:13px; color:var(--muted); }
.meta-row { display:flex; flex-wrap:wrap; gap:14px; font-size:13px; color:var(--muted); margin-top:10px; }
.status { display:inline-block; margin-top:14px; padding:6px 12px; border-radius:999px; font-size:12px; font-weight:700; letter-spacing:.06em; }
.status-good, .banner-good { background:#E6F4EA; color:var(--good); }
.status-warn, .banner-warn { background:#FFF4E5; color:var(--warn); }
.status-bad { background:#FDECEA; color:var(--bad); }
.status-neutral, .banner-neutral { background:var(--soft); color:var(--muted); }
.banner { padding:10px 14px; border-radius:8px; font-weight:600; margin:12px 0; }
.stores { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.store { border:1px solid var(--border); border-radius:10px; padding:14px; }
.store-head { display:flex; justify-content:space-between; align-items:center; }
.store-value { font-size:20px; font-weight:700; color:var(--navy); margin-top:8px; }
.pill { font-size:11px; font-weight:700; padding:3px 8px; border-radius:999px; background:var(--soft); color:var(--navy); }
.policy { display:inline-block; font-weight:700; color:var(--navy); background:var(--soft); padding:4px 10px; border-radius:6px; }
.tiles { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; margin-top:12px; }
.tile { background:var(--soft); border-radius:10px; padding:12px; text-align:center; }
.tile-value { font-size:26px; font-weight:700; color:var(--navy); }
table { width:100%; border-collapse:collapse; font-size:13px; margin-top:8px; }
th { text-align:left; font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:var(--muted);
     border-bottom:2px solid var(--border); padding:8px; }
td { border-bottom:1px solid var(--border); padding:8px; vertical-align:top; word-break:break-word; }
.path { padding:10px 12px; border:1px solid var(--border); border-radius:8px; margin:8px 0; font-weight:600; color:var(--navy); }
.rel { color:var(--magenta); font-weight:700; font-size:12px; }
.journey { list-style:none; padding:0; margin:8px 0 0; display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; }
.stage { border:1px solid var(--border); border-left:4px solid var(--muted); border-radius:8px; padding:10px 12px;
         display:flex; flex-direction:column; gap:2px; font-size:13px; }
.stage span { color:var(--muted); font-size:12px; }
.stage-succeeded { border-left-color:var(--good); }
.stage-running, .stage-retry_wait { border-left-color:var(--warn); }
.stage-failed { border-left-color:var(--bad); }
details { border-top:1px solid var(--border); padding:12px 0; }
details:first-child { border-top:none; }
summary { cursor:pointer; font-weight:700; color:var(--navy); }
.footer { text-align:center; color:var(--muted); font-size:12px; margin-top:24px; }
.brand { font-weight:700; color:var(--navy); }
@media print { body { background:#FFFFFF; } .panel { break-inside:avoid; } details { display:block; } }
@media (max-width: 760px) { .cards, .tiles, .journey { grid-template-columns:1fr 1fr; } .funnel, .stores { grid-template-columns:1fr; } }
"""
