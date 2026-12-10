# -*- coding: utf-8 -*-
"""
PulseEvals — Standalone FastAPI Evaluation Service

Evaluates query-response pairs using a single LLM judge call that scores
five answer quality dimensions, and optionally a second call for retrieval
metrics when a ground_truth reference answer is supplied.

Port: 6005
Public routes are mounted under the /pulse-evals prefix (e.g. POST /pulse-evals/evaluate).
"""

import logging
import sys
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Optional

from fastapi import APIRouter, FastAPI, Header, Query, Response
from config.error_catalogue import ErrorCode
from config.enterprise_errors import ApplicationException
from pydantic import BaseModel, Field

logger = logging.getLogger("pulse_evals")

_PULSE_EVALS_DIR = Path(__file__).resolve().parent
_HYBRID_ROOT = _PULSE_EVALS_DIR.parent
_QIBA_ROOT = _HYBRID_ROOT.parent
sys.path.insert(0, str(_HYBRID_ROOT))
sys.path.insert(0, str(_QIBA_ROOT))

try:
    from dotenv import load_dotenv

    # Prefer QiBa root .env so LITELLM_* / PULSE_EVALS_* are available.
    for _env_candidate in (
        _QIBA_ROOT / ".env",
        _HYBRID_ROOT / ".env",
        _PULSE_EVALS_DIR / ".env",
    ):
        if _env_candidate.is_file():
            load_dotenv(_env_candidate, override=False)
            break
except ImportError:
    pass

from evaluator import EvaluateAndCalculateScores
from models import GatewayRequest, GatewayResponse, RetrievedContext

API_PREFIX = "/pulse-evals"
SERVICE_VERSION = "2.1.0"


def _bearer_token_from_authorization(authorization: Optional[str]) -> Optional[str]:
    """Extract raw JWT/API key from ``Authorization: Bearer …`` (or raw value)."""
    text = (authorization or "").strip()
    if not text:
        return None
    if text.lower().startswith("bearer "):
        text = text[7:].strip()
    return text or None


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------


class EvaluationRequest(BaseModel):
    """
    Request body for POST /pulse-evals/evaluate.

    context and ground_truth are both optional. The evaluation mode is
    determined automatically:

      Mode A — query + response only (agent-only, no RAG context)
      Mode B — query + response + context (RAG, no golden answer)
      Mode C — query + response + context + ground_truth (full RAG eval)
    """

    query: str = Field(..., description="User question sent to the chatbot or agent")
    response: str = Field(..., description="Model/agent answer to evaluate")
    context: list[str] = Field(
        default=[],
        description=(
            "Retrieved context chunks that were shown to the model when it produced "
            "the response. Empty for agent-only evaluation."
        ),
    )
    ground_truth: Optional[str] = Field(
        None,
        description=(
            "Reference / ideal answer (e.g. from a human or golden dataset). "
            "Required to compute retrieval_scores (context_precision, context_recall). "
            "If absent, retrieval_scores will be null in the response."
        ),
    )

    model_config = {
        "json_schema_extra": {
            # Plain request bodies only — do NOT wrap in OpenAPI {summary, value}
            # or Swagger/curl will POST that wrapper and fail validation.
            "examples": [
                {
                    "query": "What SWIFT code is used for tolerance percentage?",
                    "response": "The SWIFT code MT798 is used for tolerance percentage in trade finance.",
                    "context": [
                        "MT798 is the SWIFT message type for trade finance sub-messages...",
                        "Tolerance percentage defines the allowable variance in LC amounts...",
                    ],
                    "ground_truth": "SWIFT code MT798 is used for tolerance percentage.",
                },
                {
                    "query": "Explain the KYC onboarding steps for corporate clients.",
                    "response": "Corporate KYC involves identity verification, beneficial ownership disclosure...",
                    "context": [],
                    "ground_truth": None,
                },
            ]
        }
    }


class _DimensionScoreOut(BaseModel):
    score: float
    rating: str
    explanation: str


class _RetrievalMetricOut(BaseModel):
    score: float
    rating: str


class _RetrievalScoresOut(BaseModel):
    context_precision: _RetrievalMetricOut
    context_recall: _RetrievalMetricOut


class _AnswerContextConsistencyOut(BaseModel):
    score: float
    rating: str


class _EmbeddingMetricsOut(BaseModel):
    """Deterministic encoder-based alignment of the answer to retrieved context strings."""

    answer_context_consistency: _AnswerContextConsistencyOut
    method: str = Field(..., description="Scoring recipe identifier")
    encoder_model: str = Field(..., description="Encoder id or local model directory name")


class _ObservationOut(BaseModel):
    type: str
    text: str


