"""Banking CIA helpers — keep the impact chain, drop the Function tree.

Architectural/traceability (do NOT overload mapsTo):
  System --exposes--> ApiEndpoint --implements--> BIAN ServiceOperation
  Requirement --traces--> ApiEndpoint --coveredBy--> TestCase
  TestCase --tests--> ApiEndpoint ; TestCase --covers--> Requirement
  Change --affects--> seeds (asserted). Impact engine computes impacts (not walked as asserted graph).
  mapsTo = semantic alignment (HITL) only.
  Defect --violates--> Requirement
"""
from __future__ import annotations

import re
from typing import Any

from kf_ingest.inferred_store import sparql_not_inferred

# Not ingested for banking CIA (Pulse bloat). OWL may still define them.
CIA_DROP_TYPES = frozenset(
    {
        "Function",
        "SubFunction",
        "FormCapture",
        "ProductLine",
        "UserStory",
        "AcceptanceCriteria",
        "DomainRoot",
    }
)


def allow_function_tree(cfg: dict[str, Any] | None = None) -> bool:
    from kf_core.config_loader import load_config

    data = cfg if cfg is not None else load_config()
    return bool((data.get("cia") or {}).get("ingest_function_tree"))


def filter_cia_draft(
    entities: list[dict[str, Any]],
    chunks: list[dict[str, Any]],
    *,
    allow_tree: bool = False,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    drop = set(CIA_DROP_TYPES)
    if allow_tree:
        drop -= {"Function", "SubFunction"}
    kept = [e for e in entities if e.get("type") not in drop]
    names = {e.get("name") for e in kept}
    ch = [
        c
        for c in chunks
        if (c.get("chunk_kind") or "") == "document_corpus"
        or not c.get("entity_name")
        or c.get("entity_name") in names
    ]
    return kept, ch, len(entities) - len(kept)


def exposes_rels(entities: list[dict[str, Any]]) -> list[dict[str, str]]:
    """System→ApiEndpoint. Never cartesian across multiple systems."""
    systems = [e for e in entities if e.get("type") == "System" and e.get("name")]
    endpoints = [e for e in entities if e.get("type") == "ApiEndpoint" and e.get("name")]
    sys_names = {s["name"] for s in systems}
    out: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for ep in endpoints:
        pinned = str((ep.get("properties") or {}).get("systemName") or "").strip()
        targets: list[str]
        if pinned and pinned in sys_names:
            targets = [pinned]
        elif pinned:
            targets = [pinned]
        elif len(systems) == 1:
            targets = [systems[0]["name"]]
        else:
            targets = []
        for sname in targets:
            key = (sname, ep["name"])
            if key in seen:
                continue
            seen.add(key)
            out.append({"predicate": "exposes", "from_name": sname, "to_name": ep["name"]})
    return out


def _hay(ent: dict[str, Any]) -> str:
    props = ent.get("properties") or {}
    return " ".join(
        [
            str(ent.get("name") or ""),
            str(ent.get("interestBlockText") or ""),
            str(props.get("path") or ""),
            str(props.get("operationId") or ""),
            str(props.get("method") or ""),
        ]
    ).lower()


def traces_rels(entities: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Same-draft lexical join: req/test text mentions endpoint name or path."""
    endpoints = [e for e in entities if e.get("type") == "ApiEndpoint"]
    sources = [
        e
        for e in entities
        if e.get("type") in {"Requirement", "TestCase", "BusinessProcess", "Defect", "Incident"}
    ]
    out: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for src in sources:
        blob = _hay(src)
        if len(blob) < 6:
            continue
        for ep in endpoints:
            needles = [
                str(ep.get("name") or "").lower(),
                str((ep.get("properties") or {}).get("path") or "").lower(),
                str((ep.get("properties") or {}).get("operationId") or "").lower(),
            ]
            hit = False
            for n in needles:
                n = n.strip()
                if len(n) < 4:
                    continue
                token = re.sub(r"[^a-z0-9]+", "", n)
                if len(token) >= 6 and token in re.sub(r"[^a-z0-9]+", "", blob):
                    hit = True
                    break
                if n.startswith("/") and n in blob:
                    hit = True
                    break
                if n in blob:
                    hit = True
                    break
            if not hit:
                continue
            key = (src["name"], ep["name"])
            if key in seen:
                continue
            seen.add(key)
            pred = (
                "orchestrates"
                if src.get("type") == "BusinessProcess"
                else "tests"
                if src.get("type") == "TestCase"
                else "traces"
            )
            out.append({"predicate": pred, "from_name": src["name"], "to_name": ep["name"]})
            # QE TestCase that mentions an API → ApiEndpoint coveredBy TestCase
            # (INV: coveredBy ≠ sw:testedBy; do NOT also emit traces from TestCase)
            if src.get("type") == "TestCase":
                cov_key = ("coveredBy", ep["name"], src["name"])
                if cov_key not in seen:
                    seen.add(cov_key)
                    out.append(
                        {
                            "predicate": "coveredBy",
                            "from_name": ep["name"],
                            "to_name": src["name"],
                        }
                    )
    return out


_ALLOWED_FILE_PREDS = frozenset(
    {
        "exposes",
        "traces",
        "orchestrates",
        "covers",
        "coveredBy",
        "violates",
        "partOf",
        "implements",
        "tests",
        "automatedBy",
        "persistedIn",
        "occurredOn",
        "observedDuring",
        "affects",
        "impacts",
        "belongsTo",
    }
)


def rels_from_declared(raw: list[Any] | None) -> list[dict[str, str]]:
    """Extract JSON `relations` — only kb: predicates we already project."""
    out: list[dict[str, str]] = []
    for item in raw or []:
        if not isinstance(item, dict):
            continue
        pred = str(item.get("predicate") or item.get("rel") or "").strip()
        frm = str(item.get("from") or item.get("from_name") or "").strip()
        to = str(item.get("to") or item.get("to_name") or "").strip()
        if pred not in _ALLOWED_FILE_PREDS or not frm or not to:
            continue
        out.append({"predicate": pred, "from_name": frm, "to_name": to})
    return out


def cross_job_traces(
    existing_endpoints: list[dict[str, Any]],
    entities: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Same needle logic as traces_rels, but endpoints come from GraphDB (other jobs).

    Keeps:
    - traces/orchestrates/tests where from_name is a draft Requirement/TestCase/BusinessProcess
    - coveredBy where to_name is a draft TestCase and from_name is a graph ApiEndpoint
      (predicate direction is ApiEndpoint --coveredBy--> TestCase)
    """
    if not existing_endpoints:
        return []
    fake = list(entities) + [
        {
            "type": "ApiEndpoint",
            "name": e.get("name") or e.get("operationId") or "",
            "properties": {
                "path": e.get("path") or "",
                "operationId": e.get("operationId") or e.get("name") or "",
            },
            "interestBlockText": e.get("name") or "",
        }
        for e in existing_endpoints
        if e.get("name") or e.get("path")
    ]
    rels = traces_rels(fake)
    draft_names = {
        e.get("name")
        for e in entities
        if e.get("type") in {"Requirement", "TestCase", "BusinessProcess", "Defect", "Incident"}
    }
    ep_by_name = {
        (e.get("name") or ""): e for e in existing_endpoints if e.get("name")
    }
    out: list[dict[str, Any]] = []
    for rel in rels:
        pred = rel.get("predicate") or ""
        row = dict(rel)
        if pred == "coveredBy":
            # from = ApiEndpoint (graph), to = TestCase (draft)
            if rel.get("to_name") not in draft_names:
                continue
            ep = ep_by_name.get(rel.get("from_name") or "")
            if ep and ep.get("iri"):
                row["from_iri"] = ep["iri"]
            out.append(row)
            continue
        if pred == "tests":
            # from = TestCase (draft), to = ApiEndpoint (graph)
            if rel.get("from_name") not in draft_names:
                continue
            ep = ep_by_name.get(rel.get("to_name") or "")
            if ep and ep.get("iri"):
                row["to_iri"] = ep["iri"]
            out.append(row)
            continue
        if rel.get("from_name") not in draft_names:
            continue
        ep = ep_by_name.get(rel.get("to_name") or "")
        if ep and ep.get("iri"):
            row["to_iri"] = ep["iri"]
        out.append(row)
    return out


def load_graph_endpoints(g: Any, limit: int = 2000) -> list[dict[str, Any]]:
    if g is None or not getattr(g, "ping", lambda: False)():
        return []
    from kf_core.graphdb import KB
    from kf_ingest.iris import sparql_token

    _ = sparql_token  # imported for callers that escape elsewhere
    try:
        rows = g.query(
            f"""
            PREFIX kb: <{KB}>
            SELECT ?iri ?name ?path ?op ?method WHERE {{
              ?iri a kb:ApiEndpoint ; kb:name ?name .
              OPTIONAL {{ ?iri kb:path ?path }}
              OPTIONAL {{ ?iri kb:operationId ?op }}
              OPTIONAL {{ ?iri kb:method ?method }}
            }} LIMIT {int(limit)}
            """
        )
    except Exception:
        return []
    return [
        {
            "iri": r.get("iri"),
            "name": r.get("name"),
            "path": r.get("path") or "",
            "method": r.get("method") or "",
            "operationId": r.get("op") or r.get("name") or "",
        }
        for r in rows
        if r.get("iri")
    ]


def load_graph_requirements(g: Any, limit: int = 2000) -> list[dict[str, Any]]:
    """Admitted Requirements already in GraphDB (for reverse L3→L2 traces)."""
    if g is None or not getattr(g, "ping", lambda: False)():
        return []
    from kf_core.graphdb import KB

    try:
        rows = g.query(
            f"""
            PREFIX kb: <{KB}>
            SELECT ?iri ?name ?quote WHERE {{
              ?iri a kb:Requirement ; kb:name ?name .
              {sparql_not_inferred("?iri")}
              OPTIONAL {{ ?iri kb:interestBlockText ?quote }}
            }} LIMIT {int(limit)}
            """
        )
    except Exception:
        return []
    out: list[dict[str, Any]] = []
    try:
        from kf_ingest.evidence_store import evidence_for_entity
    except Exception:
        evidence_for_entity = None  # type: ignore[assignment]
    for r in rows:
        if not r.get("iri") or not r.get("name"):
            continue
        eid = None
        if evidence_for_entity:
            try:
                evs = evidence_for_entity(r["iri"], limit=1)
                if evs:
                    eid = evs[0].get("id") or evs[0].get("evidence_id")
            except Exception:
                eid = None
        out.append(
            {
                "iri": r.get("iri"),
                "name": r.get("name"),
                "quote": r.get("quote") or "",
                "interestBlockText": r.get("quote") or "",
                "evidence_id": eid,
            }
        )
    return out


def load_graph_processes(g: Any, limit: int = 2000) -> list[dict[str, Any]]:
    """Admitted BusinessProcesses with their quote, for L3-after-L2 orchestrates."""
    if g is None or not getattr(g, "ping", lambda: False)():
        return []
    from kf_core.graphdb import KB

    try:
        rows = g.query(
            f"""
            PREFIX kb: <{KB}>
            SELECT ?iri ?name ?quote WHERE {{
              ?iri a kb:BusinessProcess ; kb:name ?name ; kb:interestBlockText ?quote .
              {sparql_not_inferred("?iri")}
            }} LIMIT {int(limit)}
            """
        )
    except Exception:
        return []
    try:
        from kf_ingest.evidence_store import evidence_for_entity
    except Exception:
        evidence_for_entity = None  # type: ignore[assignment]
    out: list[dict[str, Any]] = []
    for r in rows:
        if not r.get("iri") or not r.get("name"):
            continue
        eid = None
        if evidence_for_entity:
            try:
                evs = evidence_for_entity(r["iri"], limit=1)
                if evs:
                    eid = evs[0].get("id") or evs[0].get("evidence_id")
            except Exception:
                eid = None
        out.append(
            {
                "type": "BusinessProcess",
                "iri": r["iri"],
                "name": r["name"],
                "quote": r.get("quote") or "",
                "interestBlockText": r.get("quote") or "",
                "evidence_id": eid,
            }
        )
    return out


def merge_rels(*groups: list[dict[str, str]]) -> list[dict[str, str]]:
    seen: set[tuple[str, str, str]] = set()
    out: list[dict[str, str]] = []
    for group in groups:
        for rel in group or []:
            key = (rel.get("predicate") or "", rel.get("from_name") or "", rel.get("to_name") or "")
            if not all(key) or key in seen:
                continue
            seen.add(key)
            out.append(rel)
    return out
