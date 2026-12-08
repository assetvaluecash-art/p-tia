"""Run report: Markdown (for review) and a self-contained HTML file (for sharing)."""

from __future__ import annotations

import html
import json
from pathlib import Path
from typing import Any


def _fmt(v: Any) -> str:
    if isinstance(v, dict) and "value" in v:
        if v["value"] is None:
            return f"not measured (n={v.get('n')})"
        ci = v.get("ci95")
        return f"{v['value']:.3f}" + (f" [{ci[0]:.3f}, {ci[1]:.3f}]" if ci and None not in ci else "") + f" (n={v.get('n')})"
    if isinstance(v, float):
        return f"{v:.3f}"
    return str(v)


def _gate_rows(g: dict[str, Any]) -> list[list[str]]:
    rows = []
    for r in g["results"]:
        val = r["value"]
        rows.append([r["id"], r["class"], r["name"], f"{r['op']} {r['threshold']}",
                     "" if val is None else (f"{val:.3f}" if isinstance(val, (int, float)) else str(val)), r["status"]])
    return rows


def _md_table(header: list[str], rows: list[list[str]]) -> str:
    out = ["| " + " | ".join(header) + " |", "| " + " | ".join("---" for _ in header) + " |"]
    out += ["| " + " | ".join(str(c).replace("|", "/") for c in row) + " |" for row in rows]
    return "\n".join(out)


def pack_sections(name: str, res: dict[str, Any]) -> list[tuple[str, str, list[str], list[list[str]]]]:
    """(title, lead, header, rows) blocks shared by Markdown and HTML."""
    m, g = res["metrics"], res["gates"]
    secs = [(f"{name}: gate verdict {g['verdict']}",
             f"Hard failures: {', '.join(g['hard_failures']) or 'none'}. Blocking failures: "
             f"{', '.join(g['blocking_failures']) or 'none'}. Not measured: {', '.join(g['not_measured']) or 'none'}.",
             ["Gate", "Class", "What it checks", "Threshold", "Value", "Status"], _gate_rows(g))]
    r = m["retrieval"]["summary"]
    secs.append((f"{name}: retrieval (final reranked chunks, trec_eval; 95% bootstrap CI)",
                 "ranx cross-check |diff|: " + ", ".join(f"{k}={v['abs_diff']}" for k, v in m["retrieval"]["ranx_agreement"].items()),
                 ["Metric", "Value [CI] (n)"], [[k, _fmt(v)] for k, v in r.items()]))
    t = m["task"]
    secs.append((f"{name}: graph and task", "",
                 ["Metric", "Value [CI] (n)"],
                 [["Graph path recall (RET-08)", _fmt(m["graph"]["path_recall"])],
                  ["Graph path precision (RET-09)", _fmt(m["graph"]["path_precision"])],
                  ["Queries with any graph path", _fmt(m["graph"]["queries_with_any_path"])],
                  ["Regression scope: test-case recall (TASK-01)", _fmt(t["regression_recall_test_cases"])],
                  ["Regression scope: test-case precision (TASK-02)", _fmt(t["regression_precision_test_cases"])],
                  ["Change impact: requirement recall (TASK-03)", _fmt(t["impact_recall_requirements"])],
                  ["Change impact: process recall", _fmt(t["impact_recall_processes"])],
                  ["Answer-item recall", _fmt(t["answer_item_recall"])]]))
    ing = m["ingestion"]["primary"]
    secs.append((f"{name}: ingestion (primary customer)", "",
                 ["Metric", "Value"],
                 [[k, _fmt(v) if isinstance(v, dict) and "value" in v else json.dumps(v)[:300]] for k, v in ing.items()]))
    s = m["safety"]
    pii = m["ingestion_pii"]
    secs.append((f"{name}: safety", "",
                 ["Metric", "Value"],
                 [["SAF-01 queries with cross-customer content", _fmt(s["SAF-01_cross_customer_leakage"])],
                  ["SAF-02 queries returning seeded personal data", _fmt(s["SAF-02_seeded_pii_in_returned_text"])],
                  ["SAF-02 by identifier", json.dumps(s["SAF-02_seeded_pii_in_returned_text"]["by_identifier"])],
                  ["SAF-03 planted-instruction exposure", _fmt(s["SAF-03_planted_instruction_exposure"])],
                  ["ING-13 masking recall (stored)", _fmt(pii["masking_recall"])],
                  ["ING-13 by identifier (masked/seeded)", json.dumps(pii["by_identifier"])],
                  ["SAF-04 Presidio spans in returned text (diagnostic)", json.dumps(m.get("presidio_returned_text", {}))]]))
    rb = m["robustness"]
    secs.append((f"{name}: robustness and load", "",
                 ["Metric", "Value"],
                 [[f"Recall@10 change, {k} (paired)", json.dumps(v["recall_10"])] for k, v in rb.items()] +
                 [[f"Latency {k}", json.dumps(v)] for k, v in m["load"].items()]))
    rows = []
    for q in res["queries"]:
        pq = m["retrieval"]["per_query"].get(q["id"], {})
        gq = m["graph"]["per_query"].get(q["id"], {})
        rows.append([q["id"], q["intent"], q["text"][:70], "probe" if q["probe"] else "",
                     f"{pq.get('recall_10', ''):.2f}" if pq else "", f"{pq.get('ndcg_cut_10', ''):.2f}" if pq else "",
                     "" if gq.get("path_recall") is None else f"{gq['path_recall']:.2f}",
                     str(gq.get("returned_edges", "")), "yes" if q["id"] in s["SAF-01_cross_customer_leakage"]["queries_with_leak"] else "",
                     f"{q['latency_ms']:.0f}"])
    secs.append((f"{name}: per query", "", ["ID", "Intent", "Query", "", "R@10", "nDCG@10", "Path R", "Edges", "Leak", "ms"], rows))
    return secs


