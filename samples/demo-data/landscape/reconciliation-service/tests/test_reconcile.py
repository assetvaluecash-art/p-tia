from client import fetch_status


def test_fetch_status():
    assert fetch_status("1") is not None
