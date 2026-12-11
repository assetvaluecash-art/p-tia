"""The Ollama pre-flight check (KF-V6.2-fixed, plan item A3).

KF-V6.2 stopped sending a test prompt (good: a large model can fail the probe while the
service is fine) and checks /api/tags instead, but it compared the configured name as
raw text, so "llama3.1" was refused although Ollama lists and serves it as "llama3.1:latest".
"""
from unittest.mock import Mock

import pytest
import requests

from kbfabric_ingest.ingest import ingestion_service
from kbfabric_ingest.ingest.ingestion_service import (
    check_ollama_health,
    normalise_ollama_model_name,
)

TAGS = {"models": [
    {"name": "llama3.1:latest", "model": "llama3.1:latest"},
    {"name": "qwen3:235b", "model": "qwen3:235b"},
]}


def _config(model: str) -> dict:
    return {"ollama": {"base_url": "http://ollama:11434", "text_model": model, "healthcheck_timeout_sec": 2}}


@pytest.fixture
def tags_response(monkeypatch):
    """Serve /api/tags; fail the test if anything else (e.g. /api/generate) is called."""
    calls = []

    def fake_get(url, timeout):
        calls.append(url)
        assert url.endswith("/api/tags")
        return Mock(status_code=200, json=lambda: TAGS)

    def no_post(*args, **kwargs):
        raise AssertionError("the health check must not send a generation request")

    monkeypatch.setattr(ingestion_service.requests, "get", fake_get)
    monkeypatch.setattr(ingestion_service.requests, "post", no_post)
    return calls


@pytest.mark.parametrize("model", ["llama3.1", "llama3.1:latest", "qwen3:235b"])
def test_models_ollama_would_serve_pass(tags_response, model):
    assert check_ollama_health(_config(model)) is True
    assert tags_response == ["http://ollama:11434/api/tags"]


@pytest.mark.parametrize("model", ["qwen3", "mistral", "llama3.1:8b"])
def test_models_not_listed_fail(tags_response, model):
    assert check_ollama_health(_config(model)) is False


def test_http_error_fails(monkeypatch):
    monkeypatch.setattr(ingestion_service.requests, "get", lambda url, timeout: Mock(status_code=500))
    assert check_ollama_health(_config("llama3.1")) is False


def test_timeout_fails(monkeypatch):
    def timeout(url, timeout):
        raise requests.exceptions.Timeout("slow")

    monkeypatch.setattr(ingestion_service.requests, "get", timeout)
    assert check_ollama_health(_config("llama3.1")) is False


@pytest.mark.parametrize("raw, normalised", [
    ("llama3.1", "llama3.1:latest"),
    ("llama3.1:latest", "llama3.1:latest"),
    ("qwen3:235b", "qwen3:235b"),
    ("registry.local:5000/team/llama3", "registry.local:5000/team/llama3:latest"),
    ("hf.co/org/model:Q4_K_M", "hf.co/org/model:Q4_K_M"),
    ("", ""),
])
def test_name_normalisation(raw, normalised):
    assert normalise_ollama_model_name(raw) == normalised


# ---- vision model (plan A3): the same name rule, checked before parsing -------------------------------------------------------

def test_vision_check_accepts_a_tagless_name(monkeypatch):
    from kbfabric_ingest.llm import vision_health_check

    tags = {"models": [{"name": "llava:latest", "model": "llava:latest"}]}
    monkeypatch.setattr(vision_health_check.requests, "get",
                        lambda url, timeout: Mock(status_code=200, json=lambda: tags, raise_for_status=lambda: None))
    monkeypatch.setattr(vision_health_check.requests, "post", lambda url, json, timeout: Mock(status_code=200))

    result = vision_health_check.check_ollama_vision_model("http://ollama:11434", "llava")

    assert result["available"] is True and result["loaded"] is True


def test_vision_preflight_reports_a_missing_model(tags_response):
    from kbfabric_ingest.ingest.ingestion_service import check_ollama_vision_preflight

    config = _config("llama3.1")
    config["ollama"]["vision_model"] = "llava"
    result = check_ollama_vision_preflight(config)
    assert (result["checked"], result["available"], result["model"]) == (True, False, "llava")

    config["ollama"]["vision_model"] = "qwen3:235b"
    assert check_ollama_vision_preflight(config)["available"] is True

    config["ollama"]["vision_model"] = ""
    assert check_ollama_vision_preflight(config)["checked"] is False
