from chat_retriever import evaluate
from chat_retriever.engine import ChatRetriever
from chat_retriever.index import IndexCache
from chat_retriever.settings import Settings

from conftest import FakeClient


def test_judge_and_mini_golden():
    golden = {
        "repository_filter": None,
        "questions": [
            {
                "id": "m1",
                "question": "who uses the job client?",
                "intent": "consumers",
                "components": ["demo:scheduler/api.py::get_job_client"],
                "expect_top": ["POST /jobs"],
            },
        ],
    }
    report = evaluate.run(ChatRetriever(FakeClient(), Settings(), cache=IndexCache()), golden)
    assert report["totals"]["intent"]["ok"] == 1
    assert report["totals"]["res@1"]["ok"] == 1
    assert report["totals"]["hit"]["ok"] == 1
    text = evaluate.render(report)
    assert "intent" in text
