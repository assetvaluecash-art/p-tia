"""Static wiring inventory: every required integration point must be present."""
from __future__ import annotations

from pathlib import Path


def test_prompts_import_context_hook(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/llm/prompts.py").read_text(encoding="utf-8")
    assert "v6_context.ontology_context_hook" in src
    assert "build_ontology_context" in src
    assert "CAPABILITY CONTEXT:" in src
    assert "_CAPABILITY_CONTEXT_CHAR_CAP = 12000" in src


def test_ie_admission_writer_thresholds_aligned(kf_root: Path):
    ie = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    adm = (kf_root / "kbfabric_ingest/ingest/ontology_admission.py").read_text(
        encoding="utf-8"
    )
    kw = (kf_root / "kbfabric_ingest/ingest/kg_writer.py").read_text(encoding="utf-8")
    assert "0.90" in ie and "0.90" in adm and "0.90" in kw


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
