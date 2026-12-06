"""Static wiring inventory: every required integration point must be present."""
from __future__ import annotations

from pathlib import Path


def test_prompts_import_context_hook(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/llm/prompts.py").read_text(encoding="utf-8")
    assert "v6_context.ontology_context_hook" in src
    assert "build_ontology_context" in src
    assert "CAPABILITY CONTEXT:" in src
    # Fixed: a priority-ordered budget replaces the 12,000-char tail cut.
    assert "_CAPABILITY_CONTEXT_CHAR_BUDGET = 16000" in src
    assert "_CAPABILITY_CONTEXT_CHAR_CAP" not in src


def test_ie_admission_writer_thresholds_aligned(kf_root: Path):
    # Fixed: one constant (confidence_bands.WRITE_THRESHOLD) instead of three
    # hard-coded 0.90 literals.
    from kbfabric_ingest.ingest.confidence_bands import WRITE_THRESHOLD
    from kbfabric_ingest.ingest.ontology_admission import (
        DEFAULT_ENTITY_CONFIDENCE_THRESHOLD,
        DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD,
    )

    assert WRITE_THRESHOLD == 0.90
    assert DEFAULT_ENTITY_CONFIDENCE_THRESHOLD == WRITE_THRESHOLD
    assert DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD == WRITE_THRESHOLD
    for rel in ("ingest/ie_client.py", "ingest/ontology_admission.py", "ingest/kg_writer.py"):
        src = (kf_root / "kbfabric_ingest" / rel).read_text(encoding="utf-8")
        assert "confidence_bands" in src, rel


def test_anchored_to_present_in_all_industry_policies(kf_root: Path):
    industries = (
        "banking",
        "insurance",
        "health_insurance_care_services",
    )
    for industry in industries:
        text = (
            kf_root / f"config/industries/{industry}/extraction_policy.yaml"
        ).read_text(encoding="utf-8")
        assert "name: ANCHORED_TO" in text, industry


def test_spine_preload_tsv_columns(kf_root: Path):
    header = (
        kf_root / "config/industries/banking/spine_v6/spine_preload.tsv"
    ).read_text(encoding="utf-8").splitlines()[0]
    cols = header.split("\t")
    for required in (
        "product_line",
        "function",
        "subfunction",
        "description",
    ):
        assert required in cols


def test_insurance_health_policies_synced_for_model(banking_loader):
    model = {
        r["name"]
        for r in banking_loader.load("banking").model["relationship_types"]
    }
    for industry in ("insurance", "health_insurance_care_services"):
        policy = {
            r["name"]
            for r in banking_loader.load(industry).extraction_policy[
                "relationship_types"
            ]
        }
        assert policy == model
