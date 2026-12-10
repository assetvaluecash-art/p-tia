"""KF-V6 docs tree should not keep dated defect/history packs in production."""
from __future__ import annotations

from pathlib import Path


FORBIDDEN_DOC_NAMES = {
    "ADO_REPOSITORY_DETAILS.md",
    "INGESTION_GOLDEN_RUN_DEFECTS_20261014.md",
    "INGESTION_LIVE_TEST_RESULTS_20261013.md",
    "KNOWLEDGE_FABRIC_2_5_BUILD_HISTORY.md",
    "KNOWLEDGE_FABRIC_2_5_DEFECTS_AND_PENDING.md",
    "KNOWLEDGE_FABRIC_2_5_REPO_INVENTORY.md",
    "OVERNIGHT_INGESTION_VALIDATION_20261014.md",
    "INGESTION_FUNCTIONAL_TEST_REGISTER.md",
    "RESEED_V6.md",
    "SIM_REPORT_V6.md",
    "POLICY_V6_NOTES.md",
    "KEY_RENAME_NOTES.md",
}


def test_no_forbidden_docs_in_kf_docs(kf_root: Path):
    docs = kf_root / "docs"
    assert docs.is_dir()
    present = {p.name for p in docs.rglob("*") if p.is_file()}
    bad = sorted(present & FORBIDDEN_DOC_NAMES)
    assert bad == [], f"unwanted production docs still present: {bad}"


def test_no_v5_bak_anywhere(kf_root: Path):
    baks = list(kf_root.rglob("*.v5.bak"))
    assert baks == [], f"bak files remain: {baks}"
