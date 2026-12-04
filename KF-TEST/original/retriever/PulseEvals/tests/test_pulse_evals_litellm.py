"""
Unit tests for PulseEvals after LiteLLM migration.

Mocks LiteLLM so no live proxy / Ollama is required.
Run from repo root or PulseEvals:

  pytest kbfabric-hybrid-retriever/PulseEvals/tests/test_pulse_evals_litellm.py -v
"""

from __future__ import annotations

import json
import os
import sys
import types
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest

PULSE_EVALS_DIR = Path(__file__).resolve().parent.parent
HYBRID_ROOT = PULSE_EVALS_DIR.parent
QIBA_ROOT = HYBRID_ROOT.parent

for path in (str(QIBA_ROOT), str(HYBRID_ROOT), str(PULSE_EVALS_DIR)):
    if path not in sys.path:
        sys.path.insert(0, path)

_REQUIRED_ENV = {
    "LITELLM_VIA_GATEWAY": "false",
    "LITELLM_DIRECT_BASE_URL": "http://litellm.test/v1",
    "LITELLM_GATEWAY_BASE_URL": "https://gateway.test/v1",
    "LITELLM_DEFAULT_MODEL": "LITE_TEXT",
    "LITELLM_DEFAULT_TEMPERATURE": "0.7",
    "LITELLM_TIMEOUT_SECONDS": "60",
    "LITELLM_API_KEY": "test-litellm-key",
    "PULSE_EVALS_JUDGE_MODEL": "OLLAMA_DEEPSEEK",
    "PULSE_EVALS_JUDGE_TEMPERATURE": "0.0",
    "PULSE_EVALS_JUDGE_MAX_TOKENS": "2048",
    "PULSE_EVALS_JUDGE_RETRIEVAL_MAX_TOKENS": "1024",
    "PULSE_EVALS_JUDGE_INPUT_TOKEN_LIMIT": "8192",
    "PULSE_EVALS_JUDGE_MAX_ATTEMPTS": "3",
    "PULSE_EVALS_SCORE_THRESHOLD_HIGH": "0.8",
    "PULSE_EVALS_SCORE_THRESHOLD_MEDIUM": "0.5",
}


@pytest.fixture(autouse=True)
def pulse_evals_env(monkeypatch: pytest.MonkeyPatch):
    for key, value in _REQUIRED_ENV.items():
        monkeypatch.setenv(key, value)
    # Clear cached YAML so each test sees a clean loader state if needed.
    import config_loader as cl

    cl._config_cache = None
    yield
    cl._config_cache = None


def _valid_answer_json() -> str:
    return json.dumps(
        {
            "faithfulness": 1.0,
            "relevancy": 1.0,
            "coherence": 0.75,
            "completeness": 0.75,
            "conciseness": 1.0,
            "explanations": {
                "faithfulness": "Answer fully grounded in provided context",
                "relevancy": "Directly addresses the user question",
                "coherence": "Clear logical structure throughout response",
                "completeness": "Covers main points of the query",
                "conciseness": "Brief without unnecessary extra padding",
            },
        }
    )


def _valid_retrieval_json() -> str:
    return json.dumps({"context_precision": 0.8, "context_recall": 0.9})


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------


def test_judge_config_from_env():
    from config_loader import get_judge_config, get_score_thresholds

    cfg = get_judge_config()
    assert cfg["model"] == "OLLAMA_DEEPSEEK"
    assert cfg["temperature"] == 0.0
    assert cfg["max_tokens"] == 2048
    assert cfg["retrieval_max_tokens"] == 1024
    assert cfg["max_attempts"] == 3
    assert get_score_thresholds() == {"high": 0.8, "medium": 0.5}


def test_judge_config_missing_env_raises(monkeypatch: pytest.MonkeyPatch):
    from config_loader import get_judge_config

    monkeypatch.delenv("PULSE_EVALS_JUDGE_MODEL", raising=False)
    with pytest.raises(RuntimeError, match="PULSE_EVALS_JUDGE_MODEL"):
        get_judge_config()


# ---------------------------------------------------------------------------
# litellm_client
# ---------------------------------------------------------------------------


def test_call_pulse_evals_llm_uses_ollama_deepseek_and_json_format():
    from litellm_client import call_pulse_evals_llm

    captured: dict[str, Any] = {}

    def fake_sync(**kwargs: Any) -> str:
        captured.update(kwargs)
        return _valid_answer_json()

    with patch("litellm_client._chat_sync", side_effect=fake_sync):
        text = call_pulse_evals_llm(
            system_prompt="sys",
            user_content="user",
        )

    assert json.loads(text)["faithfulness"] == 1.0
    assert captured["model"] == "OLLAMA_DEEPSEEK"
    assert captured["temperature"] == 0.0
    assert captured["max_tokens"] == 2048
    assert captured["response_format"] == {"type": "json_object"}
    assert captured["messages"][0]["role"] == "system"
    assert captured["messages"][1]["content"] == "user"


