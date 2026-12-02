from chat_retriever.rank import intent_fit, score_rows, top
from chat_retriever.settings import Settings


def test_evidence_and_closeness_order():
    s = Settings()
    rows = [
        {"name": "far", "type": "function", "node": "a", "service": "s", "depth": 3,
         "evidence_status": "inferred"},
        {"name": "near", "type": "endpoint", "node": "b", "service": "s", "depth": 1,
         "evidence_status": "source_confirmed"},
    ]
    comp = {"name": "get_job_client", "service": "s", "node": "x"}
    ranked = top(score_rows("consumers", 0.85, rows, comp, s, focus="impact"), 5)
    assert ranked[0]["name"] == "near"
    assert ranked[0]["parts"]["evidence"] == 1.0
    assert ranked[0]["parts"]["closeness"] == 1.0
    assert "why" in ranked[0]


def test_impact_prefers_entry_points():
    s = Settings()
    row_ep = {"type": "endpoint", "service": "s"}
    row_fn = {"type": "function", "service": "s"}
    comp = {"service": "s"}
    assert intent_fit("consumers", row_ep, comp, s, focus="impact") == 1.0
    assert intent_fit("consumers", row_fn, comp, s, focus="impact") == s.impact_off_fit


def test_stable_tie_other_service_first():
    s = Settings()
    rows = [
        {"name": "same", "type": "function", "node": "z-same", "service": "s", "depth": 1,
         "evidence_status": "source_confirmed"},
        {"name": "other", "type": "function", "node": "a-other", "service": "other", "depth": 1,
         "evidence_status": "source_confirmed"},
    ]
    comp = {"name": "x", "service": "s", "node": "x"}
    ranked = top(score_rows("consumers", 1.0, rows, comp, s), 5)
    assert ranked[0]["name"] == "other"
