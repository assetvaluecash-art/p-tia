from chat_retriever.knowledge import labels_in_snapshot, snapshot


def test_snapshot_includes_endpoints_and_overlaps(index):
    text = snapshot(index, "who uses the job client")
    assert "Code snapshot" in text
    labels = labels_in_snapshot(text)
    assert "GET /jobs" in labels or "POST /jobs" in labels
    assert any("job" in x.lower() for x in labels)


def test_snapshot_empty_without_index():
    assert snapshot(None, "x") == ""


def test_terminating_pulls_cancel_ish_names(index):
    text = snapshot(index, "what does terminating a job call?")
    labels = labels_in_snapshot(text)
    # demo fixture has clear_domain / job names; at least endpoints + overlapping functions
    assert labels
    assert any("job" in x.lower() or "clear" in x.lower() for x in labels)