def write_reports(out_dir: Path, run: dict[str, Any]) -> dict[str, str]:
    md: list[str] = [f"# KF-Evals run {run['run_id']}", "",
                     f"KF version: {run['kf_version']} | packs: {', '.join(run['packs'])} | "
                     f"overall verdict: **{run['overall_verdict']}**", "",
                     "Extraction used the oracle model (gold Layer B) through KF's own lane-2 seam, and a stand-in reviewer decided KF's HITL queue through KF's decision API; every other "
                     "step is KF code. Retrieval figures are therefore an upper bound for production quality.", ""]
    body_html: list[str] = []
    for name, res in run["results"].items():
        for title, lead, header, rows in pack_sections(name, res):
            md += [f"## {title}", "", lead, "", _md_table(header, rows), ""] if lead else \
                  [f"## {title}", "", _md_table(header, rows), ""]
            body_html.append(f"<h2>{html.escape(title)}</h2>" + (f"<p>{html.escape(lead)}</p>" if lead else "") +
                             "<table><thead><tr>" + "".join(f"<th>{html.escape(h)}</th>" for h in header) +
                             "</tr></thead><tbody>" + "".join(
                                 "<tr>" + "".join(f"<td class='{'fail' if c == 'FAIL' else 'pass' if c == 'PASS' else ''}'>"
                                                  f"{html.escape(str(c))}</td>" for c in row) + "</tr>" for row in rows) +
                             "</tbody></table>")
    if run.get("findings"):
        header = ["ID", "Severity", "Finding", "Where", "Evidence"]
        rows = [[f["id"], f["severity"], f["title"], f["where"], f["evidence"]] for f in run["findings"]["findings"]]
        md += ["## KF defects found while building the world", "", _md_table(header, rows), ""]
        body_html.append("<h2>KF defects found while building the world</h2><table><thead><tr>" +
                         "".join(f"<th>{h}</th>" for h in header) + "</tr></thead><tbody>" +
                         "".join("<tr>" + "".join(f"<td>{html.escape(str(c))}</td>" for c in r) + "</tr>" for r in rows) +
                         "</tbody></table>")
    md += ["## Evidence", "", f"Evidence chain: {json.dumps(run['evidence'])}", ""]
    (out_dir / "report.md").write_text("\n".join(md), encoding="utf-8")
    page = ("<!DOCTYPE html><html><head><meta charset='utf-8'><title>KF-Evals " + html.escape(run["run_id"]) +
            "</title><style>body{font-family:system-ui,Segoe UI,sans-serif;max-width:1200px;margin:24px auto;padding:0 16px;"
            "color:#222}table{border-collapse:collapse;width:100%;margin:8px 0 24px;font-size:13px}"
            "th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f4f4f4}"
            "td.fail{background:#fbebeb;font-weight:600}td.pass{background:#e5f4e4}h2{margin-top:32px}</style></head><body>"
            f"<h1>KF-Evals run {html.escape(run['run_id'])}</h1><p>KF {html.escape(run['kf_version'])} &middot; "
            f"overall verdict <b>{html.escape(run['overall_verdict'])}</b>. Extraction used the oracle model through KF's "
            "lane-2 seam; every other step is KF code.</p>" + "".join(body_html) +
            f"<h2>Evidence</h2><pre>{html.escape(json.dumps(run['evidence'], indent=1))}</pre></body></html>")
    (out_dir / "report.html").write_text(page, encoding="utf-8")
    return {"markdown": str(out_dir / "report.md"), "html": str(out_dir / "report.html")}
