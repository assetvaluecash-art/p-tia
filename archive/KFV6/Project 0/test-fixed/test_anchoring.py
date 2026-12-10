"""ANCHORED_TO derive rules and writer/IE wiring checks."""
from __future__ import annotations

from pathlib import Path

from kbfabric_ingest.ingest.v6_anchoring import _SF, derive

PL = "Corporate Accounts and Cash Management"


def _sf() -> str:
    return next(iter(_SF[PL]))


def _function_name(banking_loader) -> str:
    cfg = banking_loader.load("banking")
    for domain in cfg.ontology["domains"]:
        for pl in domain.get("spine") or []:
            if pl["ProductLine"] == PL:
                return pl["functions"][0]["Function"]
    raise AssertionError(f"product line not found: {PL}")


def test_derive_subfunction_095_emits_one_edge():
    sf = _sf()
    edges = derive(
        [{"type": "Requirement", "value": "FR-01 Daily limit", "confidence": 0.95, "spine_node": sf}],
        PL,
    )
    assert len(edges) == 1
    edge = edges[0]
    assert edge["rel_type"] == "ANCHORED_TO"
    assert edge["to_type"] == "SubFunction"
    assert edge["to_value"] == sf
    assert edge["from_type"] == "Requirement"


def test_derive_function_anchor_emits_function_edge(banking_loader):
    # Two-level anchoring (Sriram, 2026-12-07): SubFunction first, else Function.
    fn = _function_name(banking_loader)
    edges = derive(
        [{"type": "Process", "value": "BP-01 Open account", "confidence": 0.95, "spine_node": fn}],
        PL,
    )
    assert len(edges) == 1
    assert edges[0]["to_type"] == "Function" and edges[0]["to_value"] == fn


def test_derive_empty_spine_emits_zero():
    assert (
        derive(
            [{"type": "Rule", "value": "BR-01 Limit rule", "confidence": 0.95, "spine_node": ""}],
            PL,
        )
        == []
    )


def test_derive_075_band_emits_zero():
    sf = _sf()
    assert (
        derive(
            [{"type": "Control", "value": "CTL-01 Check", "confidence": 0.75, "spine_node": sf}],
            PL,
        )
        == []
    )


def test_derive_non_anchorable_type_emits_zero():
    sf = _sf()
    assert (
        derive(
            [{"type": "Actor", "value": "Teller", "confidence": 0.95, "spine_node": sf}],
            PL,
        )
        == []
    )


def test_ie_client_strips_llm_anchored_and_does_not_derive(kf_root: Path):
    # Fixed (#7): extraction no longer appends derived ANCHORED_TO edges (they
    # were withheld at admission); the KG writer is the single writer.
    src = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    assert "derive_anchored_to" not in src
    assert '!= "ANCHORED_TO"' in src
    assert "domain_root" not in src


def test_kg_writer_uses_anchored_to_not_content_part_of_fallback(kf_root: Path):
    # Fixed (#6) + two-level rule: exact SubFunction, else exact Function; no
    # word-overlap fallback; one anchor per node (Function upgraded to SubFunction).
    src = (kf_root / "kbfabric_ingest/ingest/kg_writer.py").read_text(encoding="utf-8")
    assert "MERGE (e)-[r:ANCHORED_TO]->(s)" in src and "SET r.level = $level" in src
    assert "confidence_bands import WRITE_THRESHOLD" in src
    assert 'target.get("label") not in ("SubFunction", "Function")' in src
    assert "upgraded_to_subfunction" in src
    assert "_best_overlap" not in src
    assert "anchor_conflicts" in src
    # dead DomainRoot content fallback must stay gone
    assert "_link_to_root" not in src
