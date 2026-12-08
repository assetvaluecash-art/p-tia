"""Prove: real blocks -> CapabilitySpine retrieval (Weaviate) -> ANCHORED_TO on the seeded Neo4j spine.

Uses the KF-V6-fixed code paths:
  * KGWriter.pre_seed_spine       (real spine seeding + capability context on spine nodes)
  * CapabilityStore.search        (embedding retrieval inside the run's product line)
  * build_retrieved_context       (what the LLM would receive for spine_node)
  * KGWriter.link_content_to_spine (the single ANCHORED_TO writer, two levels)

Stand-in (no LLM endpoint yet): each block's extracted entity is written directly,
and its spine_node is the top retrieval candidate (a SubFunction; for the last
block the top Function, to show the Function-level fallback).

Usage: python prove_capability_anchoring.py <ingestion_root> <blocks_json> <report_md>
Env: KBF_ENV_FILE (Weaviate + Neo4j URLs), NEO4J password from that env.
"""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

root, blocks_path, report_path = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
sys.path.insert(0, str(root))

from neo4j import GraphDatabase  # noqa: E402

from kbfabric_ingest.fabric_foundry.runtime.industry_config import IndustryConfigLoader  # noqa: E402
from kbfabric_ingest.ingest.config import get_app_config  # noqa: E402
from kbfabric_ingest.ingest.kg_writer import KGWriter  # noqa: E402
from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology  # noqa: E402
from kbfabric_ingest.ingest.v6_context.capability_store import (  # noqa: E402
    build_retrieved_context,
    get_capability_store,
)


class _Log:
    def info(self, *a, **k): pass
    def debug(self, *a, **k): pass
    def warning(self, event, *a, **k): print("WARN", event, k)
    def error(self, event, *a, **k): print("ERROR", event, k)


CUSTOMER, TENANT, DOMAIN = "capability-proof", "capability-proof-tenant", "wealth_securities_management"
CASES = [
    # (file prefix, block index, product line, entity type, entity value as an extractor would name it, anchor level)
    ("MW-BRD", 9, "Private Banking and Wealth Management", "Requirement",
     "Atlas CRM captures prospect and converts to onboarding case", "SubFunction"),
    ("MW-BRD", 19, "Private Banking and Wealth Management", "Requirement",
     "Passport Onboard screens applicant against sanctions and PEP lists", "SubFunction"),
    ("MW-BRD", 54, "Private Banking and Wealth Management", "Requirement",
     "Atlas CRM links related clients into a Household", "SubFunction"),
    ("Equity", 178, "Securities Trading and Brokerage", "Process",
     "Front office user enters client order details", "Function"),
]

config = get_app_config()
blocks = json.loads(blocks_path.read_text(encoding="utf-8"))
store = get_capability_store()
cfg = IndustryConfigLoader().load("banking")
composed = build_lane2_ontology(customer_ontology=cfg.ontology, canonical_model=cfg.model,
                                extraction_policy=cfg.extraction_policy)

neo = config["neo4j"]
driver = GraphDatabase.driver(neo["uri"], auth=(neo["user"], neo["password"]))
with driver.session() as s:
    s.run("MATCH (n {customer_id: $c}) DETACH DELETE n", c=CUSTOMER)
    s.run("MATCH (n:CustomerRoot {customer_id: $c}) DETACH DELETE n", c=CUSTOMER)


def writer_for(product_line):
    w = object.__new__(KGWriter)
    w.driver, w.logger, w.llm_client = driver, _Log(), None
    w._runtime_ontology = lambda: composed
    w._run_context = SimpleNamespace(
        tenant_context=SimpleNamespace(customer_id=CUSTOMER, tenant_id=TENANT, industry_id="banking"),
        ontology=SimpleNamespace(product_line_name=product_line, customer_ontology_id="proof-ontology",
                                 customer_ontology_version=1, ontology_version="6.0.0"),
    )
    return w


seed_counts = writer_for(CASES[0][2]).pre_seed_spine(DOMAIN, tenant_id=TENANT)
with driver.session() as s:
    spine_with_text = s.run(
        "MATCH (n {customer_id: $c}) WHERE (n:SubFunction OR n:Function) AND n.capability_text IS NOT NULL "
        "RETURN count(n) AS c", c=CUSTOMER).single()["c"]

