"""Industry configs must load and keep relationship-name parity with the canonical model."""
from __future__ import annotations

import pytest

INDUSTRIES = (
    "banking",
    "insurance",
    "health_insurance_care_services",
)


@pytest.mark.parametrize("industry", INDUSTRIES)
def test_industry_loads(banking_loader, industry):
    cfg = banking_loader.load(industry)
    assert cfg.model
    assert cfg.extraction_policy
    if industry == "banking":
        assert cfg.ontology


@pytest.mark.parametrize("industry", INDUSTRIES)
def test_policy_relationship_names_match_model(banking_loader, industry):
    cfg = banking_loader.load(industry)
    model_names = {r["name"] for r in cfg.model["relationship_types"]}
    policy_names = {r["name"] for r in cfg.extraction_policy["relationship_types"]}
    assert model_names == policy_names
    assert "ANCHORED_TO" in model_names


def test_banking_versions_and_spine(banking_loader):
    cfg = banking_loader.load("banking")
    assert cfg.extraction_policy["version"] == "6.0.0"
    assert cfg.ontology["version"] == "6.0.0"
    n_pl = n_fn = n_sf = 0
    for domain in cfg.ontology["domains"]:
        for pl in domain.get("spine") or []:
            n_pl += 1
            for fn in pl.get("functions") or []:
                n_fn += 1
                n_sf += len(fn.get("subfunctions") or [])
    assert (n_pl, n_fn, n_sf) == (26, 108, 1031)