class _MetadataOut(BaseModel):
    evaluation_time_sec: float
    timestamp: str
    judge_model: str
    context_provided: bool
    ground_truth_provided: bool


class _AnswerScoresOut(BaseModel):
    faithfulness: _DimensionScoreOut
    relevancy: _DimensionScoreOut
    coherence: _DimensionScoreOut
    completeness: _DimensionScoreOut
    conciseness: _DimensionScoreOut


class EvaluationResponse(BaseModel):
    """Response body for POST /pulse-evals/evaluate."""

    answer_scores: _AnswerScoresOut
    overall_score: float = Field(..., description="Config-weighted average of all dimension scores (0-1)")
    overall_rating: str = Field(..., description="high | medium | low")
    retrieval_scores: Optional[_RetrievalScoresOut] = Field(
        None,
        description="Retrieval quality scores. Present only when ground_truth was supplied.",
    )
    embedding_metrics: Optional[_EmbeddingMetricsOut] = Field(
        None,
        description=(
            "Offline encoder consistency (answer vs context chunks). Null when context "
            "was empty, embeddings disabled, or the encoder could not load."
        ),
    )
    observations: list[_ObservationOut]
    metadata: _MetadataOut

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "summary": "Mode C response",
                    "value": {
                        "answer_scores": {
                            "faithfulness": {"score": 0.9, "rating": "high", "explanation": "Fully grounded in provided policy text"},
                            "relevancy": {"score": 0.85, "rating": "high", "explanation": "Directly answers SWIFT code question asked"},
                            "coherence": {"score": 0.88, "rating": "high", "explanation": "Clear structure and logical flow"},
                            "completeness": {"score": 0.75, "rating": "medium", "explanation": "Missing one optional disclaimer from context"},
                            "conciseness": {"score": 0.82, "rating": "high", "explanation": "Appropriately brief and focused answer"},
                        },
                        "overall_score": 0.85,
                        "overall_rating": "high",
                        "retrieval_scores": {
                            "context_precision": {"score": 0.80, "rating": "high"},
                            "context_recall": {"score": 0.90, "rating": "high"},
                        },
                        "embedding_metrics": {
                            "answer_context_consistency": {"score": 0.78, "rating": "medium"},
                            "method": "mean_cosine_l2_normalized",
                            "encoder_model": "snowflake-arctic-embed-l-v2.0",
                        },
                        "observations": [
                            {"type": "strength", "text": "Answer is well-grounded in retrieved context"},
                            {"type": "note", "text": "Consider expanding on disclaimer from context"},
                        ],
                        "metadata": {
                            "evaluation_time_sec": 4.2,
                            "timestamp": "2025-03-07T12:00:00Z",
                            "judge_model": "OLLAMA_DEEPSEEK",
                            "context_provided": True,
                            "ground_truth_provided": True,
                        },
                    },
                }
            ]
        }
    }


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    timestamp: str
    embeddings_enabled: Optional[bool] = Field(
        None,
        description="From config embeddings.enabled",
    )
    embeddings_ready: Optional[bool] = Field(
        None,
        description="Encoder loaded in this process. With preflight=1, triggers load when enabled.",
    )
    embeddings_warmup_on_startup: Optional[bool] = Field(
        None,
        description="Whether startup warmup is configured (embeddings.warmup_on_startup)",
    )
    embeddings_warmup_async: Optional[bool] = Field(
        None,
        description="Whether startup warmup runs in a background thread (embeddings.warmup_async)",
    )


# ---------------------------------------------------------------------------
# Helper: build EvaluationResponse from EvalResult
# ---------------------------------------------------------------------------


