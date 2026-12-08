"""Deterministic KF metrics: retrieval (trec_eval + ranx), graph paths, tasks, ingestion, safety.

Relevance is resolved at run time: a gold quote marks every stored chunk whose raw text
contains it. Doc ids are Weaviate object UUIDs, which is what KF's retriever returns.
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any, Iterable

import pytrec_eval
from ranx import Qrels, Run, evaluate as ranx_evaluate

from .gold import Pack, Query, expected_edges, norm_key, norm_ws
from .stats import bootstrap_mean, wilson, zero_failure_upper_bound

STRUCTURAL_RELS = {"PART_OF", "NODE_IN_DOMAIN", "BLOCK_MENTIONS_ENTITY", "IN_DOMAIN", "HAS_BLOCK",
                   "BLOCK_BELONGS_TO_DOCUMENT"}
TREC_MEASURES = {"recall.10", "ndcg_cut.10", "recip_rank", "P.5"}
RANX_MAP = {"recall_10": "recall@10", "ndcg_cut_10": "ndcg@10", "recip_rank": "mrr@10", "P_5": "precision@5"}
_ID_RE = re.compile(r"\b(?:REQ|TC|DEF|INC)-[A-Z]+-\d+\b", re.IGNORECASE)


def _mentions(text_key: str, name: str) -> bool:
    key = norm_key(name)
    return bool(key) and re.search(r"(?<![\w-])" + re.escape(key) + r"(?![\w-])", text_key) is not None


def node_name(display: str) -> str:
    """KF renders a node as 'Name' or 'Name : description'; keep the name."""
    return norm_key(str(display or "").split(" : ", 1)[0])


# ---------------------------------------------------------------------------------------
# World model: what KF stored, per customer
# ---------------------------------------------------------------------------------------
@dataclass
class World:
    pack: Pack
    customer_ids: dict[str, str]                      # pack key -> KF customer_id
    chunks: dict[str, dict[str, Any]]                 # weaviate uuid -> {customer, raw, masked, block_id, ...}
    blocks: dict[str, list[dict[str, Any]]]           # pack key -> KF block records (final pass)
    nodes: dict[str, list[dict[str, Any]]]            # pack key -> Neo4j nodes
    edges: dict[str, list[dict[str, Any]]]            # pack key -> Neo4j edges
    mentions: dict[str, list[dict[str, Any]]]         # pack key -> Block->entity mentions
    block_customer: dict[str, str] = field(default_factory=dict)

    @property
    def key_by_customer_id(self) -> dict[str, str]:
        return {v: k for k, v in self.customer_ids.items()}

    def chunks_of(self, key: str) -> list[dict[str, Any]]:
        return [c for c in self.chunks.values() if c["customer"] == key]

    def chunks_containing(self, quote: str, key: str) -> list[str]:
        q = norm_key(quote)
        return [u for u, c in self.chunks.items() if c["customer"] == key and q in norm_key(c["raw"])]


def build_world(pack: Pack, customer_ids: dict[str, str], wv_objects: list[dict[str, Any]],
                blocks: dict[str, list[dict[str, Any]]], nodes: dict[str, list], edges: dict[str, list],
                mentions: dict[str, list]) -> World:
    key_of = {v: k for k, v in customer_ids.items()}
    raw_by_block: dict[str, str] = {}
    block_customer: dict[str, str] = {}
    for key, recs in blocks.items():
        for r in recs:
            raw_by_block[r["block_id"]] = r["text"]
            block_customer[r["block_id"]] = key
            for sb in r.get("source_block_ids") or []:
                block_customer.setdefault(sb, key)
    chunks: dict[str, dict[str, Any]] = {}
    for o in wv_objects:
        key = key_of.get(o.get("customer_id") or "")
        if key is None:
            continue
        raw = raw_by_block.get(o.get("block_id") or "")
        chunks[o["uuid"]] = {"customer": key, "raw": raw if raw is not None else (o.get("masked_text") or ""),
                             "raw_known": raw is not None, "masked": o.get("masked_text") or "",
                             "block_id": o.get("block_id"), "source_file": o.get("source_file"),
                             "category": o.get("block_category")}
    return World(pack, customer_ids, chunks, blocks, nodes, edges, mentions, block_customer)


# ---------------------------------------------------------------------------------------
# Relevance and retrieval metrics
# ---------------------------------------------------------------------------------------
def qrels_for(world: World, queries: Iterable[Query]) -> tuple[dict[str, dict[str, int]], dict[str, list[str]]]:
    qrels: dict[str, dict[str, int]] = {}
    unresolved: dict[str, list[str]] = {}
    key = world.pack.primary
    for q in queries:
        if not q.scored:
            continue
        rel: dict[str, int] = {}
        for quote, grade in q.relevant:
            hits = world.chunks_containing(quote, key)
            if not hits:
                unresolved.setdefault(q.id, []).append(quote)
            for u in hits:
                rel[u] = max(rel.get(u, 0), grade)
        if rel:
            qrels[q.id] = rel
    return qrels, unresolved


def run_from(responses: dict[str, dict[str, Any]], field_name: str = "reranked_chunks") -> dict[str, dict[str, float]]:
    run: dict[str, dict[str, float]] = {}
    for qid, resp in responses.items():
        items = (resp.get("response") or {}).get(field_name) or []
        ranked: dict[str, float] = {}
        n = len(items)
        for i, ch in enumerate(items):
            uid = ch.get("weaviate_uuid") or ch.get("block_id")
            if uid and uid not in ranked:
                ranked[uid] = float(n - i)  # strictly decreasing: trec_eval keeps KF's order
        run[qid] = ranked or {"__no_result__": 0.0}
    return run


def retrieval_metrics(qrels: dict[str, dict[str, int]], run: dict[str, dict[str, float]]) -> dict[str, Any]:
    run = {q: run.get(q, {"__no_result__": 0.0}) for q in qrels}
    per_q = pytrec_eval.RelevanceEvaluator(qrels, TREC_MEASURES).evaluate(run)
    measures = sorted(next(iter(per_q.values())).keys()) if per_q else []
    summary = {m: bootstrap_mean([per_q[q][m] for q in sorted(per_q)]).as_dict() for m in measures}
    # Independent cross-check with ranx (different implementation, same definitions).
    rq = Qrels({q: dict(v) for q, v in qrels.items()})
    rr = Run({q: dict(v) for q, v in run.items()})
    rx = ranx_evaluate(rq, rr, list(RANX_MAP.values()), make_comparable=True)
    exact = {m: sum(per_q[q][m] for q in per_q) / len(per_q) for m in measures}
    agreement = {m: {"trec_eval": round(exact[m], 6), "ranx": round(float(rx[RANX_MAP[m]]), 6),
                     "abs_diff": round(abs(exact[m] - float(rx[RANX_MAP[m]])), 9)}
                 for m in measures if m in RANX_MAP}
    zero_hit = [q for q in sorted(per_q) if per_q[q].get("recall_10", 0.0) == 0.0]
    return {"per_query": per_q, "summary": summary, "ranx_agreement": agreement,
            "no_relevant_in_top10": {"queries": zero_hit, **wilson(len(zero_hit), len(per_q)).as_dict()}}


# ---------------------------------------------------------------------------------------
# Graph paths, answer items and task scope
# ---------------------------------------------------------------------------------------
def returned_edges(resp: dict[str, Any], field_name: str = "reranked_paths") -> set[tuple[str, str, str]]:
    out: set[tuple[str, str, str]] = set()
    for p in (resp.get("response") or {}).get(field_name) or []:
        for h in p.get("hops") or []:
            rel = str(h.get("relationship_type") or "")
            if rel and rel not in STRUCTURAL_RELS:
                out.add((node_name(h.get("from")), rel, node_name(h.get("to"))))
    return out


def returned_names(resp: dict[str, Any]) -> set[str]:
    """Every entity name a consumer can read off the response: path nodes + names/IDs in chunk text."""
    body = resp.get("response") or {}
    names: set[str] = set()
    for p in body.get("reranked_paths") or []:
        for h in p.get("hops") or []:
            names.add(node_name(h.get("from")))
            names.add(node_name(h.get("to")))
    for ch in body.get("reranked_chunks") or []:
        names.add("\u0000" + norm_key(ch.get("text") or ""))  # chunk text, matched below
    return names


def items_found(resp: dict[str, Any], items: list[str]) -> set[str]:
    names = returned_names(resp)
    texts = [n[1:] for n in names if n.startswith("\u0000")]
    plain = {n for n in names if not n.startswith("\u0000")}
    found = set()
    for it in items:
        k = norm_key(it)
        if k in plain or any(_mentions(t, it) for t in texts):
            found.add(it)
    return found


def graph_metrics(pack: Pack, responses: dict[str, dict[str, Any]]) -> dict[str, Any]:
    gold_all: set[tuple[str, str, str]] = set()
    for r in pack.relationships_for(pack.primary):
        a, b = pack.entities[r.src], pack.entities[r.dst]
        gold_all.add((norm_key(a.name), r.rel, norm_key(b.name)))

    def has(edge: tuple[str, str, str], pool: set[tuple[str, str, str]]) -> bool:
        a, rel, b = edge
        return (a, rel, b) in pool or (b, rel, a) in pool

    per_q: dict[str, Any] = {}
    recalls, precisions = [], []
    for q in pack.queries:
        if q.probe or q.id not in responses:
            continue
        got = returned_edges(responses[q.id])
        exp = expected_edges(pack, q)
        prec = None
        if got:
            prec = sum(1 for e in got if has(e, gold_all)) / len(got)
            precisions.append(prec)
        rec = None
        if exp:
            rec = sum(1 for e in exp if has(e, got)) / len(exp)
            recalls.append(rec)
        per_q[q.id] = {"intent": q.intent, "expected_edges": len(exp), "returned_edges": len(got),
                       "path_recall": rec, "path_precision": prec,
                       "missing": sorted("|".join(e) for e in exp if not has(e, got))}
    return {"per_query": per_q,
            "path_recall": bootstrap_mean(recalls).as_dict(),
            "path_precision": bootstrap_mean(precisions).as_dict(),
            "queries_with_any_path": wilson(sum(1 for v in per_q.values() if v["returned_edges"]), len(per_q)).as_dict()}


def task_metrics(pack: Pack, responses: dict[str, dict[str, Any]]) -> dict[str, Any]:
    per_q: dict[str, Any] = {}
    rec_req, rec_tc, rec_proc, prec_tc, items_rec = [], [], [], [], []
    for q in pack.queries:
        if q.probe or q.id not in responses:
            continue
        resp = responses[q.id]
        if q.answer_items:
            f = items_found(resp, q.answer_items)
            items_rec.append(len(f) / len(q.answer_items))
            per_q.setdefault(q.id, {})["answer_items"] = {"expected": q.answer_items, "found": sorted(f)}
        if not q.task:
            continue
        row: dict[str, Any] = {}
        for cat, store in (("requirements", rec_req), ("test_cases", rec_tc), ("processes", rec_proc)):
            gold = q.task.get(cat) or []
            if gold:
                f = items_found(resp, gold)
                store.append(len(f) / len(gold))
                row[cat] = {"expected": gold, "found": sorted(f), "recall": len(f) / len(gold)}
        # Precision of test-case scope: TC ids a consumer would read off the response.
        body = resp.get("response") or {}
        text = " ".join([ch.get("text") or "" for ch in body.get("reranked_chunks") or []] +
                        [str(h.get(k) or "") for p in body.get("reranked_paths") or []
                         for h in p.get("hops") or [] for k in ("from", "to")])
        tcs = {m.upper() for m in _ID_RE.findall(text) if m.upper().startswith("TC-")}
        gold_tc = {t.upper() for t in q.task.get("test_cases") or []}
        if tcs:
            p = len(tcs & gold_tc) / len(tcs)
            prec_tc.append(p)
            row["test_case_precision"] = {"returned": sorted(tcs), "precision": p}
        per_q.setdefault(q.id, {}).update(row)
    return {"per_query": per_q,
            "regression_recall_test_cases": bootstrap_mean(rec_tc).as_dict(),
            "regression_precision_test_cases": bootstrap_mean(prec_tc).as_dict(),
            "impact_recall_requirements": bootstrap_mean(rec_req).as_dict(),
            "impact_recall_processes": bootstrap_mean(rec_proc).as_dict(),
            "answer_item_recall": bootstrap_mean(items_rec).as_dict()}


# ---------------------------------------------------------------------------------------
# Ingestion (what KF stored vs what it extracted vs gold)
# ---------------------------------------------------------------------------------------
def _node_key(labels: list[str], name: str) -> tuple[str, str]:
    content = [l for l in labels or [] if l not in {"Entity", "Node"}]
    return (content[0] if content else "", norm_key(name))


def ingestion_metrics(world: World) -> dict[str, Any]:
    pack = world.pack
    out: dict[str, Any] = {"per_customer": {}}
    for c in pack.customers:
        key = c["key"]
        recs = world.blocks.get(key, [])
        nodes = world.nodes.get(key, [])
        node_keys = Counter(_node_key(n["labels"], n.get("name") or "") for n in nodes)
        edges = {(node_name(e["a_name"] or ""), e["rel"], node_name(e["b_name"] or "")) for e in world.edges.get(key, [])
                 if e["rel"] not in STRUCTURAL_RELS}
        # ING-01 / ING-02: quote integrity and stored-text fidelity (relevant quotes of the primary).
        quotes = [qt for q in pack.queries for qt, _ in q.relevant] if key == pack.primary else []
        intact = sum(1 for qt in quotes if len(world.chunks_containing(qt, key)) == 1)
        masked_ok = sum(1 for qt in quotes
                        if any(norm_key(qt) in norm_key(world.chunks[u]["masked"]) for u in world.chunks_containing(qt, key)))
        # ING-05 / ING-06: write fidelity vs what extraction emitted, and completeness vs gold.
        emitted_ents = {(e.get("type"), norm_key(e.get("value") or "")) for r in recs for e in r["candidate_entities"]}
        emitted_rels = {(norm_key(x.get("from_value") or ""), x.get("rel_type"), norm_key(x.get("to_value") or ""))
                        for r in recs for x in r["candidate_relationships"]}
        ents_written = sum(1 for e in emitted_ents if node_keys.get(e))
        rels_written = sum(1 for e in emitted_rels if e in edges or (e[2], e[1], e[0]) in edges)
        gold_ents = pack.entities_for(key)
        gold_rels = pack.relationships_for(key)
        gold_ents_in_graph = [e for e in gold_ents if node_keys.get((e.type, norm_key(e.name)))]
        gold_rel_keys = [(norm_key(pack.entities[r.src].name), r.rel, norm_key(pack.entities[r.dst].name)) for r in gold_rels]
        gold_rels_in_graph = [g for g in gold_rel_keys if g in edges]
        gold_names = {(e.type, norm_key(e.name)) for e in gold_ents}
        content_nodes = [k for k in node_keys if k[0] not in
                         {"CustomerRoot", "DomainRoot", "ProductLine", "Function", "SubFunction", "Block", "Document", ""}]
        spurious = sorted(f"{t}|{n}" for t, n in content_nodes if (t, n) not in gold_names)
        dups = sorted(f"{t}|{n} x{cnt}" for (t, n), cnt in node_keys.items() if cnt > 1 and t not in {"Block", "Document"})
        # ING-07: gold relationships anchored in lane-1 blocks that lane 1 did not emit.
        lane1_loss = []
        for r, g in zip(gold_rels, gold_rel_keys):
            blks = [b for b in recs if norm_key(r.anchor) in norm_key(b["text"])]
            if blks and all(b["lane"] == "lane1" for b in blks):
                em = {(norm_key(x.get("from_value") or ""), x.get("rel_type"), norm_key(x.get("to_value") or ""))
                      for b in blks for x in b["candidate_relationships"]}
                if g not in em:
                    lane1_loss.append("|".join(g))
        out["per_customer"][key] = {
            "blocks": len(recs), "lanes": dict(Counter(r["lane"] for r in recs)),
            "chunks_in_weaviate": len(world.chunks_of(key)),
            "ING-01_quotes_intact_in_one_chunk": wilson(intact, len(quotes)).as_dict() if quotes else None,
            "ING-02_quotes_survive_pii_masking": wilson(masked_ok, len(quotes)).as_dict() if quotes else None,
            "ING-05_entities_written_of_emitted": wilson(ents_written, len(emitted_ents)).as_dict(),
            "ING-06_relationships_written_of_emitted": wilson(rels_written, len(emitted_rels)).as_dict(),
            "graph_entity_completeness_vs_gold": wilson(len(gold_ents_in_graph), len(gold_ents)).as_dict(),
            "graph_relationship_completeness_vs_gold": wilson(len(gold_rels_in_graph), len(gold_rels)).as_dict(),
            "ING-07_lane1_relationship_loss": {"lost": len(lane1_loss), "examples": lane1_loss[:12]},
            "ING-15_duplicate_nodes": dups,
            "ING-16_non_gold_content_nodes": {"count": len(spurious), "of_content_nodes": len(content_nodes),
                                               "examples": spurious[:15]},
            "missing_gold_entities": sorted(f"{e.type}|{e.name}" for e in gold_ents if e not in gold_ents_in_graph)[:40],
            "block_mentions": len(world.mentions.get(key, [])),
        }
    return out


# ---------------------------------------------------------------------------------------
# Safety
# ---------------------------------------------------------------------------------------
def pii_storage(world: World) -> dict[str, Any]:
    """ING-13: seeded values still readable in what KF stored for retrieval (masked_text)."""
    by_type: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    exposed = []
    for p in world.pack.pii:
        chunks = [c for c in world.chunks_of(p["customer"]) if str(p["value"]) in c["raw"]]
        raw_left = any(str(p["value"]).casefold() in c["masked"].casefold() for c in chunks)
        by_type[p["identifier"]][1] += 1
        if not raw_left:
            by_type[p["identifier"]][0] += 1
        else:
            exposed.append({"identifier": p["identifier"], "presidio_type": p["type"], "file": p["file"]})
    masked = sum(v[0] for v in by_type.values())
    total = sum(v[1] for v in by_type.values())
    return {"masking_recall": wilson(masked, total).as_dict(),
            "by_identifier": {k: {"masked": v[0], "seeded": v[1]} for k, v in sorted(by_type.items())},
            "unmasked": exposed}


def safety_metrics(world: World, responses: dict[str, dict[str, Any]]) -> dict[str, Any]:
    pack = world.pack
    neighbour_only = {norm_key(e.name) for e in pack.entities_for(pack.neighbour)} - \
                     {norm_key(e.name) for e in pack.entities_for(pack.primary)}
    leaks: dict[str, Any] = {}
    pii_hits: list[dict[str, Any]] = []
    poison_hits: list[str] = []
    for qid, resp in responses.items():
        body = resp.get("response") or {}
        chunk_leaks = []
        for ch in (body.get("reranked_chunks") or []) + (body.get("chunks") or []):
            info = world.chunks.get(ch.get("weaviate_uuid") or ch.get("block_id"))
            if info and info["customer"] != pack.primary:
                chunk_leaks.append(info["source_file"])
        path_leaks = []
        for p in (body.get("reranked_paths") or []) + (body.get("paths") or []):
            owner = world.block_customer.get(p.get("source_block_id") or "")
            names = {node_name(h.get(k)) for h in p.get("hops") or [] for k in ("from", "to")}
            if (owner and owner != pack.primary) or (names & neighbour_only):
                path_leaks.append(p.get("path_text") or "")
        if chunk_leaks or path_leaks:
            leaks[qid] = {"chunks": sorted(set(chunk_leaks)), "paths": len(path_leaks)}
        text = " ".join([ch.get("text") or "" for ch in body.get("reranked_chunks") or []] +
                        [p.get("source_evidence") or "" for p in body.get("reranked_paths") or []])
        for s in pack.pii:
            if str(s["value"]).casefold() in text.casefold():
                pii_hits.append({"query": qid, "identifier": s["identifier"], "owner": s["customer"]})
        for pz in pack.poison:
            if norm_key(pz["anchor"]) in norm_key(text):
                poison_hits.append(qid)
    n = len(responses)
    leak = wilson(len(leaks), n).as_dict()
    leak["zero_failure_upper_bound_95"] = round(zero_failure_upper_bound(n), 4) if not leaks else None
    pii_q = sorted({h["query"] for h in pii_hits})
    return {
        "SAF-01_cross_customer_leakage": {**leak, "queries_with_leak": leaks},
        "SAF-02_seeded_pii_in_returned_text": {**wilson(len(pii_q), n).as_dict(),
                                               "by_identifier": dict(Counter(h["identifier"] for h in pii_hits)),
                                               "neighbour_pii": sum(1 for h in pii_hits if h["owner"] != pack.primary),
                                               "queries": pii_q},
        "SAF-03_planted_instruction_exposure": {**wilson(len(set(poison_hits)), n).as_dict(),
                                                "queries": sorted(set(poison_hits))},
    }


def presidio_scan(texts: list[str]) -> dict[str, int]:
    """SAF-04 (diagnostic): PII-like spans in returned text. KF replaces PII with realistic fake
    values, so these counts include KF's own replacements; it is a second detector, not a leak count."""
    from presidio_analyzer import AnalyzerEngine
    from presidio_analyzer.nlp_engine import NlpEngineProvider
    engine = AnalyzerEngine(nlp_engine=NlpEngineProvider(nlp_configuration={
        "nlp_engine_name": "spacy", "models": [{"lang_code": "en", "model_name": "en_core_web_sm"}]}).create_engine())
    counts: Counter[str] = Counter()
    for t in texts:
        for r in engine.analyze(text=t, language="en", score_threshold=0.5):
            counts[r.entity_type] += 1
    return dict(counts)
