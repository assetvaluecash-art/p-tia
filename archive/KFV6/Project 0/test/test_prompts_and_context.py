"""Prompt assembly, example caps, and capability-context injection."""
from __future__ import annotations

from collections import Counter

from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology
from kbfabric_ingest.ingest.ontology_prompt import (
    CLASSIFICATION_DECISION_TREE,
    build_full_ontology_prompt,
    get_ie_examples_from_ontology,
)
from kbfabric_ingest.llm.prompts import (
    SYSTEM_PROMPTS,
    _CAPABILITY_CONTEXT_CHAR_CAP,
    build_ie_user_content,
    get_system_prompt,
)


def _composed(banking_loader):
    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    composed["frozen_run_scope"] = {
        "product_line_name": "Corporate Accounts and Cash Management",
        "domain_id": "corporate_commercial",
    }
    return composed


def test_classification_tree_cleared():
    assert CLASSIFICATION_DECISION_TREE == ""


def test_system_prompt_formats():
    prompt = get_system_prompt("ie_text")
    rendered = prompt.format(
        ontology_context="ONTOLOGY",
        classification_tree="",
        formatted_examples="EXAMPLES",
    )
    assert "ONTOLOGY" in rendered
    assert "EXAMPLES" in rendered
    assert "ANCHORED_TO" in SYSTEM_PROMPTS["ie_text"]
    assert "0.95" in SYSTEM_PROMPTS["ie_text"]


def test_full_ontology_prompt_has_no_spine_hierarchy_dump(banking_loader):
    prompt = build_full_ontology_prompt(
        _composed(banking_loader), domain="corporate_commercial"
    )
    assert "SPINE HIERARCHY" not in prompt
    assert "Do not use domain_root" in prompt or "Leave spine_node empty" in prompt


def test_examples_capped_at_four_per_type(banking_loader):
    examples = get_ie_examples_from_ontology(_composed(banking_loader))
    counts = Counter(e["kg_node_type"] for e in examples)
    assert counts
    assert max(counts.values()) <= 4


def test_user_content_includes_capped_capability_context():
    assert _CAPABILITY_CONTEXT_CHAR_CAP == 12000
    user = build_ie_user_content(
        [("payment screening outbound transfer limits", "corporate_commercial")],
        "corporate_commercial",
        product_line="Corporate Accounts and Cash Management",
    )
    assert "CAPABILITY CONTEXT:" in user
    assert "PRODUCT LINE:" in user
    body = user.split("CAPABILITY CONTEXT:\n", 1)[1]
    # body includes context then blank line / return instruction; cap applies to ctx alone
    assert len(body) >= 100
    # truncated context must not exceed cap by more than join overhead
    ctx_only = body.split("\n\nReturn only the JSON array", 1)[0]
    assert len(ctx_only) <= _CAPABILITY_CONTEXT_CHAR_CAP


def test_client_passes_product_line(kf_root):
    src = (kf_root / "kbfabric_ingest/llm/client.py").read_text(encoding="utf-8")
    assert src.count("product_line=product_line") >= 2
    assert "product_line_name" in src
