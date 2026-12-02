"""Asking TIA, one lane per kind of question. Every function returns a `Found`: answers (unsorted or already in TIA's own order),
totals, and the limits and notes that must travel with them. Facts come from TIA only; nothing is added here.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Optional

from .rank import score_rows
from .resolve import Candidate
from .settings import Settings
from .client import TiaError

ROWS_OF = {"consumers": ("consumers",), "dependencies": ("dependencies",), "tests": ("tests",), "covers": ("attached_to", "also_exercises")}
KF_INTENT = {"tests": "regression_scope", "coverage": "test_coverage"}        # how a question about a change is put to POST /query/tia


@dataclass
class Found:
    answers: list = field(default_factory=list)
    totals: list = field(default_factory=list)       # one entry per component or report: what TIA counted in all
    limits: list = field(default_factory=list)
    notes: list = field(default_factory=list)
    ranked: bool = False                             # True: already in the order to show (TIA's own ranking)

    def add_limits(self, items) -> None:
        for x in items or []:
            if x and x not in self.limits:
                self.limits.append(x)


def _component(cand: Candidate, answer: Optional[dict] = None) -> dict:
    c = (answer or {}).get("component") or {}
    e = cand.entry
    return {"node": c.get("node") or e.id, "name": c.get("name") or e.label, "type": c.get("type") or e.type,
            "service": c.get("service") if c else e.service, "repo": c.get("repo") or e.repo, "file": c.get("file") or e.file,
            "line": c.get("line") or e.line}


def graph_question(client, intent: str, cand: Candidate, repository: Optional[str], limit: int) -> Optional[dict]:
    """TIA's answer for one component, asked by node id (exact); a view id TIA does not accept is retried by name. None when TIA
    does not know it under either."""
    for name in dict.fromkeys((cand.entry.id, cand.entry.label, cand.entry.qualname)):
        r = client.graph_query(intent, name, repository, limit)
        if r.get("status") == "ok":
            return r
    return None


_SAME_TYPE = {"endpoint": ("endpoint", "listener")}


def component_rows(client, intent: str, cands: list, settings: Settings, repository: Optional[str] = None,
                   focus: Optional[str] = None, only_type: Optional[str] = None) -> Found:
    """The four graph questions: one GET /api/v1/graph/query per resolved component, rows scored for ranking.
    only_type: the kind of row the question asked for ("which endpoints call ..."); the other rows are counted, not shown."""
    out = Found()
    for cand in cands:
        r = graph_question(client, intent, cand, repository, settings.row_limit)
        if r is None:
            out.notes.append(f"TIA's graph query does not know {cand.entry.label} ({cand.entry.id}): it is in the graph view but cannot "
                             "be asked about.")
            continue
        comp = _component(cand, r)
        rows = [row for key in ROWS_OF[intent] for row in (r.get("results") or {}).get(key) or []]
        if only_type:
            kept = [row for row in rows if row.get("type") in _SAME_TYPE.get(only_type, (only_type,))]
            if kept:
                if len(kept) < len(rows):
                    out.notes.append(f"Only rows of the kind asked for ({only_type}) are shown for {comp['name']}: {len(kept)} of {len(rows)}.")
                rows = kept
            elif rows:
                out.notes.append(f"None of the {len(rows)} rows for {comp['name']} is of the kind asked for ({only_type}): all kinds are shown.")
        out.answers += score_rows(intent, cand.score, rows, comp, settings, focus)
        out.totals.append({"component": comp["name"], "node": comp["node"], **(r.get("summary") or {})})
        out.add_limits(r.get("limits"))
    return out


# ---- flows ------------------------------------------------------------------------------------------------------------------------
def _declared_routes(client, index, repository: Optional[str]) -> dict:
    """{endpoint node id: the route as declared ("DELETE /jobs/{job_id}")}. The graph view shows routes without parameter names
    and GET /graph/flows wants them as declared, so the full list is read once per graph version."""
    key = ("declared_routes", repository or "")
    if key not in index.cache:
        index.cache[key] = {f["node"]: f["entry_point"] for f in client.flows(repos=repository).get("flows") or []}
    return index.cache[key]


def _flow_of(client, index, entry, repository: Optional[str]) -> Optional[tuple]:
    """-> (flow, text) of one endpoint node, or None."""
    def ask(name: str) -> Optional[tuple]:
        try:
            r = client.flows(endpoint=name, repos=repository)
        except TiaError as e:
            if e.status != 404:
                raise
            return None
        for flow, text in zip(r.get("flows") or [], r.get("text") or []):
            if flow.get("node") == entry.id:
                return flow, text
        return None

    got = ask(entry.label)                         # right when the route has no parameter
    if got is None:
        declared = _declared_routes(client, index, repository).get(entry.id)
        if declared and declared != entry.label:
            got = ask(declared)
    return got


def flows(client, index, cands: list, settings: Settings, repository: Optional[str] = None) -> Found:
    """What each resolved entry point runs. A resolved component that is not an entry point is answered through the entry points that
    reach it (TIA's `consumers`), and the answer says so."""
    out = Found()
    targets = []                                   # (entry, match score, why)
    for cand in cands:
        if cand.entry.type in ("endpoint", "listener"):
            targets.append((cand.entry, cand.score, f"the flow of {cand.entry.label}"))
            continue
        r = graph_question(client, "consumers", cand, repository, settings.row_limit)
        eps = [x for x in ((r or {}).get("results") or {}).get("entry_points") or [] if x.get("node") in index.by_id]
        if not eps:
            out.notes.append(f"{cand.entry.label} is not an entry point and TIA knows no entry point that reaches it: there is no flow to show.")
            continue
        out.notes.append(f"{cand.entry.label} is not an entry point: a flow starts at one. {len(eps)} entry point(s) reach it; the "
                         f"closest {min(len(eps), settings.max_resolved)} are shown.")
        out.add_limits(r.get("limits"))
        for x in sorted(eps, key=lambda x: (x.get("depth") or 1, x["node"]))[:settings.max_resolved]:
            targets.append((index.by_id[x["node"]], cand.score / max(int(x.get("depth") or 1), 1),
                            f"an entry point that reaches {cand.entry.label} in {x.get('depth')} step(s)"))
    seen = set()
    for entry, score, reason in targets:
        if entry.id in seen:
            continue
        seen.add(entry.id)
        got = _flow_of(client, index, entry, repository)
        if got is None:
            out.notes.append(f"TIA has no analysed flow for {entry.label}.")
            continue
        flow, text = got
        lines = text.splitlines()
        shown = lines[:settings.flow_lines]
        out.answers.append({"score": round(score, 4), "parts": {"match": round(score, 3)}, "name": flow.get("entry_point") or entry.label,
                            "type": entry.type, "node": entry.id, "repo": entry.repo, "service": entry.service, "file": flow.get("file"),
                            "line": flow.get("line"), "text": shown, "lines_total": len(lines), "why": reason})
        out.totals.append({"component": flow.get("entry_point") or entry.label, "node": entry.id, "lines": len(lines)})
        if len(lines) > len(shown):
            out.add_limits([f"The flow of {flow.get('entry_point')} has {len(lines)} lines; the first {len(shown)} are shown."])
        if flow.get("truncated"):
            out.add_limits([f"TIA cut the flow of {flow.get('entry_point')} at its depth limit: deeper calls are not listed."])
        out.add_limits([flow.get("note")])
    return out


# ---- coverage ---------------------------------------------------------------------------------------------------------------------
_ASPECT_SCORE = {"missing": 1.0, "partial": 0.5, "covered": 0.0}


def coverage(client, cands: list, settings: Settings, repository: Optional[str] = None, only_api: bool = False) -> Optional[Found]:
    """Technical coverage. With resolved entry points: their aspects, the missing ones first. With none: the entry points with the
    largest gaps (only_api: API endpoints, without pages). None when a component was resolved but none of them is an entry point
    (coverage is kept per entry point)."""
    cov = client.coverage(repository)
    out = Found()
    out.add_limits([cov.get("basis")])
    eps = cov.get("entry_points") or []
    if only_api and not cands:
        pages = sum(1 for e in eps if e.get("kind") != "api")
        eps = [e for e in eps if e.get("kind") == "api"]
        if pages:
            out.notes.append(f"The question asks about endpoints: {pages} page(s) are left out of the list (the totals count them).")
    s = cov.get("summary") or {}
    if cands:
        by_node = {e.get("node"): e for e in eps}
        hits = [(c, by_node[c.entry.id]) for c in cands if c.entry.id in by_node]
        if not hits:
            return None
        for cand, ep in hits:
            for a in ep.get("aspects") or []:
                gap = _ASPECT_SCORE.get(a.get("status"), 0.0)
                tests = [t.get("name") for t in a.get("covered_by") or [] if t.get("name")]
                out.answers.append({
                    "score": round(0.5 * cand.score + 0.5 * gap, 4), "parts": {"match": round(cand.score, 3), "gap": gap},
                    "name": a.get("title"), "type": f"aspect:{a.get('kind')}", "node": a.get("id"), "repo": ep.get("repo"),
                    "file": ep.get("file"), "status": a.get("status"), "covered_by": tests, "component": ep.get("entry_point"),
                    "component_node": ep.get("node"),
                    "why": (f"{a.get('status')} aspect of {ep.get('entry_point')}" + (f", addressed by {', '.join(tests[:3])}" if tests else ""))})
            out.totals.append({"component": ep.get("entry_point"), "node": ep.get("node"),
                               **{k: ep.get(k) for k in ("covered", "partial", "missing", "total", "percent")}})
        return out
    most = max((e.get("missing") or 0 for e in eps), default=0) or 1
    for ep in eps:
        total, missing = ep.get("total") or 0, ep.get("missing") or 0
        if not total:
            continue
        share, size = missing / total, missing / most
        out.answers.append({
            "score": round(0.5 * share + 0.5 * size, 4), "parts": {"gap_share": round(share, 3), "gap_size": round(size, 3)},
            "name": ep.get("entry_point"), "type": "endpoint" if ep.get("kind") == "api" else ep.get("kind"), "node": ep.get("node"),
            "repo": ep.get("repo"), "service": ep.get("service"), "file": ep.get("file"),
            **{k: ep.get(k) for k in ("covered", "partial", "missing", "total", "percent")},
            "why": f"{missing} of {total} technical aspect(s) have no test ({ep.get('percent')}% covered)"})
    out.totals.append({"component": "all entry points", **{k: s.get(k) for k in ("entry_points", "aspects", "covered", "partial", "missing",
                                                                              "percent", "automated_tests", "written_tests")}})
    return out


# ---- hotspots ---------------------------------------------------------------------------------------------------------------------
def hotspots(client, settings: Settings) -> Found:
    """The components the most entry points depend on (TIA's shared components: confirmed relationships only)."""
    sc = client.shared_components(limit=max(settings.top_n, 50))
    out = Found()
    out.add_limits([sc.get("basis")])
    rows = sc.get("shared_components") or []
    most = max((r.get("entry_points") or 0 for r in rows), default=0) or 1
    for r in rows:
        n = r.get("entry_points") or 0
        users = [u.get("entry_point") for u in r.get("used_by") or [] if u.get("entry_point")]
        more = f" (+{len(users) - 4} more)" if len(users) > 4 else ""
        out.answers.append({"score": round(n / most, 4), "parts": {"reach": round(n / most, 3)}, "name": r.get("name"), "type": r.get("type"),
                            "node": r.get("node"), "repo": r.get("repo"), "service": r.get("service"), "file": r.get("file"),
                            "line": r.get("line"), "entry_points": n, "services": r.get("services"), "evidence_status": "confirmed",
                            "why": f"{n} entry point(s) depend on it: {', '.join(users[:4])}{more}"})
    out.totals.append({"component": "the whole landscape", "shared_components": len(rows), "rule_gaps": len(sc.get("rule_gaps") or [])})
    if sc.get("withheld"):
        out.notes.append(f"{sc['withheld']} shared component(s) are in repositories you cannot read and are not shown.")
    if len(rows) >= max(settings.top_n, 50):
        out.add_limits([f"Only the first {len(rows)} shared components were read from TIA."])
    return out


# ---- a named change ---------------------------------------------------------------------------------------------------------------
def change(client, question: str, analyses: list, intent_rule: str, settings: Settings) -> Found:
    """The finished report of the newest analysis the question's identifiers resolve to (POST /query/tia). TIA's own ranking is kept;
    its `unknown` findings become limits, so they are never ranked away."""
    out = Found(ranked=True)
    an = analyses[0]
    k = max(settings.top_n, 10)
    r = client.query_tia({"intent": KF_INTENT.get(intent_rule, "change_impact"), "query": question[:4000], "domain": "",
                          "analysis_id": an["analysis_id"], "top_k_semantic": k, "top_k_graph": k, "include_tester_pack": False})
    chunks = r.get("reranked_chunks") or []
    for c in chunks:
        if c.get("category") == "unknown":
            out.add_limits([c.get("text")])
            continue
        try:
            fields = json.loads(c.get("extracted_fields") or "{}")
        except ValueError:
            fields = {}
        out.answers.append({"score": c.get("score"), "parts": {"tia_score": c.get("score")}, "name": c.get("block_id"),
                            "type": c.get("category"), "node": c.get("block_id"), "file": c.get("source_file") or None,
                            "text": [c.get("text")], "evidence_status": fields.get("evidence_status"),
                            "why": f"{c.get('category')} of analysis {an['analysis_id']}, in the order TIA ranked it"})
    for p in (r.get("reranked_paths") or [])[:settings.top_n]:
        out.notes.append(f"path: {p.get('path_text')}" + (f" [{p.get('source_evidence')}]" if p.get("source_evidence") else ""))
    meta = r.get("metadata") or {}
    out.add_limits([e for e in meta.get("errors") or [] if not str(e).startswith("unknown:")])
    out.totals.append({"component": an["analysis_id"], "repository": an.get("repository"), "status": an.get("status"),
                       "pull_request": an.get("pull_request"), "revision": (an.get("proposed_revision") or "")[:12] or None,
                       "generated_at": an.get("generated_at"), "findings": len(out.answers)})
    if len(analyses) > 1:
        out.notes.append(f"{len(analyses)} analyses match; the newest is answered. The others: "
                         + ", ".join(a["analysis_id"] for a in analyses[1:6]))
    return out
