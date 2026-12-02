from chat_retriever.intent import aspect, classify, answer_type


def test_who_uses_is_consumers():
    out = classify("who uses the job client?")
    assert out["value"] == "consumers"
    assert out["how"] == "rule"
    assert "who" in out["matched"] and "uses" in out["matched"]


def test_what_breaks_is_consumers_with_impact():
    out = classify("what breaks if I change the progress file reader?")
    assert out["value"] == "consumers"
    assert out.get("focus") == "impact"


def test_depends_on_is_dependencies():
    out = classify("what does get_job_client depend on?")
    assert out["value"] == "dependencies"


def test_which_tests():
    out = classify("which tests cover the job client?")
    assert out["value"] == "tests"


def test_what_does_test_cover():
    out = classify("what does test_create_job cover?")
    assert out["value"] == "covers"


def test_flow_and_coverage_and_hotspots():
    assert classify("walk me through GET /jobs")["value"] == "flow"
    assert classify("show test coverage for GET /jobs")["value"] == "coverage"
    assert classify("what are the hotspots?")["value"] == "hotspots"


def test_unnamed_change_phrase():
    out = classify("what changed last week?")
    assert out["value"] == "change"
    assert out["how"] == "rule"


def test_default_when_no_phrase():
    out = classify("get_job_client")
    assert out["value"] == "consumers"
    assert out["how"] == "default"


def test_given_overrides():
    out = classify("who uses X", given="tests")
    assert out == {"value": "tests", "how": "given", "matched": None}


def test_answer_type_endpoints():
    t, said = answer_type("which endpoints call check domain lock")
    assert t == "endpoint"
    assert "endpoints" in said.lower()


def test_aspect_for_change_question():
    assert aspect("which tests for PR 12") == "tests"
