"""Executable completion audit for the KF-V6 ingestion_bundle production goal."""
from __future__ import annotations

from pathlib import Path

import yaml


def test_requirement_bundle_artifacts_installed(kf_root: Path, bundle_root: Path):
    mapping = {
        "1_replace_pulse_files/extraction_policy_v6.yaml": "config/industries/banking/extraction_policy.yaml",
        "2_spine_preload/spine_preload.tsv": "config/industries/banking/spine_v6/spine_preload.tsv",
        "3_context_hook/capability_context_v6.jsonl": "kbfabric_ingest/ingest/v6_context/capability_context_v6.jsonl",
        "4_post_step/derive_anchored_to.py": "kbfabric_ingest/ingest/v6_anchoring.py",
    }
    for src, dst in mapping.items():
        assert (bundle_root / src).is_file()
        assert (kf_root / dst).is_file()


def test_requirement_production_ontology_and_policy(banking_loader):
    cfg = banking_loader.load("banking")
    assert cfg.ontology["version"] == "6.0.0"
    assert cfg.extraction_policy["version"] == "6.0.0"
    assert "ANCHORED_TO" in {r["name"] for r in cfg.model["relationship_types"]}


def test_requirement_legacy_loader_aligned(kf_root: Path, banking_loader):
    from kbfabric_ingest.ingest.config import clear_caches, get_ontology

    clear_caches()
    enterprise = get_ontology()
    banking = banking_loader.load("banking").ontology
    assert enterprise["version"] == "6.0.0"
    assert enterprise["domains"] == banking["domains"]


def test_requirement_checks_live_under_project_test(project_root: Path):
    test_root = project_root / "test"
    assert test_root.is_dir()
    suites = sorted(p.name for p in test_root.glob("test_*.py"))
    required = {
        "test_bundle_installed.py",
        "test_production_gates.py",
        "test_anchoring.py",
        "test_production_cleanliness.py",
        "test_composed_enterprise_ontology.py",
        "test_offline_pipeline_sim.py",
        "test_ontology_admission_gates.py",
        "test_goal_audit_checklist.py",
    }
    missing = sorted(required - set(suites))
    assert missing == [], missing


def test_requirement_production_cleanup(kf_root: Path):
    assert not (kf_root / "docs" / "v6_evidence").exists()
    assert list(kf_root.rglob("*.v5.bak")) == []
    ontology = yaml.safe_load(
        (kf_root / "config/industries/banking/ontology.yaml").read_text(encoding="utf-8")
    )
    assert ontology["version"] != "6.0.0-draft"
    model_head = (kf_root / "config/canonical/model.yaml").read_text(encoding="utf-8")[
        :200
    ]
    assert "PROPOSED model.yaml for policy v6" not in model_head
    hook = (
        kf_root / "kbfabric_ingest/ingest/v6_context/ontology_context_hook.py"
    ).read_text(encoding="utf-8")
    assert "DRAFT: not wired" not in hook
    assert "Pulse loader was never supplied" not in hook
