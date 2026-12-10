"""Production confidence and admission gates."""
from __future__ import annotations

import re
from pathlib import Path

from kbfabric_ingest.ingest.ontology_admission import (
    DEFAULT_ENTITY_CONFIDENCE_THRESHOLD,
    DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD,
)


def test_admission_defaults_are_090():
    assert DEFAULT_ENTITY_CONFIDENCE_THRESHOLD == 0.90
    assert DEFAULT_RELATIONSHIP_CONFIDENCE_THRESHOLD == 0.90


def test_admission_rejects_at_or_below_threshold(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/ingest/ontology_admission.py").read_text(
        encoding="utf-8"
    )
    assert src.count("confidence <= self.entity_confidence_threshold") == 2
    assert src.count("confidence <= self.relationship_confidence_threshold") == 2
    assert "confidence < self.entity_confidence_threshold" not in src
    assert "confidence < self.relationship_confidence_threshold" not in src


def test_ie_client_uses_exclusive_gt_threshold(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    assert "CONFIDENCE_THRESHOLD = 0.90" in src
    assert re.search(
        r'float\(e\.get\("confidence"\)[^)]*\)\s*>\s*CONFIDENCE_THRESHOLD', src
    )
    assert re.search(
        r'float\(r\.get\("confidence"\)[^)]*\)\s*>\s*CONFIDENCE_THRESHOLD', src
    )


def test_kg_writer_skips_at_or_below_090(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/ingest/kg_writer.py").read_text(encoding="utf-8")
    assert "entity_confidence <= 0.90" in src


def test_compose_lane2_includes_anchored_to(banking_loader):
    from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology

    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    rels = composed.get("relationship_types") or []
    if isinstance(rels, dict):
        names = set(rels)
    else:
        names = {r["name"] for r in rels if isinstance(r, dict) and "name" in r}
    assert "ANCHORED_TO" in names
