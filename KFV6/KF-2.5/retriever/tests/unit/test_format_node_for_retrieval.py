"""Unit tests for description-aware node display formatting."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "custom_ml"))

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever  # noqa: E402
from kbfabric_hybrid_retriever.models import SeedCandidate  # noqa: E402


def _retriever_stub() -> HybridRetriever:
    obj = HybridRetriever.__new__(HybridRetriever)
    obj._rel_natural = {}
    return obj


def test_instance_description_preferred():
    r = _retriever_stub()
    canonical, display = r.format_node_for_retrieval(
        "FR-04",
        description="The system shall auto-generate a repayment schedule",
        kg_node_type="Requirement",
    )
    assert canonical == "FR-04"
    assert display == "FR-04 : The system shall auto-generate a repayment schedule"


def test_no_description_when_neo4j_missing():
    r = _retriever_stub()
    canonical, display = r.format_node_for_retrieval(
        "FR-04",
        description="",
        kg_node_type="Requirement",
    )
    assert canonical == "FR-04"
    assert display == "FR-04"


def test_bare_name_when_no_descriptions():
    r = _retriever_stub()
    canonical, display = r.format_node_for_retrieval(
        "Loan Booking",
        description=None,
        kg_node_type="Process",
        name_display="Loan Booking",
    )
    assert canonical == "Loan Booking"
    assert display == "Loan Booking"


def test_node_for_retrieval_omits_empty_description():
    r = _retriever_stub()
    enriched = r._node_for_retrieval({
        "name": "FR-04",
        "name_display": "FR-04",
        "description": "",
        "type": "Requirement",
    })
    assert "description" not in enriched
    assert enriched["canonical_name"] == "FR-04"
    assert enriched["name"] == "FR-04"
    assert enriched["display_name"] == "FR-04"


def test_node_for_retrieval_keeps_neo4j_description():
    r = _retriever_stub()
    enriched = r._node_for_retrieval({
        "name": "FR-04",
        "description": "The system shall auto-generate a repayment schedule",
        "type": "Requirement",
    })
    assert enriched["description"] == "The system shall auto-generate a repayment schedule"
    assert enriched["name"] == "FR-04"
    assert enriched["canonical_name"] == "FR-04"
    assert enriched["display_name"] == "FR-04 : The system shall auto-generate a repayment schedule"


def test_format_path_keeps_canonical_and_display_apart():
    r = _retriever_stub()
    path = {
        "_rerank_score": 0.9,
        "_node_chain": [
            {
                "name": "FR-04",
                "canonical_name": "FR-04",
                "display_name": "FR-04 : The system shall auto-generate",
                "description": "The system shall auto-generate",
                "type": "Requirement",
            },
            {
                "name": "Loan Booking",
                "canonical_name": "Loan Booking",
                "display_name": "Loan Booking",
                "type": "Process",
            },
        ],
        "_rel_chain": ["IMPACTS"],
        "chain_symbolic": '(Requirement:"FR-04")-[:IMPACTS]->(Process:"Loan Booking")',
        "chain_natural": "FR-04 : The system shall auto-generate impacts Loan Booking",
    }
    formatted = r._format_path(path)
    assert formatted["path_text"] == path["chain_symbolic"]
    assert formatted["source_evidence"] == path["chain_natural"]
    assert formatted["from_entity"]["name"] == "FR-04"
    assert formatted["from_entity"]["description"] == "The system shall auto-generate"
    assert formatted["from_entity"]["canonical_name"] == "FR-04"
    assert formatted["to_entity"]["name"] == "Loan Booking"
    assert formatted["to_entity"]["description"] == ""
    assert formatted["hops"][0]["from"] == "FR-04 : The system shall auto-generate"
    assert formatted["hops"][0]["to"] == "Loan Booking"


def test_entity_lexical_document_includes_description():
    r = _retriever_stub()
    doc = r._entity_lexical_document({
        "name": "FR-04",
        "name_display": "FR-04",
        "description": "repayment schedule EMI",
        "aliases": [],
    })
    assert "repayment schedule EMI" in doc


def test_lexical_gate_uses_description_overlap():
    r = _retriever_stub()
    candidate = SeedCandidate(
        entity_id="e1",
        name="FR-04",
        description="The system shall auto-generate a repayment schedule",
        lexical_score=6.0,
        lexical_rank=5,
    )
    passed, reason = r._passes_lexical_gate(
        candidate,
        lexical_rank=5,
        important_terms={"repayment"},
        min_score=10.0,
        top_rank_allowance=20,
        min_top_rank_score=5.0,
    )
    assert passed is True
    assert reason == "top_rank_with_name_overlap"


if __name__ == "__main__":
    test_instance_description_preferred()
    test_no_description_when_neo4j_missing()
    test_bare_name_when_no_descriptions()
    test_node_for_retrieval_omits_empty_description()
    test_node_for_retrieval_keeps_neo4j_description()
    test_format_path_keeps_canonical_and_display_apart()
    test_entity_lexical_document_includes_description()
    test_lexical_gate_uses_description_overlap()
    print("PASS: format_node_for_retrieval tests")
