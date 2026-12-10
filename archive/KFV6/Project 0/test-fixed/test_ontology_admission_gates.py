"""OntologyAdmissionEngine must enforce confidence > 0.90 for automatic admit."""
from __future__ import annotations

from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology
from kbfabric_ingest.ingest.ontology_admission import AdmissionDecision, OntologyAdmissionEngine


def _engine(banking_loader) -> OntologyAdmissionEngine:
    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    return OntologyAdmissionEngine(composed)


def test_admit_entity_095_can_accept(banking_loader):
    engine = _engine(banking_loader)
    result = engine.admit_entity(
        {
            "type": "Requirement",
            "value": "FR-01 Daily outbound transfer limits enforced",
            "confidence": 0.95,
            "evidence": "The cash platform shall enforce daily outbound transfer limits.",
        },
        source_text="The cash platform shall enforce daily outbound transfer limits.",
    )
    assert result.decision == AdmissionDecision.ACCEPT
    assert "low_confidence" not in result.reason_codes


def test_admit_entity_090_is_review(banking_loader):
    engine = _engine(banking_loader)
    result = engine.admit_entity(
        {
            "type": "Requirement",
            "value": "FR-01 Daily outbound transfer limits enforced",
            "confidence": 0.90,
            "evidence": "The cash platform shall enforce daily outbound transfer limits.",
        },
        source_text="The cash platform shall enforce daily outbound transfer limits.",
    )
    assert result.decision == AdmissionDecision.REVIEW
    assert "low_confidence" in result.reason_codes


def test_admit_entity_075_is_review(banking_loader):
    engine = _engine(banking_loader)
    result = engine.admit_entity(
        {
            "type": "Requirement",
            "value": "FR-02 Probable transfer limit wording",
            "confidence": 0.75,
            "evidence": "Maybe a limit applies.",
        },
        source_text="Maybe a limit applies.",
    )
    assert result.decision == AdmissionDecision.REVIEW
    assert "low_confidence" in result.reason_codes


def test_admit_relationship_anchored_to_known(banking_loader):
    engine = _engine(banking_loader)
    assert "ANCHORED_TO" in engine.relationship_types
