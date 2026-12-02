from chat_retriever.llm import QuestionReader, _json_object, from_env


def test_json_object_strips_fences():
    assert _json_object('```json\n{"intent":"tests","mentions":[],"aliases":[]}\n```')["intent"] == "tests"


def test_read_accepts_aliases():
    class Fake:
        def chat(self, *a, **k):
            return '{"intent":"dependencies","mentions":["terminating","job"],"aliases":["cancel_job","stop_job"]}'

    out = QuestionReader(Fake()).read("what does terminating a job call?")
    assert out["intent"] == "dependencies"
    assert "cancel_job" in out["aliases"]


def test_read_passes_snapshot_in_user_message(index):
    seen = {}

    class Fake:
        def chat(self, messages, **k):
            seen["user"] = messages[1]["content"]
            return '{"intent":"consumers","mentions":["job"],"aliases":["get_job_client"]}'

    QuestionReader(Fake()).read("who uses the job client?", index=index)
    assert "Code snapshot" in seen["user"]
    assert "get_job_client" in seen["user"] or "GET /jobs" in seen["user"]


def test_read_rejects_bad_intent():
    class Fake:
        def chat(self, *a, **k):
            return '{"intent":"nope","mentions":[],"aliases":[]}'

    assert QuestionReader(Fake()).read("x") is None


def test_semantic_matches_alias(index):
    class Fake:
        def chat(self, *a, **k):
            return '{"aliases":["clear_domain","cancel"]}'

    hits = QuestionReader(Fake()).semantic(index, "terminating clear domain")
    assert hits
    assert any("clear_domain" in h[0] for h in hits)


def test_from_env_none_without_config(monkeypatch):
    monkeypatch.delenv("CHAT_RETRIEVER_LLM_URL", raising=False)
    monkeypatch.delenv("CHAT_RETRIEVER_LLM_MODEL", raising=False)
    assert from_env() is None
