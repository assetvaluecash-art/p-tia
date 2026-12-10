"""Live Cypher checks for the KF-V6 graph fixes (needs a disposable Neo4j 5).

Set KF_TEST_NEO4J_URI (e.g. bolt://localhost:17687), KF_TEST_NEO4J_USER and
KF_TEST_NEO4J_PASSWORD. The test only touches nodes with customer_id
"kf-fix-test" and deletes them before and after.
"""
from __future__ import annotations

import os
import re
from types import SimpleNamespace

import pytest

URI = os.environ.get("KF_TEST_NEO4J_URI")
pytestmark = pytest.mark.skipif(not URI, reason="Set KF_TEST_NEO4J_URI to run live Neo4j checks")

CUSTOMER = "kf-fix-test"
DOMAIN = "wealth_securities_management"
PL = "Private Banking and Wealth Management"
FN = "Wealth Advisory"
SF_A = "Wealth Client Onboarding and Investor Classification"
SF_B = "Investment Proposal and Recommendation"


class _Log:
    def info(self, *a, **k): pass
    def warning(self, *a, **k): pass
    def error(self, *a, **k): pass
    def debug(self, *a, **k): pass


@pytest.fixture()
def driver():
    from neo4j import GraphDatabase

    drv = GraphDatabase.driver(
        URI,
        auth=(os.environ.get("KF_TEST_NEO4J_USER", "neo4j"), os.environ.get("KF_TEST_NEO4J_PASSWORD", "")),
    )
    with drv.session() as s:
        s.run("MATCH (n {customer_id: $c}) DETACH DELETE n", c=CUSTOMER)
    yield drv
    with drv.session() as s:
        s.run("MATCH (n {customer_id: $c}) DETACH DELETE n", c=CUSTOMER)
    drv.close()


def _seed(driver):
    with driver.session() as s:
        s.run(
            """
            CREATE (dr:DomainRoot {domain: $d, customer_id: $c, entity_id: 'dr'})
            CREATE (pl:ProductLine {name: $pl, domain: $d, customer_id: $c, entity_id: 'pl'})
            CREATE (fn:Function {name: $fn, domain: $d, customer_id: $c, entity_id: 'fn'})
            CREATE (a:SubFunction {name: $a, domain: $d, customer_id: $c, entity_id: 'sfA'})
            CREATE (b:SubFunction {name: $b, domain: $d, customer_id: $c, entity_id: 'sfB'})
            CREATE (fn)-[:PART_OF]->(pl), (a)-[:PART_OF]->(fn), (b)-[:PART_OF]->(fn)
            CREATE (pl)-[:NODE_IN_DOMAIN]->(dr), (fn)-[:NODE_IN_DOMAIN]->(dr),
                   (a)-[:NODE_IN_DOMAIN]->(dr), (b)-[:NODE_IN_DOMAIN]->(dr)
            """,
            d=DOMAIN, c=CUSTOMER, pl=PL, fn=FN, a=SF_A, b=SF_B,
        )
        rows = [
            ("Requirement", "BR-03 Prospect converts after KYC", "e1", "b1"),
            ("Requirement", "BR-04 Mandate uploaded", "e5", "b1"),
            ("Requirement", "BR-05 Proposal reviewed", "e6", "b1"),
            ("Process", "Client onboarding flow", "e2", "b2"),
            ("Actor", "Relationship Manager front office", "e8", "b1"),   # not anchorable
            ("Requirement", "OLD-01 Earlier document item", "e9", "b-old"),  # other batch
        ]
        for label, name, eid, blk in rows:
            s.run(
                f"CREATE (n:`{label}` {{name: $n, entity_id: $e, domain: $d, customer_id: $c, "
                "kg_node_type: $l, source_blocks: [$b]}) "
                "WITH n MATCH (dr:DomainRoot {customer_id: $c}) CREATE (n)-[:NODE_IN_DOMAIN]->(dr)",
                n=name, e=eid, d=DOMAIN, c=CUSTOMER, l=label, b=blk,
            )
        s.run(
            "MATCH (e {entity_id: 'e5', customer_id: $c}), (b:SubFunction {entity_id: 'sfB'}) "
            "CREATE (e)-[:ANCHORED_TO]->(b)",
            c=CUSTOMER,
        )


def _writer(driver, banking_loader):
    from kbfabric_ingest.ingest.kg_writer import KGWriter
    from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology

    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology, canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    w = object.__new__(KGWriter)
    w._run_context = SimpleNamespace(
        tenant_context=SimpleNamespace(customer_id=CUSTOMER, tenant_id="t"),
    )
    w._runtime_ontology = lambda: composed
    w._run_product_line_name = lambda: PL
    w.driver = driver
    w.logger = _Log()
    return w


def _anchors(driver):
    with driver.session() as s:
        return sorted(
            (r["e"], r["s"], r["level"]) for r in s.run(
                "MATCH (e {customer_id: $c})-[r:ANCHORED_TO]->(s) WHERE s:SubFunction OR s:Function "
                "RETURN e.entity_id AS e, s.entity_id AS s, r.level AS level", c=CUSTOMER,
            )
        )


