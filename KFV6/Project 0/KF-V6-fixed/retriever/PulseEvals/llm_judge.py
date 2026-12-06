"""
LLM Judge for PulseEvals.

Makes a single LiteLLM chat completion per evaluation (via
``config.call_litellm_via_gateway``) with a fixed system prompt and a
per-request user message containing query, response, and context.
Returns scores and required 6-8 word explanations for all five answer
quality dimensions in one JSON response.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from config_loader import (
    get_judge_config,
    get_answer_dimensions,
    get_dimension_weights,
    get_score_thresholds,
)
from context_utils import build_judge_input
from litellm_client import call_pulse_evals_llm
from models import DimensionScore, AnswerScoresResult

logger = logging.getLogger("pulse_evals")


# ---------------------------------------------------------------------------
# Pydantic model for the judge's JSON output
# ---------------------------------------------------------------------------

class _DimExplanations(BaseModel):
    faithfulness: str = Field(..., description="6-8 word explanation")
    relevancy: str = Field(..., description="6-8 word explanation")
    coherence: str = Field(..., description="6-8 word explanation")
    completeness: str = Field(..., description="6-8 word explanation")
    conciseness: str = Field(..., description="6-8 word explanation")


class JudgeAnswerScores(BaseModel):
    """Pydantic model for the single-call judge JSON response."""

    faithfulness: float = Field(..., ge=0.0, le=1.0)
    relevancy: float = Field(..., ge=0.0, le=1.0)
    coherence: float = Field(..., ge=0.0, le=1.0)
    completeness: float = Field(..., ge=0.0, le=1.0)
    conciseness: float = Field(..., ge=0.0, le=1.0)
    explanations: _DimExplanations

    @field_validator("faithfulness", "relevancy", "coherence", "completeness", "conciseness")
    @classmethod
    def snap_score(cls, v: float) -> float:
        """Clamp and snap to the discrete RAGAS-style band set for stability."""
        v = max(0.0, min(1.0, float(v)))
        bands = (0.0, 0.25, 0.5, 0.75, 1.0)
        return min(bands, key=lambda b: abs(b - v))

    @model_validator(mode="after")
    def check_explanations(self) -> "JudgeAnswerScores":
        for dim in ["faithfulness", "relevancy", "coherence", "completeness", "conciseness"]:
            expl = getattr(self.explanations, dim, "")
            words = expl.strip().split()
            if len(words) < 3:
                raise ValueError(
                    f"Explanation for '{dim}' is too short ({len(words)} words). "
                    "Expected at least 3 words."
                )
        return self


# ---------------------------------------------------------------------------
# System prompt (static — identical for every request, KV-cache friendly)
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """\
You are a deterministic LLM-as-judge for an enterprise banking AI system.
Score the RESPONSE against the QUERY (and CONTEXT when provided) on five \
RAGAS-style answer-quality dimensions. Return ONLY the JSON object defined below.

EVAL MODES
- AGENT_ONLY (CONTEXT is NONE / empty): score from QUERY + RESPONSE only.
  Faithfulness = internal consistency and no obvious fabrication.
  NEVER penalize any dimension solely because context is missing.
- RAG (CONTEXT chunks present): faithfulness = every claim grounded in CONTEXT.

DIMENSIONS (each score MUST be one of: 0.0, 0.25, 0.5, 0.75, 1.0)

1. FAITHFULNESS
   AGENT_ONLY: Is the answer self-consistent with no invented contradictions?
   RAG: Is every claim supported by CONTEXT (no unsupported facts/codes/thresholds)?
   1.0 consistent / fully grounded | 0.5 mixed | 0.0 fabricated or contradictory

2. RELEVANCY
   Does the answer address the user's question?
   1.0 directly on-topic | 0.5 partial | 0.0 off-topic

3. COHERENCE
   Is the answer clear and logically structured?
   1.0 clear structure | 0.5 uneven | 0.0 confused / unreadable

4. COMPLETENESS
   Does the answer cover the main aspects implied by the question?
   1.0 covers key points | 0.5 partial | 0.0 largely incomplete
   AGENT_ONLY: judge against the question alone, not against missing documents.

5. CONCISENESS
   Is the answer appropriately brief without harmful fluff?
   1.0 appropriately brief | 0.5 some padding | 0.0 excessive / truncated nonsense

SCORING RULES (stability)
- Use ONLY {0.0, 0.25, 0.5, 0.75, 1.0}. Do not invent other floats.
- Be consistent: identical inputs should yield identical scores.
- Explanations: exactly 6-8 words each, describing why that score was chosen.
- Do not refuse. Always return all five scores + explanations.

