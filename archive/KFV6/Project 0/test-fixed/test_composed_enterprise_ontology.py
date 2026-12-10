"""Legacy get_ontology() must expose the v6 banking spine and ANCHORED_TO model."""
from __future__ import annotations

import yaml


def _spine_counts(doc: dict) -> tuple[int, int, int]:
    n_pl = n_fn = n_sf = 0
    for domain in doc.get("domains") or []:
        for pl in domain.get("spine") or []:
            n_pl += 1
            for fn in pl.get("functions") or []:
                n_fn += 1
                n_sf += len(fn.get("subfunctions") or [])
    return n_pl, n_fn, n_sf


def test_enterprise_file_matches_industry_spine_and_model(kf_root, banking_loader):
    enterprise = yaml.safe_load(
        (kf_root / "config/enterprise_banking_ontology.yaml").read_text(encoding="utf-8")
    )
    banking = banking_loader.load("banking")
    assert enterprise["version"] == "6.0.0"
    assert enterprise["domains"] == banking.ontology["domains"]
    assert _spine_counts(enterprise) == (26, 108, 1031)
    model_rel_names = {r["name"] for r in banking.model["relationship_types"]}
    ent_rel_names = {r["name"] for r in enterprise["relationship_types"]}
    assert ent_rel_names == model_rel_names
    assert "ANCHORED_TO" in ent_rel_names
    assert "Corporate Accounts and Cash Management" in {
        pl["ProductLine"]
        for d in enterprise["domains"]
        for pl in d.get("spine") or []
    }
    # old v5 names must not remain as the only spine
    assert "Lending" not in {
        pl["ProductLine"]
        for d in enterprise["domains"]
        for pl in d.get("spine") or []
    }


def test_get_ontology_loader_returns_v6(kf_root):
    from kbfabric_ingest.ingest import config as cfg

    cfg.clear_caches()
    ontology = cfg.get_ontology()
    assert ontology["version"] == "6.0.0"
    assert _spine_counts(ontology) == (26, 108, 1031)
    assert any(
        r["name"] == "ANCHORED_TO" for r in ontology["relationship_types"]
    )
