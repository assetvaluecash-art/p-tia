import json
import threading
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer

from chat_retriever.server import make_handler
from chat_retriever.settings import Settings

from conftest import FakeClient


def test_health_and_chat_roundtrip():
    handler = make_handler(
        "http://fake", Settings(),
        client_factory=lambda token: FakeClient(),
        allowed_hosts=("127.0.0.1", "localhost"),
    )
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        c = HTTPConnection("127.0.0.1", port, timeout=5)
        c.request("GET", "/health")
        r = c.getresponse()
        body = json.loads(r.read())
        assert r.status == 200 and body["status"] == "ok"

        c.request("GET", "/")
        r = c.getresponse()
        html = r.read().decode()
        assert r.status == 200 and "TIA chat" in html

        payload = json.dumps({"question": "who uses the job client?"}).encode()
        c.request("POST", "/chat", body=payload, headers={"Content-Type": "application/json", "Content-Length": str(len(payload))})
        r = c.getresponse()
        out = json.loads(r.read())
        assert r.status == 200
        assert out["intent"]["value"] == "consumers"
        assert out["answers"]
    finally:
        httpd.shutdown()
        httpd.server_close()
