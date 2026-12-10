"""PII masking needs a spaCy English model (KF-V6.2-fixed, plan item A2).

KF-V6.2 quietly fell back to an empty language model when none was installed. Presidio
then finds no names, addresses or written dates, so they were stored unmasked. Now the
service refuses to start unless PII_ALLOW_PATTERN_ONLY=true, and the mode is reported.
"""
from pathlib import Path

import pytest
import spacy

from kbfabric_ingest._common.env_config import build_app_config
from kbfabric_ingest.ingest import pii as pii_module
from kbfabric_ingest.ingest.pii import NER_MODEL_CANDIDATES, PIIService

SENTENCE = (
    "Customer John Smith, born 12 March 1984, lives at 221B Baker Street, London. "
    "Contact: john.smith@example.com, +44 20 7946 0958. Card 4111 1111 1111 1111."
)
ENTITIES = ["PERSON", "PHONE_NUMBER", "EMAIL_ADDRESS", "CREDIT_CARD", "LOCATION", "DATE_TIME"]


@pytest.fixture
def no_english_model(monkeypatch, tmp_path):
    """Pretend no English model is installed; keep the empty pipeline out of the real temp folder."""
    real_is_package = spacy.util.is_package
    monkeypatch.setattr(
        spacy.util, "is_package",
        lambda name: False if name in NER_MODEL_CANDIDATES else real_is_package(name),
    )
    monkeypatch.setattr(pii_module.tempfile, "gettempdir", lambda: str(tmp_path))


def test_refuses_to_start_without_an_english_model(no_english_model):
    with pytest.raises(RuntimeError, match="no spaCy English model") as excinfo:
        PIIService({"entities": ENTITIES})
    assert "PII_ALLOW_PATTERN_ONLY" in str(excinfo.value)


def test_pattern_only_runs_only_when_allowed_and_says_what_is_missed(no_english_model, tmp_path):
    service = PIIService({"entities": ENTITIES, "allow_pattern_only": True})

    assert service.mode == "pattern_only"
    assert service.mode_label == "pattern_only"
    assert set(service.entities_not_covered) == {"PERSON", "LOCATION", "DATE_TIME"}
    found = {
        r.entity_type
        for r in service.analyzer.analyze(text=SENTENCE, language="en", entities=ENTITIES)
    }
    assert {"EMAIL_ADDRESS", "PHONE_NUMBER", "CREDIT_CARD"} <= found
    assert "PERSON" not in found and "LOCATION" not in found
    # The empty pipeline is built in the temp folder, never inside the package.
    assert any(p.name.startswith("kbfabric_spacy_blank_en_") for p in tmp_path.iterdir())
    package_root = Path(pii_module.__file__).resolve().parents[2]
    assert not (package_root / ".spacy_blank_en").exists()


def test_names_and_addresses_are_masked_with_the_model():
    if not any(spacy.util.is_package(m) for m in NER_MODEL_CANDIDATES):
        pytest.skip("no spaCy English model installed in this environment")
    service = PIIService({"entities": ENTITIES})

    assert service.mode == "ner"
    assert service.mode_label.startswith("ner:en_core_web_")
    assert service.entities_not_covered == []
    redacted, _faker, spans = service.mask_text(SENTENCE)
    assert "John Smith" not in redacted
    assert "john.smith@example.com" not in redacted
    assert {"PERSON", "EMAIL_ADDRESS"} <= {s.get("entity_type") for s in spans}


def test_pattern_only_switch_is_optional_and_defaults_to_false(monkeypatch):
    """Existing env files have no PII_ALLOW_PATTERN_ONLY; they must keep loading."""
    monkeypatch.delenv("PII_ALLOW_PATTERN_ONLY", raising=False)
    assert build_app_config()["pii"]["allow_pattern_only"] is False

    monkeypatch.setenv("PII_ALLOW_PATTERN_ONLY", "true")
    assert build_app_config()["pii"]["allow_pattern_only"] is True

    monkeypatch.setenv("PII_ALLOW_PATTERN_ONLY", "maybe")
    with pytest.raises(ValueError, match="PII_ALLOW_PATTERN_ONLY"):
        build_app_config()


def test_audit_report_warns_when_pattern_only(tmp_path):
    """The run's audit report shows the mode, with a warning for pattern-only runs."""
    from kbfabric_ingest.ingest.models import BlockCategory, CanonicalBlock, EnrichedBlock
    from kbfabric_ingest.reports.ie_audit import (
        collect_metrics_from_enriched_blocks,
        generate_ie_audit_report,
    )

    block = CanonicalBlock(
        block_id="b-1", source_file="brd.docx", file_type="docx", domain="cards",
        block_index=0, block_type="paragraph", text="Card activation rule", metadata={},
    )
    enriched = EnrichedBlock(
        block=block, block_category=list(BlockCategory)[0], candidate_entities=[],
        candidate_relationships=[], embedding=[0.1], pii_spans=[],
        original_text_redacted=block.text, masked_text=block.text,
    )
    metrics = [collect_metrics_from_enriched_blocks([enriched], "brd.docx", "cards")]

    html = generate_ie_audit_report(
        metrics, tmp_path, timestamp="20261210", return_html=True,
        run_summary={"pii_mode": "pattern_only", "pii_entities_not_covered": ["PERSON", "LOCATION"]},
    )
    assert "Pattern-only PII masking" in html and "PERSON, LOCATION" in html

    html = generate_ie_audit_report(
        metrics, tmp_path, timestamp="20261210", return_html=True,
        run_summary={"pii_mode": "ner:en_core_web_lg", "pii_entities_not_covered": []},
    )
    assert "PII masking: ner:en_core_web_lg" in html and "Pattern-only" not in html