def test_call_litellm_chat_sync_safe_inside_running_event_loop():
    """Regression: FastAPI already has a loop — sync chat must not use asyncio.run."""
    import asyncio
    import importlib
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    from litellm_client import _ensure_qiba_root_on_path

    _ensure_qiba_root_on_path()
    # Stub openai so the LiteLLM module can import in minimal environments.
    if "openai" not in sys.modules:
        openai_stub = types.ModuleType("openai")
        openai_stub.OpenAI = MagicMock
        openai_stub.AsyncOpenAI = MagicMock
        openai_stub.APIConnectionError = type("APIConnectionError", (Exception,), {})
        openai_stub.APIStatusError = type("APIStatusError", (Exception,), {})
        openai_stub.APITimeoutError = type("APITimeoutError", (Exception,), {})
        openai_stub.AuthenticationError = type("AuthenticationError", (Exception,), {})
        openai_stub.BadRequestError = type("BadRequestError", (Exception,), {})
        openai_stub.RateLimitError = type("RateLimitError", (Exception,), {})
        sys.modules["openai"] = openai_stub

    litellm = importlib.import_module("config.call_litellm_via_gateway")

    message = SimpleNamespace(content='{"ok": true}')
    choice = SimpleNamespace(message=message, finish_reason="stop")
    response = SimpleNamespace(
        choices=[choice],
        model="OLLAMA_DEEPSEEK",
        usage=SimpleNamespace(prompt_tokens=1, completion_tokens=1, total_tokens=2),
    )
    client = MagicMock()
    client.chat.completions.create = MagicMock(return_value=response)

    async def _inside_loop() -> str:
        with patch.object(litellm, "get_litellm_client", return_value=client):
            return litellm.call_litellm_chat_sync(
                messages=[{"role": "user", "content": "hi"}],
                model="OLLAMA_DEEPSEEK",
                temperature=0.0,
                token="test-token",
            )

    out = asyncio.run(_inside_loop())
    assert out == '{"ok": true}'
    client.chat.completions.create.assert_called_once()


def test_call_pulse_evals_llm_propagates_failure():
    from litellm_client import call_pulse_evals_llm

    with patch(
        "litellm_client._chat_sync",
        side_effect=RuntimeError("proxy down"),
    ):
        with pytest.raises(RuntimeError, match="PulseEvals LiteLLM call failed"):
            call_pulse_evals_llm(system_prompt="s", user_content="u")


# ---------------------------------------------------------------------------
# Answer + retrieval judges
# ---------------------------------------------------------------------------


def test_evaluate_answer_quality_mode_a():
    from llm_judge import evaluate_answer_quality

    with patch("llm_judge.call_pulse_evals_llm", return_value=_valid_answer_json()):
        result = evaluate_answer_quality(
            question="What is KYC?",
            answer="KYC verifies customer identity.",
            context=[],
        )

    assert result.overall_rating in {"high", "medium", "low"}
    assert 0.0 <= result.weighted_total <= 1.0
    dims = {s.dimension for s in result.scores}
    assert dims == {
        "faithfulness",
        "relevancy",
        "coherence",
        "completeness",
        "conciseness",
    }


def test_evaluate_retrieval_quality():
    from retrieval_scorer import evaluate_retrieval_quality

    with patch(
        "retrieval_scorer.call_pulse_evals_llm",
        return_value=_valid_retrieval_json(),
    ) as mock_llm:
        result = evaluate_retrieval_quality(
            question="What SWIFT code is used?",
            context=["MT798 is used for tolerance percentage."],
            ground_truth="SWIFT code MT798 is used for tolerance percentage.",
        )

    assert result.context_precision == 0.8
    assert result.context_recall == 0.9
    assert result.precision_rating == "high"
    assert mock_llm.call_count == 1
    assert mock_llm.call_args.kwargs["max_tokens"] == 1024


def test_evaluate_answer_quality_invalid_json_retries_then_fails():
    from llm_judge import evaluate_answer_quality

    with patch("llm_judge.call_pulse_evals_llm", return_value="not-json"):
        with pytest.raises(RuntimeError, match="LLM judge not returning scores"):
            evaluate_answer_quality("q", "a", [])


# ---------------------------------------------------------------------------
# Orchestrator
# ---------------------------------------------------------------------------