def test_link_content_to_spine_live(driver, banking_loader):
    _seed(driver)
    blocks = [
        SimpleNamespace(
            block=SimpleNamespace(block_id="b1", text="t", source_block_ids=None),
            spine_node=SF_A,
            candidate_entities=[{"type": "Requirement", "value": "BR-05 Proposal reviewed", "spine_node": SF_B}],
        ),
        SimpleNamespace(
            block=SimpleNamespace(block_id="b2", text="t", source_block_ids=None),
            spine_node=FN, candidate_entities=[],
        ),
    ]
    stats = _writer(driver, banking_loader).link_content_to_spine(DOMAIN, blocks)

    # e1 -> A (block anchor), e6 -> B (own anchor), e5 keeps its existing B
    # anchor (conflict recorded); Process e2 has a Function-level anchor, so it
    # is anchored to the Function (two levels); Actor e8 is not anchorable; e9
    # belongs to another batch.
    expected = [
        ("e1", "sfA", "SubFunction"),
        ("e2", "fn", "Function"),
        ("e5", "sfB", None),            # seeded edge, written before the fix (no level)
        ("e6", "sfB", "SubFunction"),
    ]
    assert _anchors(driver) == expected
    assert stats["linked"] == 3 and stats["anchor_conflicts"] == 1
    assert stats["linked_function"] == 1 and stats["linked_subfunction"] == 2
    with driver.session() as s:
        conflicts = s.run(
            "MATCH (e {entity_id: 'e5', customer_id: $c}) RETURN e.anchor_conflicts AS c", c=CUSTOMER,
        ).single()["c"]
    assert conflicts == [SF_A]

    # Re-running is idempotent: no duplicate edges, no new conflicts.
    again = _writer(driver, banking_loader).link_content_to_spine(DOMAIN, blocks)
    assert _anchors(driver) == expected
    assert again["linked"] == 0 and again["already_anchored"] == 3


def test_function_anchor_upgrades_to_subfunction_live(driver, banking_loader):
    _seed(driver)
    w = _writer(driver, banking_loader)

    def block(spine):
        return [SimpleNamespace(block=SimpleNamespace(block_id="b2", text="t", source_block_ids=None),
                                spine_node=spine, candidate_entities=[])]

    w.link_content_to_spine(DOMAIN, block(FN))      # first document: only the Function fits
    assert ("e2", "fn", "Function") in _anchors(driver)
    stats = w.link_content_to_spine(DOMAIN, block(SF_A))  # later: a SubFunction of that Function
    assert stats["upgraded_to_subfunction"] == 1
    e2 = [a for a in _anchors(driver) if a[0] == "e2"]
    assert e2 == [("e2", "sfA", "SubFunction")]     # one anchor, now the specific one


def test_orphan_safety_net_skips_anchored_nodes_live(driver, banking_loader):
    _seed(driver)
    w = _writer(driver, banking_loader)
    w.link_content_to_spine(DOMAIN, [SimpleNamespace(
        block=SimpleNamespace(block_id="b1", text="t", source_block_ids=None),
        spine_node=SF_A, candidate_entities=[],
    )])
    w.attach_orphans_to_spine(DOMAIN)
    with driver.session() as s:
        to_unlinked = {
            r["e"] for r in s.run(
                "MATCH (e {customer_id: $c})-[:PART_OF]->(:Function {name: 'Unlinked'}) "
                "RETURN e.entity_id AS e", c=CUSTOMER,
            )
        }
    assert "e1" not in to_unlinked  # anchored -> not an orphan
    assert "e8" in to_unlinked      # truly orphaned Actor still gets the safety net


def test_retriever_hub_guard_live(driver, retriever_root):
    _seed(driver)
    with driver.session() as s:
        s.run(
            "MATCH (e {customer_id: $c}) WHERE e.entity_id IN ['e1','e5','e6'] "
            "MATCH (a:SubFunction {entity_id: 'sfA', customer_id: $c}) MERGE (e)-[:ANCHORED_TO]->(a)",
            c=CUSTOMER,
        )
    src = (retriever_root / "kbfabric_hybrid_retriever/hybrid_retriever.py").read_text(encoding="utf-8")
    guard = re.search(r'rel_filter \+= \(\s*(".*?")\s*\)', src, re.S).group(1)
    guard = "".join(re.findall(r'"(.*?)"', guard))
    rel_types = ["IMPLEMENTS", "GOVERNED_BY", "USES", "PART_OF", "IMPACTS", "ANCHORED_TO"]
    query = (
        "MATCH path = (seed)-[*1..2]-(target) "
        "WHERE seed.entity_id IN ['e1'] AND seed.customer_id = $c AND seed <> target "
        "AND ALL(r IN relationships(path) WHERE type(r) IN $rel_types) "
        f"{guard} "
        "RETURN [n IN nodes(path) | n.entity_id] AS ids, [r IN relationships(path) | type(r)] AS rels"
    )
    with driver.session() as s:
        paths = [(tuple(r["ids"]), tuple(r["rels"])) for r in s.run(query, c=CUSTOMER, rel_types=rel_types)]
    reached = {ids[-1] for ids, _ in paths}
    assert "sfA" in reached and "fn" in reached        # anchor, then climb the spine
    assert not reached & {"e5", "e6"}                  # no sibling walk through the hub
    assert all(rels.count("ANCHORED_TO") <= 1 for _, rels in paths)