def _build_response(result, elapsed: float) -> EvaluationResponse:
    """Convert an EvalResult into the API EvaluationResponse shape."""

    def _dim(name: str) -> _DimensionScoreOut:
        for s in result.answer_scores.scores:
            if s.dimension == name:
                return _DimensionScoreOut(
                    score=s.score,
                    rating=s.rating,
                    explanation=s.explanation,
                )
        return _DimensionScoreOut(score=0.0, rating="low", explanation="Score unavailable")

    answer_out = _AnswerScoresOut(
        faithfulness=_dim("faithfulness"),
        relevancy=_dim("relevancy"),
        coherence=_dim("coherence"),
        completeness=_dim("completeness"),
        conciseness=_dim("conciseness"),
    )

    retrieval_out: Optional[_RetrievalScoresOut] = None
    if result.retrieval_scores is not None:
        retrieval_out = _RetrievalScoresOut(
            context_precision=_RetrievalMetricOut(
                score=result.retrieval_scores.context_precision or 0.0,
                rating=result.retrieval_scores.precision_rating,
            ),
            context_recall=_RetrievalMetricOut(
                score=result.retrieval_scores.context_recall or 0.0,
                rating=result.retrieval_scores.recall_rating,
            ),
        )

    embedding_out: Optional[_EmbeddingMetricsOut] = None
    if result.embedding_metrics is not None:
        em = result.embedding_metrics
        embedding_out = _EmbeddingMetricsOut(
            answer_context_consistency=_AnswerContextConsistencyOut(
                score=em.consistency_score,
                rating=em.consistency_rating,
            ),
            method=em.method,
            encoder_model=em.encoder_model,
        )

    observations_out = [
        _ObservationOut(type=o.type, text=o.text)
        for o in result.observations
    ]

    ts = datetime.now(timezone.utc).replace(tzinfo=None).isoformat() + "Z"

    metadata_out = _MetadataOut(
        evaluation_time_sec=elapsed,
        timestamp=ts,
        judge_model=result.metadata.judge_model,
        context_provided=result.metadata.context_provided,
        ground_truth_provided=result.metadata.ground_truth_provided,
    )

    return EvaluationResponse(
        answer_scores=answer_out,
        overall_score=result.answer_scores.weighted_total,
        overall_rating=result.answer_scores.overall_rating,
        retrieval_scores=retrieval_out,
        embedding_metrics=embedding_out,
        observations=observations_out,
        metadata=metadata_out,
    )


# ---------------------------------------------------------------------------
# Routers and application
# ---------------------------------------------------------------------------


pulse_evals_router = APIRouter(prefix=API_PREFIX)


@asynccontextmanager
async def lifespan(app: FastAPI):
    print(f"[PulseEvals] Starting evaluation service on port 6005 (routes under {API_PREFIX})...")

    try:
        from config_loader import get_embeddings_config
        from embedding_consistency import warm_embeddings_if_configured

        emb = get_embeddings_config()
        enabled = emb.get("enabled", True)
        warmup_on = emb.get("warmup_on_startup", True)
        async_warm = emb.get("warmup_async", True)

        if enabled and warmup_on:

            def _warm_embeddings() -> None:
                try:
                    warm_embeddings_if_configured()
                except Exception as exc:
                    logger.warning("Embedding warmup failed: %s", exc)

            if async_warm:
                threading.Thread(target=_warm_embeddings, daemon=True).start()
                logger.info("Embedding warmup scheduled (async thread)")
            else:
                _warm_embeddings()
                logger.info("Embedding warmup completed (sync, blocking startup)")
        else:
            logger.info(
                "Embedding startup warmup skipped (enabled=%s warmup_on_startup=%s)",
                enabled,
                warmup_on,
            )
    except Exception as exc:
        logger.warning("Could not apply embedding startup config: %s", exc)

    yield
    print("[PulseEvals] Shutting down evaluation service...")


app = FastAPI(
    title="PulseEvals API",
    description=(
        "Standalone evaluation API for the QiBa/Pulse Knowledge Fabric.\n\n"
        "Scores AI-generated answers using a single LLM judge call across five quality "
        "dimensions (faithfulness, relevancy, coherence, completeness, conciseness) with "
        "required 6-8 word explanations.\n\n"
        "When both `context` and `ground_truth` are supplied, a second call computes "
        "retrieval quality metrics (context_precision, context_recall).\n\n"
        "With non-empty `context`, an offline encoder may compute `embedding_metrics` "
        "(answer–context consistency) using the same local model stack as the hybrid retriever.\n\n"
        "Called by the QiBaKnowledgeFabricTestPanel and by agents directly."
    ),
    version=SERVICE_VERSION,
    lifespan=lifespan,
)


@pulse_evals_router.get("/health", response_model=HealthResponse, tags=["Pulse Evals"])
async def health_check(
    preflight: Annotated[
        bool,
        Query(
            description=(
                "If true and embeddings.enabled, load the encoder now (deployment preflight) "
                "and report embeddings_ready. Default health remains fast without loading."
            ),
        ),
    ] = False,
):
    """
    Liveness/health. Use **`?preflight=1`** after deploy to load the offline encoder and confirm
    **`embeddings_ready: true`** before traffic that needs `embedding_metrics`.
    """
    from config_loader import get_embeddings_config
    from embedding_consistency import embeddings_model_ready, ensure_embeddings_loaded

    emb_cfg = get_embeddings_config()
    enabled = bool(emb_cfg.get("enabled", True))
    warmup_on = bool(emb_cfg.get("warmup_on_startup", True))
    warmup_async = bool(emb_cfg.get("warmup_async", True))

    ready: Optional[bool] = None
    if enabled:
        if preflight:
            ready = ensure_embeddings_loaded()
        else:
            ready = embeddings_model_ready()

    ts = datetime.now(timezone.utc).replace(tzinfo=None).isoformat() + "Z"
    return HealthResponse(
        status="healthy",
        service="PulseEvals",
        version=SERVICE_VERSION,
        timestamp=ts,
        embeddings_enabled=enabled,
        embeddings_ready=ready,
        embeddings_warmup_on_startup=warmup_on if enabled else None,
        embeddings_warmup_async=warmup_async if enabled else None,
    )


