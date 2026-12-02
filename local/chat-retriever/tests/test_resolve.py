from chat_retriever.resolve import resolve
from chat_retriever.settings import Settings


def test_exact_name(index, settings):
    res = resolve("who uses get_job_client", index, settings)
    assert res.status == "ok"
    assert res.resolved[0].entry.id.endswith("get_job_client")
    assert res.resolved[0].match in ("exact_name", "identifier_words")
    assert res.resolved[0].score >= 0.85


def test_identifier_words_job_client(index, settings):
    res = resolve("who uses the job client", index, settings)
    assert res.resolved
    assert "get_job_client" in res.resolved[0].entry.id
    assert res.resolved[0].match == "identifier_words"


def test_endpoint_method_path(index, settings):
    res = resolve("who uses GET /jobs", index, settings)
    assert res.resolved[0].entry.type == "endpoint"
    assert res.resolved[0].score == 1.0


def test_ambiguous_clear_domain(index, settings):
    res = resolve("who calls clear_domain", index, settings)
    assert res.status in ("ambiguous", "needs_choice", "ok")
    ids = {c.entry.id for c in res.resolved + res.alternatives}
    assert any("WeaviateWriter.clear_domain" in i for i in ids)
    assert any("KGWriter.clear_domain" in i for i in ids)


def test_typo_cleint(index, settings):
    res = resolve("who uses the job cleint", index, settings)
    assert res.resolved
    assert "get_job_client" in res.resolved[0].entry.id


def test_path_words(index, settings):
    res = resolve("something in the scheduler api", index, Settings(min_score=0.45, min_f1=0.25))
    assert res.resolved or res.alternatives


def test_not_found(index, settings):
    res = resolve("who uses the quantum flux capacitor", index, settings)
    assert res.status == "not_found"
