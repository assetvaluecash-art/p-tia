from fastapi.testclient import TestClient
from app import app

client = TestClient(app)


def test_status_endpoint():
    r = client.get("/payments/123/status")
    assert r.status_code == 200
