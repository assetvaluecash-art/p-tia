from chat_retriever.engine import ChatRetriever
from chat_retriever.index import IndexCache
from chat_retriever.llm import QuestionReader, _json_object
from chat_retriever.settings import Settings

from conftest import FakeClient


def test_ask_job_client_consumers():
    r = ChatRetriever(FakeClient(), Settings(), cache=IndexCache())
    out = r.ask("who uses the job client?")
    assert out["intent"]["value"] == "consumers"
    assert out["status"] in ("ok", "ambiguous")
    assert out["resolved"]
    assert "get_job_client" in out["resolved"][0]["node"]
    assert out["answers"]
    assert out["answers"][0]["name"] == "POST /jobs"
    assert out["limits"]
    assert out["graph_version"] == "g-test"


def test_follow_up_uses_context():
    r = ChatRetriever(FakeClient(), Settings(), cache=IndexCache())
    first = r.ask("who uses the job client?")
    assert first["context"]
    # force a tests query that has no rows for this fake → empty or notes, but must resolve same component
    second = r.ask("and its tests?", context=first["context"])
    assert second["intent"]["value"] == "tests"
    assert second["resolved"]
    assert second["resolved"][0]["node"] == first["resolved"][0]["node"]


def test_change_without_analysis():
    r = ChatRetriever(FakeClient(), Settings(), cache=IndexCache())
    out = r.ask("what does PR 42 impact?")
    assert out["status"] == "not_found"
    assert out["intent"]["value"] == "change"


def test_chosen_component():
    r = ChatRetriever(FakeClient(), Settings(), cache=IndexCache())
    node = "demo:scheduler/api.py::get_job_client"
    out = r.ask("who uses it", component=node)
    assert out["resolved"][0]["match"] == "chosen"
    assert out["resolved"][0]["node"] == node


def test_llm_json_helper():
    assert _json_object('{"intent": "tests", "mentions": ["job"]}')["intent"] == "tests"
    assert _json_object("```json\n{\"intent\": \"flow\", \"mentions\": []}\n```")["intent"] == "flow"


def test_llm_reader_ignores_bad_schema():
    class Boom:
        def chat(self, *a, **k):
            return '{"intent": "not_a_real_intent", "mentions": []}'

    assert QuestionReader(Boom()).read("who uses X") is None