def test_evaluate_and_calculate_scores_mode_c():
    from evaluator import EvaluateAndCalculateScores
    from models import GatewayRequest, GatewayResponse, RetrievedContext

    with patch(
        "evaluator.evaluate_answer_quality",
        return_value=__import__("models", fromlist=["AnswerScoresResult"]).AnswerScoresResult(
            scores=[],
            weighted_total=0.9,
            overall_rating="high",
        ),
    ), patch(
        "evaluator.evaluate_retrieval_quality",
        return_value=__import__(
            "models", fromlist=["RetrievalScoresResult"]
        ).RetrievalScoresResult(
            context_precision=0.8,
            context_recall=0.9,
            precision_rating="high",
            recall_rating="high",
        ),
    ), patch("evaluator.compute_answer_context_consistency", return_value=None):
        result = EvaluateAndCalculateScores(
            gateway_request=GatewayRequest(query="What is MT798?"),
            gateway_response=GatewayResponse(
                answer="MT798 is a SWIFT message type.",
                context=RetrievedContext(chunks=["MT798 trade finance..."], paths=[]),
            ),
            ground_truth="MT798 is used for trade finance sub-messages.",
        )

    assert result.answer_scores.weighted_total == 0.9
    assert result.retrieval_scores is not None
    assert result.retrieval_scores.context_precision == 0.8
    assert result.metadata.judge_model == "OLLAMA_DEEPSEEK"
    assert result.metadata.context_provided is True
    assert result.metadata.ground_truth_provided is True


def test_evaluate_and_calculate_scores_mode_a_skips_retrieval():
    from evaluator import EvaluateAndCalculateScores
    from models import (
        AnswerScoresResult,
        GatewayRequest,
        GatewayResponse,
        RetrievedContext,
    )

    with patch(
        "evaluator.evaluate_answer_quality",
        return_value=AnswerScoresResult(
            scores=[], weighted_total=0.7, overall_rating="medium"
        ),
    ) as ans, patch("evaluator.evaluate_retrieval_quality") as ret:
        result = EvaluateAndCalculateScores(
            gateway_request=GatewayRequest(query="Hello"),
            gateway_response=GatewayResponse(
                answer="Hi there.",
                context=RetrievedContext(chunks=[], paths=[]),
            ),
            ground_truth=None,
        )

    assert ans.call_count == 1
    ret.assert_not_called()
    assert result.retrieval_scores is None
    assert result.metadata.judge_model == "OLLAMA_DEEPSEEK"


# ---------------------------------------------------------------------------
# FastAPI /evaluate
# ---------------------------------------------------------------------------


@pytest.fixture
def eval_client():
    # Import after env fixture so judge config resolves.
    from fastapi.testclient import TestClient
    import api as pulse_api

    return TestClient(pulse_api.app)


def test_api_evaluate_mode_a(eval_client):
    from models import AnswerScoresResult, DimensionScore, EvalResult, EvalMetadata

    fake = EvalResult(
        answer_scores=AnswerScoresResult(
            scores=[
                DimensionScore(
                    dimension="faithfulness",
                    score=1.0,
                    rating="high",
                    explanation="Internally consistent answer without fabrication",
                )
            ],
            weighted_total=0.9,
            overall_rating="high",
        ),
        retrieval_scores=None,
        embedding_metrics=None,
        observations=[],
        metadata=EvalMetadata(
            judge_model="OLLAMA_DEEPSEEK",
            eval_time_sec=0.1,
            context_provided=False,
            ground_truth_provided=False,
        ),
    )

    with patch("api.EvaluateAndCalculateScores", return_value=fake):
        resp = eval_client.post(
            "/pulse-evals/evaluate",
            json={
                "query": "What is KYC?",
                "response": "Know Your Customer checks.",
                "context": [],
                "ground_truth": None,
            },
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["overall_score"] == 0.9
    assert body["metadata"]["judge_model"] == "OLLAMA_DEEPSEEK"
    assert body["retrieval_scores"] is None


def test_api_evaluate_forwards_authorization_bearer(eval_client):
    from models import AnswerScoresResult, DimensionScore, EvalResult, EvalMetadata

    fake = EvalResult(
        answer_scores=AnswerScoresResult(
            scores=[
                DimensionScore(
                    dimension="faithfulness",
                    score=1.0,
                    rating="high",
                    explanation="Internally consistent answer without fabrication",
                )
            ],
            weighted_total=0.9,
            overall_rating="high",
        ),
        retrieval_scores=None,
        embedding_metrics=None,
        observations=[],
        metadata=EvalMetadata(
            judge_model="OLLAMA_DEEPSEEK",
            eval_time_sec=0.1,
            context_provided=False,
            ground_truth_provided=False,
        ),
    )
    captured: dict[str, Any] = {}

    def _capture(**kwargs: Any):
        captured.update(kwargs)
        return fake

    with patch("api.EvaluateAndCalculateScores", side_effect=_capture):
        resp = eval_client.post(
            "/pulse-evals/evaluate",
            json={"query": "q", "response": "a", "context": []},
            headers={"Authorization": "Bearer test-jwt-token"},
        )

    assert resp.status_code == 200
    assert captured.get("token") == "test-jwt-token"


def test_api_evaluate_judge_failure_returns_503(eval_client):
    with patch(
        "api.EvaluateAndCalculateScores",
        side_effect=RuntimeError("LLM judge unavailable: proxy down"),
    ):
        resp = eval_client.post(
            "/pulse-evals/evaluate",
            json={"query": "q", "response": "a", "context": []},
        )

    assert resp.status_code == 503
    assert "LLM judge unavailable" in resp.json()["detail"]