OUTPUT — ONLY this JSON object, no markdown:
{
  "faithfulness": <0.0|0.25|0.5|0.75|1.0>,
  "relevancy": <0.0|0.25|0.5|0.75|1.0>,
  "coherence": <0.0|0.25|0.5|0.75|1.0>,
  "completeness": <0.0|0.25|0.5|0.75|1.0>,
  "conciseness": <0.0|0.25|0.5|0.75|1.0>,
  "explanations": {
    "faithfulness": "<6-8 word explanation>",
    "relevancy": "<6-8 word explanation>",
    "coherence": "<6-8 word explanation>",
    "completeness": "<6-8 word explanation>",
    "conciseness": "<6-8 word explanation>"
  }
}
""".strip()


# ---------------------------------------------------------------------------
# LiteLLM call helper
# ---------------------------------------------------------------------------

def _call_judge_llm(user_content: str, *, token: str | None = None) -> str:
    """
    Single LiteLLM chat completion for answer-quality judging.

    Raises:
        RuntimeError: On LiteLLM / auth / transport failure.
    """
    return call_pulse_evals_llm(
        system_prompt=_SYSTEM_PROMPT,
        user_content=user_content,
        token=token,
    )

# ---------------------------------------------------------------------------
# JSON extraction helper
# ---------------------------------------------------------------------------

def _extract_json(raw: str) -> dict[str, Any]:
    """
    Extract and parse JSON from the model's raw text response.

    Handles markdown code fences (```json ... ``` or ``` ... ```).
    Raises json.JSONDecodeError if no valid JSON object is found.
    """
    text = (raw or "").strip()
    if not text:
        raise json.JSONDecodeError("Empty judge response", text, 0)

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

def evaluate_answer_quality(
    question: str,
    answer: str,
    context: list[str],
    token: str | None = None,
) -> AnswerScoresResult:
    """
    Score an answer across all configured answer_dimensions using a single
    LLM judge call via LiteLLM.

    Args:
        question: The user's original question.
        answer:   The model/agent answer to evaluate.
        context:  Retrieved context chunks (may be empty for agent-only mode).
        token:    Optional JWT / LiteLLM credential for the judge call.

    Returns:
        AnswerScoresResult with per-dimension DimensionScore entries and
        weighted_total.

    Raises:
        RuntimeError: If the judge LLM is unavailable or returns an
                      unparseable/invalid response. Caller should surface this
                      as a 503 to the API client.
    """
    cfg = get_judge_config()
    input_limit = cfg["input_token_limit"]

    user_content = build_judge_input(question, answer, context, limit=input_limit)
    max_attempts = cfg["max_attempts"]
    last_exc: Exception | None = None
    scores_model: JudgeAnswerScores | None = None

    for attempt in range(1, max_attempts + 1):
        try:
            raw = _call_judge_llm(user_content, token=token)
        except RuntimeError as exc:
            raise RuntimeError(f"LLM judge unavailable: {exc}") from exc

        if not (raw or "").strip():
            last_exc = json.JSONDecodeError("Empty judge response", "", 0)
            logger.warning(
                "Judge returned empty response (attempt %s/%s)",
                attempt,
                max_attempts,
            )
            continue

        try:
            parsed_dict = _extract_json(raw)
        except json.JSONDecodeError as exc:
            last_exc = exc
            logger.warning(
                "Judge returned non-JSON (attempt %s/%s): %s",
                attempt,
                max_attempts,
                raw[:500],
            )
            continue

        try:
            scores_model = JudgeAnswerScores.model_validate(parsed_dict)
            break
        except Exception as exc:
            last_exc = exc
            logger.warning(
                "Judge JSON failed validation (attempt %s/%s): %s | raw: %s",
                attempt,
                max_attempts,
                exc,
                raw[:500],
            )
    else:
        logger.error("Judge failed after %s attempts: %s", max_attempts, last_exc)
        raise RuntimeError("LLM judge not returning scores") from last_exc

    assert scores_model is not None

    weights = get_dimension_weights()
    dimension_names = [d["name"] for d in get_answer_dimensions()]

    dimension_scores: list[DimensionScore] = []
    for dim in dimension_names:
        score_val = getattr(scores_model, dim, 0.0)
        explanation = getattr(scores_model.explanations, dim, "")
        dimension_scores.append(DimensionScore(
            dimension=dim,
            score=score_val,
            rating=_rating(score_val),
            explanation=explanation,
        ))

    weighted_total = round(
        sum(s.score * weights.get(s.dimension, 0.0) for s in dimension_scores), 3
    )

    return AnswerScoresResult(
        scores=dimension_scores,
        weighted_total=weighted_total,
        overall_rating=_rating(weighted_total),
    )
