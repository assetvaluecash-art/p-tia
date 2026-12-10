"""
Retrieval scorer for PulseEvals.

Computes context_precision and context_recall in a single LiteLLM call
(via ``config.call_litellm_via_gateway``). Only invoked when both context
chunks and a ground_truth reference answer are supplied by the caller.

context_precision: What fraction of the retrieved chunks are relevant to the
                   ground truth? (Did we select the right stuff?)
context_recall:    What fraction of the information in the ground truth can be
                   attributed to the retrieved chunks? (Did we retrieve
                   everything needed?)
"""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel, Field, field_validator

from config_loader import get_judge_config, get_score_thresholds
from context_utils import truncate_to_token_limit
from litellm_client import call_pulse_evals_llm
from models import RetrievalScoresResult

logger = logging.getLogger("pulse_evals")


# ---------------------------------------------------------------------------
# Pydantic model for the retrieval judge's JSON output
# ---------------------------------------------------------------------------

class RetrievalJudgeScores(BaseModel):
    """Pydantic model for the single-call retrieval judge JSON response."""

    context_precision: float = Field(..., ge=0.0, le=1.0)
    context_recall: float = Field(..., ge=0.0, le=1.0)

    @field_validator("context_precision", "context_recall")
    @classmethod
    def clamp(cls, v: float) -> float:
        return round(max(0.0, min(1.0, v)), 3)


# ---------------------------------------------------------------------------
# System prompt (static, KV-cache friendly)
# ---------------------------------------------------------------------------

_RETRIEVAL_SYSTEM_PROMPT = """\
You are an expert retrieval quality evaluator for an enterprise banking AI system \
(domains: consumer_retail, corporate_commercial, risk_compliance_fraud, \
wealth_securities_management).

Given a QUESTION, a set of RETRIEVED CONTEXT CHUNKS, and a GROUND TRUTH ANSWER, \
score two retrieval metrics:

1. CONTEXT PRECISION (0.0 – 1.0)
   What fraction of the retrieved chunks contain information that is relevant to \
the ground truth answer?
   Formula: (relevant chunks) / (total chunks)
   Example: 2 of 3 chunks are useful → 0.67

2. CONTEXT RECALL (0.0 – 1.0)
   What fraction of the key facts in the ground truth answer can be attributed to \
or derived from the retrieved chunks?
   Formula: (ground-truth facts covered by chunks) / (total ground-truth facts)
   Example: 4 of 5 required facts are present in chunks → 0.8

OUTPUT FORMAT — respond with ONLY a valid JSON object, no markdown, no preamble:
{
  "context_precision": <float 0.0-1.0>,
  "context_recall": <float 0.0-1.0>
}
""".strip()


# ---------------------------------------------------------------------------
# LiteLLM call helper
# ---------------------------------------------------------------------------

def _call_retrieval_llm(user_content: str, *, token: str | None = None) -> str:
    """
    Single LiteLLM chat completion for retrieval scoring.

    Raises:
        RuntimeError: On LiteLLM / auth / transport failure.
    """
    cfg = get_judge_config()
    return call_pulse_evals_llm(
        system_prompt=_RETRIEVAL_SYSTEM_PROMPT,
        user_content=user_content,
        max_tokens=cfg["retrieval_max_tokens"],
        token=token,
    )


# ---------------------------------------------------------------------------
# JSON extraction helper
# ---------------------------------------------------------------------------

def _extract_json(raw: str) -> dict[str, Any]:
    text = (raw or "").strip()
    if not text:
        raise json.JSONDecodeError("Empty retrieval scorer response", text, 0)
    if "```json" in text:
        text = text.split("```json", 1)[1].split("```", 1)[0].strip()
    elif "```" in text:
        text = text.split("```", 1)[1].split("```", 1)[0].strip()
    start = text.find("{")
    end = text.rfind("}") + 1
    if start == -1 or end == 0:
        raise json.JSONDecodeError("No JSON object found", text, 0)
    return json.loads(text[start:end])


# ---------------------------------------------------------------------------
# Rating helper
# ---------------------------------------------------------------------------

def _rating(score: float) -> str:
    t = get_score_thresholds()
    if score >= t["high"]:
        return "high"
    if score >= t["medium"]:
        return "medium"
    return "low"


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def evaluate_retrieval_quality(
    question: str,
    context: list[str],
    ground_truth: str,
    token: str | None = None,
) -> RetrievalScoresResult:
    """
    Score retrieval quality using a single LiteLLM judge call.

    Only called when both context and ground_truth are present.

    Args:
        question:     The user's original question.
        context:      Retrieved context chunks that were shown to the model.
        ground_truth: Reference / ideal answer (from human or golden dataset).
        token:        Optional JWT / LiteLLM credential for the judge call.

    Returns:
        RetrievalScoresResult with context_precision and context_recall scores
        and their rating bands.

    Raises:
        RuntimeError: If the judge LLM is unavailable or returns an invalid
                      response. Caller surfaces this as a warning; answer scores
                      are still returned without retrieval scores.
    """
    cfg = get_judge_config()
    input_limit = cfg["input_token_limit"]

    context_block = "\n\n".join(
        f"[Chunk {i + 1}]: {c}" for i, c in enumerate(context)
    )
    raw_content = (
        f"QUESTION:\n{question}\n\n"
        f"RETRIEVED CONTEXT CHUNKS:\n{context_block}\n\n"
        f"GROUND TRUTH ANSWER:\n{ground_truth}"
    )
    user_content = truncate_to_token_limit(raw_content, limit=input_limit)
    max_attempts = cfg["max_attempts"]
    last_exc: Exception | None = None
    scores_model: RetrievalJudgeScores | None = None

    for attempt in range(1, max_attempts + 1):
        try:
            raw = _call_retrieval_llm(user_content, token=token)
        except RuntimeError as exc:
            raise RuntimeError(f"Retrieval scorer unavailable: {exc}") from exc

        if not (raw or "").strip():
            last_exc = json.JSONDecodeError("Empty retrieval scorer response", "", 0)
            logger.warning(
                "Retrieval scorer returned empty response (attempt %s/%s)",
                attempt,
                max_attempts,
            )
            continue

        try:
            parsed_dict = _extract_json(raw)
        except json.JSONDecodeError as exc:
            last_exc = exc
            logger.warning(
                "Retrieval scorer returned non-JSON (attempt %s/%s): %s",
                attempt,
                max_attempts,
                raw[:300],
            )
            continue

        try:
            scores_model = RetrievalJudgeScores.model_validate(parsed_dict)
            break
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "Retrieval JSON failed validation (attempt %s/%s): %s | raw: %s",
                attempt,
                max_attempts,
                exc,
                raw[:300],
            )
    else:
        logger.error("Retrieval scorer failed after %s attempts: %s", max_attempts, last_exc)
        raise RuntimeError("Retrieval scorer not returning scores") from last_exc

    assert scores_model is not None
    return RetrievalScoresResult(
        context_precision=scores_model.context_precision,
        context_recall=scores_model.context_recall,
        precision_rating=_rating(scores_model.context_precision),
        recall_rating=_rating(scores_model.context_recall),
    )
