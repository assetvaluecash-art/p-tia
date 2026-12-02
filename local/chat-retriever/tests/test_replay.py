"""Offline golden spot-check from the recorded POC fixture (made by `python -m chat_retriever eval --record`)."""
from pathlib import Path

import pytest

from chat_retriever.engine import ChatRetriever
from chat_retriever.settings import Settings
from chat_retriever.tia_client import ReplayClient

FIXTURE = Path(__file__).parent / "fixtures" / "kfabric.json.gz"


@pytest.mark.skipif(not FIXTURE.is_file(), reason="record the fixture first (see README)")
def test_replay_job_client():
    out = ChatRetriever(ReplayClient(FIXTURE), Settings()).ask(
        "who uses the job client?", repository="KFabric-Ingestion-V2")
    assert out["status"] in ("ok", "ambiguous")
    assert out["intent"]["value"] == "consumers"
    assert any("get_job_client" in c["node"] for c in out["resolved"])
    assert out["answers"]
    assert out["graph_version"] == "g-88c1f8675c706625"