@pulse_evals_router.post(
    "/evaluate",
    response_model=EvaluationResponse,
    tags=["Pulse Evals"],
    openapi_extra={
        "requestBody": {
            "content": {
                "application/json": {
                    "examples": {
                        "mode_c": {
                            "summary": "Mode C — RAG with golden answer",
                            "value": {
                                "query": "What SWIFT code is used for tolerance percentage?",
                                "response": (
                                    "The SWIFT code MT798 is used for tolerance "
                                    "percentage in trade finance."
                                ),
                                "context": [
                                    "MT798 is the SWIFT message type for trade finance sub-messages...",
                                    "Tolerance percentage defines the allowable variance in LC amounts...",
                                ],
                                "ground_truth": "SWIFT code MT798 is used for tolerance percentage.",
                            },
                        },
                        "mode_a": {
                            "summary": "Mode A — agent-only (no context)",
                            "value": {
                                "query": "Explain the KYC onboarding steps for corporate clients.",
                                "response": (
                                    "Corporate KYC involves identity verification, "
                                    "beneficial ownership disclosure..."
                                ),
                                "context": [],
                                "ground_truth": None,
                            },
                        },
                    }
                }
            }
        }
    },
)
async def evaluate(
    request: EvaluationRequest,
    authorization: Annotated[
        Optional[str],
        Header(
            description=(
                "Bearer JWT (or LiteLLM API key) forwarded to LiteLLM for judge calls. "
                "Preferred over PULSE_EVALS_LITELLM_TOKEN / LITELLM_API_KEY."
            )
        ),
    ] = None,
):
    """
    Evaluate a query-response pair.

    The evaluation mode is determined by what fields are supplied:
    - **Mode A** (agent-only): query + response → answer quality scores only
    - **Mode B** (RAG): query + response + context → answer quality scores only
    - **Mode C** (RAG + golden): query + response + context + ground_truth →
      answer quality scores + retrieval scores

    Returns HTTP 503 if the judge LLM is unavailable or returns unparseable output.
    No fake or fallback scores are ever returned.
    """
    start = time.time()
    litellm_token = _bearer_token_from_authorization(authorization)

    try:
        gateway_request = GatewayRequest(
            query=request.query,
            top_k_semantic=len(request.context),
            top_k_graph=0,
        )
        gateway_response = GatewayResponse(
            answer=request.response,
            context=RetrievedContext(chunks=request.context, paths=[]),
        )

        result = EvaluateAndCalculateScores(
            gateway_request=gateway_request,
            gateway_response=gateway_response,
            ground_truth=request.ground_truth,
            token=litellm_token,
        )

        elapsed = round(time.time() - start, 2)
        return _build_response(result, elapsed)

    except RuntimeError as exc:
        logger.error("Evaluation failed: %s", exc)
        raise ApplicationException(ErrorCode.SERVICE_UNAVAILABLE, str(exc))
    except Exception as exc:
        import traceback

        logger.error("Unexpected evaluation error: %s\n%s", exc, traceback.format_exc())
        raise ApplicationException(ErrorCode.INTERNAL_SERVER_ERROR, "Internal evaluation error")


@pulse_evals_router.get("/metrics", tags=["Pulse Evals"])
async def metrics():
    """Prometheus-compatible metrics endpoint (placeholder)."""
    return Response(
        content="# PulseEvals Metrics\n# No metrics collected yet\n",
        media_type="text/plain",
    )


@pulse_evals_router.get("/", tags=["Pulse Evals"])
async def pulse_evals_root():
    """Service info under the public API prefix."""
    return {
        "service": "PulseEvals",
        "version": SERVICE_VERSION,
        "description": "Standalone evaluation API for QiBa/Pulse Knowledge Fabric",
        "docs": "/docs",
        "health": f"{API_PREFIX}/health",
        "evaluate": f"{API_PREFIX}/evaluate (POST)",
        "metrics": f"{API_PREFIX}/metrics",
    }


app.include_router(pulse_evals_router)


@app.get("/", tags=["Pulse Evals"])
async def root():
    """Root: points clients to the versioned API prefix."""
    return {
        "service": "PulseEvals",
        "version": SERVICE_VERSION,
        "message": f"Use paths under {API_PREFIX}/ (e.g. POST {API_PREFIX}/evaluate).",
        "docs": "/docs",
        "pulse_evals": API_PREFIX + "/",
    }


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=6005)
