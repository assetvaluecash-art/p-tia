"""Offline production simulation: config → context → gates → derive (no network/ports)."""
from __future__ import annotations

from collections import Counter

from kbfabric_ingest.ingest.config import clear_caches, get_ontology
from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology
from kbfabric_ingest.ingest.ontology_admission import (
    DEFAULT_ENTITY_CONFIDENCE_THRESHOLD,
    DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD,
)
from kbfabric_ingest.ingest.ontology_prompt import (
    CLASSIFICATION_DECISION_TREE,
    build_full_ontology_prompt,
    get_ie_examples_from_ontology,
)
from kbfabric_ingest.ingest.v6_anchoring import derive
from kbfabric_ingest.llm.prompts import build_ie_user_content, get_system_prompt

PL = "Corporate Accounts and Cash Management"
DOMAIN = "corporate_commercial"
BLOCK = (
    "FR-01: The cash platform shall enforce daily outbound transfer limits "
    "and reject payments that exceed the configured customer limit."
)


def test_offline_end_to_end_contract(banking_loader):
    clear_caches()
    legacy = get_ontology()
    assert legacy["version"] == "6.0.0"

    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    composed["frozen_run_scope"] = {
        "product_line_name": PL,
        "domain_id": DOMAIN,
        "industry_id": "banking",
    }

    assert CLASSIFICATION_DECISION_TREE == ""
    prompt = build_full_ontology_prompt(composed, domain=DOMAIN)
    assert "SPINE HIERARCHY" not in prompt
    assert "ANCHORED_TO" in prompt or "ANCHORED_TO" in get_system_prompt("ie_text")

    examples = get_ie_examples_from_ontology(composed)
    assert max(Counter(e["kg_node_type"] for e in examples).values()) <= 4

    user = build_ie_user_content([(BLOCK, DOMAIN)], DOMAIN, product_line=PL)
    assert "CAPABILITY CONTEXT:" in user
    assert "PRODUCT LINE:" in user

    # Simulate a confirmed IE node and a reject-band node.
    sf = None
    for domain in cfg.ontology["domains"]:
        for pl in domain.get("spine") or []:
            if pl["ProductLine"] != PL:
                continue
            for fn in pl.get("functions") or []:
                if fn.get("subfunctions"):
                    sf = fn["subfunctions"][0]
                    break
            if sf:
                break
        if sf:
            break
    assert sf

    confirmed = {
        "type": "Requirement",
        "value": "FR-01 Daily outbound transfer limits enforced",
        "confidence": 0.95,
        "spine_node": sf,
    }
    review = {
        "type": "Requirement",
        "value": "FR-02 Probable limit wording",
        "confidence": 0.75,
        "spine_node": sf,
    }
    edges = derive([confirmed, review], PL, threshold=0.90)
    assert len(edges) == 1
    assert edges[0]["rel_type"] == "ANCHORED_TO"
    assert edges[0]["to_value"] == sf
    assert edges[0]["from_value"] == confirmed["value"]

    assert DEFAULT_ENTITY_CONFIDENCE_THRESHOLD == 0.90
    assert DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD == 0.90
    # Gate semantics used by production: only > 0.90 passes.
    assert confirmed["confidence"] > DEFAULT_ENTITY_CONFIDENCE_THRESHOLD
    assert not (review["confidence"] > DEFAULT_ENTITY_CONFIDENCE_THRESHOLD)