rows = []
for prefix, index, pl, etype, value, level in CASES:
    block = next(b for b in blocks if b["file"].startswith(prefix) and b["index"] == index)
    hits = store.search(pl, block["text"], industry="banking", domain=DOMAIN)
    ctx = build_retrieved_context(pl, hits, industry="banking", domain=DOMAIN)
    top_sf, top_fn = hits["subfunctions"][0], hits["functions"][0]
    spine_node = top_sf["name"] if level == "SubFunction" else top_fn["name"]

    with driver.session() as s:  # stand-in for the extracted entity written by the KG writer
        s.run(
            f"MERGE (e:`{etype}` {{entity_id: $eid}}) "
            "SET e.name = $name, e.domain = $d, e.customer_id = $c, e.kg_node_type = $t, "
            "e.source_blocks = [$bid], e.confidence = 0.95 "
            "WITH e MATCH (dom:DomainRoot {domain: $d, customer_id: $c}) MERGE (e)-[:NODE_IN_DOMAIN]->(dom)",
            eid=f"proof:{block['block_id']}", name=value, d=DOMAIN, c=CUSTOMER, t=etype, bid=block["block_id"],
        )
    eb = SimpleNamespace(
        block=SimpleNamespace(block_id=block["block_id"], text=block["text"], source_block_ids=None),
        spine_node=spine_node, candidate_entities=[],
    )
    stats = writer_for(pl).link_content_to_spine(DOMAIN, [eb])
    with driver.session() as s:
        edge = s.run(
            "MATCH (e {entity_id: $eid})-[r:ANCHORED_TO]->(t) "
            "OPTIONAL MATCH (t)-[:PART_OF*1..2]->(pl:ProductLine) "
            "RETURN r.level AS level, t.name AS target, t.capability_id AS cap, "
            "left(t.definition, 120) AS definition, pl.name AS product_line",
            eid=f"proof:{block['block_id']}").single()
    rows.append({
        "block": f"{block['file']} #{index}", "text": " ".join(block["text"].split()),
        "product_line": pl,
        "top_subfunctions": [(h["name"], h["similarity"]) for h in hits["subfunctions"][:3]],
        "top_functions": [(h["name"], h["similarity"]) for h in hits["functions"][:2]],
        "context_chars": len(ctx), "spine_node": spine_node,
        "edge": dict(edge) if edge else None, "linked": stats.get("linked"),
    })

with driver.session() as s:
    rerun = writer_for(CASES[0][2]).link_content_to_spine(DOMAIN, [SimpleNamespace(
        block=SimpleNamespace(block_id=r_b["block_id"], text=r_b["text"], source_block_ids=None),
        spine_node=next(r["spine_node"] for r in rows if r["block"].endswith(f"#{r_b['index']}")),
        candidate_entities=[]) for r_b in blocks
        if any(r["block"] == f"{r_b['file']} #{r_b['index']}" for r in rows) and r_b["file"].startswith("MW-BRD")])
driver.close()

lines = ["# Capability RAG anchoring proof", "",
         f"Spine seeded for `{DOMAIN}` (customer `{CUSTOMER}`): {seed_counts}. "
         f"Spine nodes carrying capability text in Neo4j: {spine_with_text}.", "",
         "| Block (real text) | Product line | Top SubFunctions (similarity) | Top Functions | Context sent | Anchor written in Neo4j |",
         "|---|---|---|---|---|---|"]
for r in rows:
    subs = "<br>".join(f"{n} ({s:.2f})" for n, s in r["top_subfunctions"])
    fns = "<br>".join(f"{n} ({s:.2f})" for n, s in r["top_functions"])
    e = r["edge"]
    anchor = f"**{e['level']}**: {e['target']} (`{e['cap']}`)" if e else "none"
    lines.append(f"| {r['block']}: {r['text'][:160]} | {r['product_line']} | {subs} | {fns} | {r['context_chars']} chars | {anchor} |")
lines += ["", f"Re-run of the anchoring step on the MW-BRD blocks: {rerun}"]
report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
