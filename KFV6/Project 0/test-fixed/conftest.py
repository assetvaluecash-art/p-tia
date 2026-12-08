"""Shared paths and fixtures for KF-V6-fixed verification.

Copy of ../test/conftest.py pointed at KF-V6-fixed. The project root is this
file's parent folder, so the suite runs from any checkout location.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BUNDLE_ROOT = PROJECT_ROOT / "ingestion_bundle"
KF_ROOT = PROJECT_ROOT / "KF-V6-fixed" / "ingestion" / "KFabric-Ingestion-V6"
RETRIEVER_ROOT = PROJECT_ROOT / "KF-V6-fixed" / "retriever"

if str(KF_ROOT) not in sys.path:
    sys.path.insert(0, str(KF_ROOT))

# Offline by default: prompt builders use the static capability layout unless a
# test enables the CapabilitySpine RAG explicitly (or a live run sets it).
import os as _os  # noqa: E402

_os.environ.setdefault("KBFABRIC_CAPABILITY_RAG", "off")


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
def retriever_root() -> Path:
    assert RETRIEVER_ROOT.is_dir(), f"missing retriever: {RETRIEVER_ROOT}"
    return RETRIEVER_ROOT


@pytest.fixture(scope="session")
def banking_loader():
    from kbfabric_ingest.fabric_foundry.runtime.industry_config import IndustryConfigLoader

    return IndustryConfigLoader()
