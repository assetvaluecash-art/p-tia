"""Shared paths and fixtures for KF-V6 production verification."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path("/Users/aurthurj/Downloads/Project 0")
BUNDLE_ROOT = PROJECT_ROOT / "ingestion_bundle"
KF_ROOT = PROJECT_ROOT / "KF-V6" / "ingestion" / "KFabric-Ingestion-V6"

if str(KF_ROOT) not in sys.path:
    sys.path.insert(0, str(KF_ROOT))


@pytest.fixture(scope="session")
def project_root() -> Path:
    return PROJECT_ROOT


@pytest.fixture(scope="session")
def bundle_root() -> Path:
    assert BUNDLE_ROOT.is_dir(), f"missing bundle: {BUNDLE_ROOT}"
    return BUNDLE_ROOT


@pytest.fixture(scope="session")
def kf_root() -> Path:
    assert KF_ROOT.is_dir(), f"missing KF-V6: {KF_ROOT}"
    return KF_ROOT


@pytest.fixture(scope="session")
def banking_loader():
    from kbfabric_ingest.fabric_foundry.runtime.industry_config import IndustryConfigLoader

    return IndustryConfigLoader()
