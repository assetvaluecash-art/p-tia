"""Unit tests for Weaviate-chunk-scoped Neo4j seeding."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "custom_ml"))

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever  # noqa: E402


def _retriever_stub(**config_overrides) -> HybridRetriever:
    obj = HybridRetriever.__new__(HybridRetriever)
    obj._rel_natural = {}
    obj._config = {
        "retrieval": {
            "chunk_scoped_graph": True,
            "graph_seed": {
                "semantic_weight": 0.70,
                "lexical_weight": 0.30,
                "structural_weight": 0.15,
                "semantic_candidate_limit": 100,
                "lexical_candidate_limit": 100,
                "final_seed_limit": 8,
                "lexical_gate_min_score": 0.0,
                "lexical_gate_top_rank_allowance": 20,
                "lexical_gate_min_top_rank_score": 0.0,
            },
            **config_overrides.get("retrieval", {}),
        }
    }
    if "retrieval" in config_overrides:
        obj._config["retrieval"].update(config_overrides["retrieval"])
    obj._neo4j = MagicMock()
    obj._embedder = MagicMock()
    obj._embedder.encode_single.return_value = [1.0, 0.0, 0.0]
    return obj


def test_block_ids_from_chunks_dedupes():
    r = _retriever_stub()
    ids = r._block_ids_from_chunks([
        {"_weaviate_id": "a"},
        {"_weaviate_id": "a"},
        {"block_id": "b"},
        {"_weaviate_id": ""},
    ])
    assert ids == ["a", "b"]


def test_chunk_scoped_flag_defaults_true():
    r = _retriever_stub()
    assert r._chunk_scoped_graph_enabled() is True
    r._config["retrieval"]["chunk_scoped_graph"] = False
    assert r._chunk_scoped_graph_enabled() is False


def test_semantic_from_pool_only_scores_pool_rows():
    r = _retriever_stub()
    pool = [
        {
            "entity_id": "e1",
            "name": "SME Loan",
            "name_display": "SME Loan",
            "description": "",
            "kg_node_type": "Requirement",
            "pagerank": 0.1,
            "embedding": [1.0, 0.0, 0.0],
        },
        {
            "entity_id": "e2",
            "name": "Other",
            "name_display": "Other",
            "description": "",
            "kg_node_type": "Requirement",
            "pagerank": 0.1,
            "embedding": [0.0, 1.0, 0.0],
        },
    ]
    scored = r._semantic_candidates_from_pool(
        pool, [1.0, 0.0, 0.0], limit=10, primary_categories=None,
    )
    assert [s["entity_id"] for s in scored] == ["e1", "e2"]
    assert scored[0]["semantic_score"] > scored[1]["semantic_score"]


def test_select_seed_entities_chunk_scoped_empty_pool():
    r = _retriever_stub()
    r._entities_for_block_ids = MagicMock(return_value=[])  # type: ignore[method-assign]
    selected = r._select_seed_entities(
        query_text="Intent: x\nQuery: SME",
        raw_query="SME",
        domain_key="corporate_commercial",
        pattern={"primary_categories": [], "secondary_categories": []},
        block_ids=["block-1"],
    )
    assert selected == []
    r._entities_for_block_ids.assert_called_once()


def test_select_seed_entities_chunk_scoped_ranks_pool():
    r = _retriever_stub()
    pool = [
        {
            "entity_id": "keep-me",
            "name": "SME Loan Booking Requirement",
            "name_display": "SME Loan Booking Requirement",
            "description": "Temenos booking",
            "kg_node_type": "Requirement",
            "aliases": [],
            "pagerank": 0.5,
            "embedding": [1.0, 0.0, 0.0],
        },
        {
            "entity_id": "also-pool",
            "name": "Unrelated Name",
            "name_display": "Unrelated Name",
            "description": "zzz",
            "kg_node_type": "Process",
            "aliases": [],
            "pagerank": 0.1,
            "embedding": [0.0, 1.0, 0.0],
        },
    ]
    r._entities_for_block_ids = MagicMock(return_value=pool)  # type: ignore[method-assign]
    r._retrieve_semantic_entity_candidates = MagicMock(  # type: ignore[method-assign]
        side_effect=AssertionError("must not call global semantic search"),
    )
    r._retrieve_lexical_entity_candidates = MagicMock(  # type: ignore[method-assign]
        side_effect=AssertionError("must not call global lexical search"),
    )

    selected = r._select_seed_entities(
        query_text="Intent: change\nQuery: SME loan booking Temenos",
        raw_query="SME loan booking Temenos",
        domain_key="corporate_commercial",
        pattern={
            "primary_categories": ["Requirement", "Process"],
            "secondary_categories": ["TestCase"],
        },
        block_ids=["ab948ad7-46d6-5e32-aa74-ea59b5d62ada"],
    )
    assert selected
    assert {s.entity_id for s in selected} <= {"keep-me", "also-pool"}
    assert selected[0].entity_id == "keep-me"


def test_expand_paths_passes_block_ids():
    r = _retriever_stub()
    captured: dict = {}

    def _fake_select(**kwargs):
        captured.update(kwargs)
        return []

    r._select_seed_entities = _fake_select  # type: ignore[method-assign]
    out = r._expand_paths(
        "search",
        top_k=5,
        pattern={"relationship_types": [], "max_depth": 2},
        block_ids=["b1", "b2"],
    )
    assert out == []
    assert captured.get("block_ids") == ["b1", "b2"]


def test_strict_path_keeps_only_chunk_evidence_blocks():
    r = _retriever_stub()
    allowed = {"chunk-a", "chunk-b"}
    keep = {
        "chain_symbolic": "(A)-[:USES]->(B)",
        "_source_block_id": "chunk-a",
        "_prov_chain": [{"source_block_id": "chunk-a"}],
    }
    drop_other_block = {
        "chain_symbolic": "(A)-[:USES]->(C)",
        "_source_block_id": "other-block",
        "_prov_chain": [{"source_block_id": "other-block"}],
    }
    drop_empty = {
        "chain_symbolic": "(A)-[:USES]->(D)",
        "_source_block_id": "",
        "_prov_chain": [{"source_block_id": None}],
    }
    drop_mixed = {
        "chain_symbolic": "(A)-[:USES]->(E)-[:IMPACTS]->(F)",
        "_source_block_id": "chunk-a",
        "_prov_chain": [
            {"source_block_id": "chunk-a"},
            {"source_block_id": "foreign-block"},
        ],
    }
    assert r._path_grounded_in_chunk_blocks(keep, allowed) is True
    assert r._path_grounded_in_chunk_blocks(drop_other_block, allowed) is False
    assert r._path_grounded_in_chunk_blocks(drop_empty, allowed) is False
    assert r._path_grounded_in_chunk_blocks(drop_mixed, allowed) is False

    filtered = r._filter_paths_to_chunk_blocks(
        [keep, drop_other_block, drop_empty, drop_mixed],
        ["chunk-a", "chunk-b"],
    )
    assert filtered == [keep]


def test_strict_defaults_false_soft_boost_keeps_sibling_paths():
    r = _retriever_stub()
    assert r._strict_chunk_path_evidence_enabled() is False
    assert r._chunk_evidence_path_boost() == 1.25

    grounded = {
        "chain_symbolic": "(Req)-[:IMPACTS]->(System)",
        "_decay_score": 0.9,
        "_source_block_id": "chunk-a",
        "_prov_chain": [{"source_block_id": "chunk-a"}],
    }
    sibling = {
        "chain_symbolic": "(Process)-[:USES]->(T24)",
        "_decay_score": 0.9,
        "_source_block_id": "sibling-page-2",
        "_prov_chain": [{"source_block_id": "sibling-page-2"}],
    }
    out = r._boost_paths_with_chunk_evidence(
        [sibling, grounded],
        ["chunk-a"],
    )
    assert len(out) == 2
    assert out[0] is grounded
    assert grounded["_decay_score"] == round(0.9 * 1.25, 4)
    assert grounded.get("_chunk_evidence_grounded") is True
    assert sibling.get("_chunk_evidence_grounded") is False
    assert sibling["_decay_score"] == 0.9


def test_journey_expansion_flat_hop_score_no_length_ranking():
    r = _retriever_stub()
    assert r._journey_expansion_enabled() is True
    assert r._journey_hop_decay() == 1.0

    one_hop = r._path_decay_for_hops(1, journey=True)
    two_hop = r._path_decay_for_hops(2, journey=True)
    four_hop = r._path_decay_for_hops(4, journey=True)
    # Flat: hop length does not change base path score.
    assert one_hop == 1.0
    assert two_hop == 1.0
    assert four_hop == 1.0
    # Legacy non-journey still decays by length.
    assert r._path_decay_for_hops(2, journey=False) == (0.9 ** 2)


def test_path_expansion_cypher_directions():
    r = _retriever_stub()
    down = r._path_expansion_cypher(
        max_depth=4,
        direction="downstream",
        length_order="desc",
        rel_filter="AND ALL(r IN relationships(path) WHERE type(r) IN $rel_types)",
        path_domain_filter=" ",
    )
    up = r._path_expansion_cypher(
        max_depth=4,
        direction="upstream",
        length_order="asc",
        rel_filter="AND ALL(r IN relationships(path) WHERE type(r) IN $rel_types)",
        path_domain_filter=" ",
    )
    assert "(seed)-[*1..4]->(target)" in down
    assert "ORDER BY hop_count DESC" in down
    assert "(seed)<-[*1..4]-(target)" in up
    assert "ORDER BY hop_count ASC" in up


def test_format_path_includes_direction_and_seed():
    formatted = HybridRetriever._format_path({
        "chain_symbolic": '(Domain:"Retail")-[:PART_OF]->(Process:"Disburse")',
        "chain_natural": "Retail part of Disburse",
        "_decay_score": 0.8,
        "_node_chain": [
            {"name": "Retail", "canonical_name": "Retail", "type": "Domain", "description": ""},
            {"name": "Disburse", "canonical_name": "Disburse", "type": "Process", "description": ""},
        ],
        "_rel_chain": ["PART_OF"],
        "_direction": "upstream",
        "_seed_entity": {
            "name": "Disburse",
            "description": "",
            "type": "Process",
            "canonical_name": "Disburse",
        },
        "_source_block_id": "b1",
        "_source_file": "x.docx",
        "_source_page": 1,
    })
    assert formatted["direction"] == "upstream"
    assert formatted["seed_entity"]["name"] == "Disburse"
    assert formatted["hop_count"] == 1


if __name__ == "__main__":
    test_block_ids_from_chunks_dedupes()
    test_chunk_scoped_flag_defaults_true()
    test_semantic_from_pool_only_scores_pool_rows()
    test_select_seed_entities_chunk_scoped_empty_pool()
    test_select_seed_entities_chunk_scoped_ranks_pool()
    test_expand_paths_passes_block_ids()
    test_strict_path_keeps_only_chunk_evidence_blocks()
    test_strict_defaults_false_soft_boost_keeps_sibling_paths()
    test_journey_expansion_flat_hop_score_no_length_ranking()
    test_path_expansion_cypher_directions()
    test_format_path_includes_direction_and_seed()
    print("OK")
