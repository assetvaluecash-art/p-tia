"""Live ops gates (Customer Ontology reseed / smoke). Skip when stores are unavailable."""
from __future__ import annotations

import os

import pytest

REQUIRED_ENV = (
    "KF_V6_NEO4J_URI",
    "KF_V6_POSTGRES_DSN",
)


def _live_configured() -> bool:
    return all(os.environ.get(k) for k in REQUIRED_ENV)


@pytest.mark.skipif(
    not _live_configured(),
    reason="Set KF_V6_NEO4J_URI and KF_V6_POSTGRES_DSN to run live reseed/smoke checks",
)
def test_live_customer_ontology_has_v6_product_line():
    """Live gate: customer ontology snapshot must expose a v6 product line name."""
    pytest.fail(
        "Live connector not implemented in this environment; "
        "configure stores and extend this test to query the customer ontology registry."
    )


@pytest.mark.skipif(
    not _live_configured(),
    reason="Set KF_V6_NEO4J_URI and KF_V6_POSTGRES_DSN to run live reseed/smoke checks",
)
def test_live_banking_smoke_writes_anchored_to():
    """Live gate: one banking job must write ANCHORED_TO and only 0.95 confirmed facts."""
    pytest.fail(
        "Live smoke not implemented in this environment; "
        "configure stores and extend this test to run one banking ingestion job."
    )


def test_live_env_documented():
    """Static reminder that production cutover still needs store reseed."""
    assert REQUIRED_ENV == ("KF_V6_NEO4J_URI", "KF_V6_POSTGRES_DSN")
