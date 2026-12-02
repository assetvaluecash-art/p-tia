from chat_retriever.anchors import anchors, change_anchors, spans


def test_pull_request():
    assert change_anchors("what does PR 42 impact") == [{"type": "pull_request", "value": "42"}]
    assert "PR 42" in spans("what does PR 42 impact") or "42" in "".join(spans("what does PR 42 impact"))


def test_issue_key():
    assert {"type": "issue_key", "value": "KF-123"} in anchors("impact of KF-123")
    assert change_anchors("KF-123")[0]["type"] == "issue_key"


def test_commit_needs_hex_mix():
    out = change_anchors("commit abcdef1 has digits? wait a1b2c3d")
    assert any(a["type"] == "commit" for a in out)


def test_not_utf_as_issue():
    assert not any(a["type"] == "issue_key" for a in anchors("UTF-8 encoding"))


def test_agrees_with_tia_when_importable():
    try:
        from tia.kfrouter import anchors as tia_anchors
    except ImportError:
        return
    q = "PR #99 and KF-7 and commit deadbeef01"
    ours = [a for a in anchors(q) if a["type"] in ("issue_key", "pull_request", "commit", "test_case", "endpoint")]
    theirs = [a for a in tia_anchors(q) if a["type"] in ("issue_key", "pull_request", "commit", "test_case", "endpoint")]
    assert ours == theirs
