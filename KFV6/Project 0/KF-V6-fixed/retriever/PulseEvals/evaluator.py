"""
Main evaluator for PulseEvals.

Orchestrates the LLM judge and (optionally) the retrieval scorer depending
on what the caller supplies:

  Mode A — Agent-only (no context, no ground_truth):
    1 LLM call → answer quality scores (faithfulness = no-fabrication variant)

  Mode B — RAG, no golden answer (context present, no ground_truth):
    1 LLM call → answer quality scores (faithfulness = grounded-in-context)

  Mode C — RAG with golden answer (context + ground_truth both present):
    2 LLM calls → answer quality scores + retrieval scores (precision/recall)

  When context is present, an optional embedding-based answer–context consistency
  score is computed (no LLM) using the offline hybrid-retriever EmbeddingsClient
  when embeddings.enabled and a local model path resolve.
"""

import logging
import time
from pathlib import Path

from config_loader import get_judge_config, get_logging_config, get_score_thresholds
from llm_judge import evaluate_answer_quality
from retrieval_scorer import evaluate_retrieval_quality
from models import (
    GatewayRequest,
    GatewayResponse,
    EvalResult,
    EvalMetadata,
    Observation,
    AnswerScoresResult,
)

try:
    from embedding_consistency import compute_answer_context_consistency
except ImportError:
    compute_answer_context_consistency = None

# ---------------------------------------------------------------------------
# Logging setup
# ---------------------------------------------------------------------------

def _setup_logging() -> logging.Logger:
    log_cfg = get_logging_config()
    level = getattr(logging, log_cfg.get("level", "INFO").upper(), logging.INFO)
    log_dir = Path(__file__).parent / log_cfg.get("log_dir", "pulse_evals/logs")
    log_dir.mkdir(parents=True, exist_ok=True)

    logger = logging.getLogger("pulse_evals")
    if not logger.handlers:
        fmt = logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
        fh = logging.FileHandler(log_dir / "pulse_evals.log", encoding="utf-8")
        fh.setFormatter(fmt)
        sh = logging.StreamHandler()
        sh.setFormatter(fmt)
        logger.addHandler(fh)
        logger.addHandler(sh)
    logger.setLevel(level)
    return logger


logger = _setup_logging()


# ---------------------------------------------------------------------------
# Observation generator
# ---------------------------------------------------------------------------

def _generate_observations(
    answer_scores: AnswerScoresResult,
    context_provided: bool,
    ground_truth_provided: bool,
    context_count: int,
) -> list[Observation]:
    """Generate human-readable observations from answer quality scores."""
    observations: list[Observation] = []

    def _score(dim: str) -> float:
        for s in answer_scores.scores:
            if s.dimension == dim:
                return s.score
        return 0.5

    faith = _score("faithfulness")
    rel = _score("relevancy")
    comp = _score("completeness")

    if faith >= 0.8:
        if context_provided:
            observations.append(Observation("strength", "Answer is well-grounded in retrieved context"))
        else:
            observations.append(Observation("strength", "Answer shows no signs of fabrication"))
    elif faith < 0.5:
        if context_provided:
            observations.append(Observation("warning", "Answer may contain claims not supported by context"))
        else:
            observations.append(Observation("warning", "Answer may contain inconsistencies or fabricated details"))

    if rel >= 0.8:
        observations.append(Observation("strength", "Response directly addresses the user's question"))
    elif rel < 0.5:
        observations.append(Observation("warning", "Response may not fully address the question asked"))

    if comp < 0.6:
        observations.append(Observation("note", "Consider expanding on additional aspects from the question"))

    if context_provided and context_count > 0:
        observations.append(Observation("tip", f"Evaluation based on {context_count} context chunk(s)"))

    if not ground_truth_provided:
        if context_provided:
            observations.append(Observation("tip", "Supply ground_truth to enable retrieval precision/recall scoring"))
        else:
            observations.append(
                Observation(
                    "tip",
                    "Mode A (no context): answer-quality LLM-as-judge scores only; "
                    "retrieval_scores remain null",
                )
            )

    return observations


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def EvaluateAndCalculateScores(
    gateway_request: GatewayRequest,
    gateway_response: GatewayResponse,
    ground_truth: str | None = None,
    token: str | None = None,
) -> EvalResult:
    """
    Evaluate a query-response pair and return complete scoring results.

    Automatically selects the evaluation mode based on what is supplied:
      - Mode A: no context, no ground_truth → answer quality only
      - Mode B: context present, no ground_truth → answer quality only
      - Mode C: context + ground_truth → answer quality + retrieval scores

    Args:
        gateway_request:  Original request (contains query).
        gateway_response: RAG/agent response (contains answer and context).
        ground_truth:     Optional reference answer for retrieval scoring.
        token:            Optional JWT / LiteLLM credential for judge calls.
                          Falls back to PULSE_EVALS_LITELLM_TOKEN / LITELLM_API_KEY.

    Returns:
        EvalResult with answer_scores, optional retrieval_scores,
        observations, and metadata.

    Raises:
        RuntimeError: Propagated from llm_judge if the judge LLM is
                      unavailable or returns an unparseable response.
                      The API layer converts this to HTTP 503.
    """
    start_time = time.time()

    question = gateway_request.query
    answer = gateway_response.answer
    context_chunks = gateway_response.context.chunks
    context_paths = gateway_response.context.paths

    # Combine chunks and graph paths into one context list
    context = context_chunks + context_paths
    context_provided = len(context) > 0
    ground_truth_provided = ground_truth is not None and ground_truth.strip() != ""

    judge_cfg = get_judge_config()
    judge_model = judge_cfg["model"]

    # Determine mode for logging
    if context_provided and ground_truth_provided:
        mode = "C (RAG + golden)"
    elif context_provided:
        mode = "B (RAG, no golden)"
    else:
        mode = "A (agent-only)"

    logger.info("Starting evaluation | mode=%s | query=%s...", mode, question[:60])

    # --- Step 1: Answer quality (always) ---
    answer_scores = evaluate_answer_quality(
        question=question,
        answer=answer,
        context=context,
        token=token,
    )
    logger.info(
        "Answer quality scored | overall=%.3f (%s)",
        answer_scores.weighted_total,
        answer_scores.overall_rating,
    )

    # --- Step 2: Embedding-based consistency (when context present; no LLM) ---
    embedding_metrics = None
    if context_provided and compute_answer_context_consistency is not None:
        try:
            thresholds = get_score_thresholds()
            embedding_metrics = compute_answer_context_consistency(
                answer=answer,
                context=context,
                high_threshold=thresholds.get("high", 0.8),
                medium_threshold=thresholds.get("medium", 0.5),
            )
            if embedding_metrics is not None:
                logger.info(
                    "Embedding consistency | score=%.3f | rating=%s",
                    embedding_metrics.consistency_score,
                    embedding_metrics.consistency_rating,
                )
        except Exception as exc:
            logger.debug("Embedding consistency skipped: %s", exc)
            embedding_metrics = None

    # --- Step 3: Retrieval quality (Mode C only) ---
    retrieval_scores = None
    if context_provided and ground_truth_provided:
        try:
            retrieval_scores = evaluate_retrieval_quality(
                question=question,
                context=context,
                ground_truth=ground_truth,
                token=token,
            )
            logger.info(
                "Retrieval scored | precision=%.3f | recall=%.3f",
                retrieval_scores.context_precision,
                retrieval_scores.context_recall,
            )
        except RuntimeError as exc:
            logger.warning("Retrieval scoring failed (answer scores still returned): %s", exc)
            retrieval_scores = None

    elapsed = round(time.time() - start_time, 2)
    logger.info("Evaluation completed in %.2fs", elapsed)

    observations = _generate_observations(
        answer_scores=answer_scores,
        context_provided=context_provided,
        ground_truth_provided=ground_truth_provided,
        context_count=len(context),
    )

    metadata = EvalMetadata(
        judge_model=judge_model,
        answer_model=gateway_response.model,
        eval_time_sec=elapsed,
        context_provided=context_provided,
        ground_truth_provided=ground_truth_provided,
        chunks_evaluated=len(context_chunks),
        paths_evaluated=len(context_paths),
    )

    return EvalResult(
        answer_scores=answer_scores,
        retrieval_scores=retrieval_scores,
        embedding_metrics=embedding_metrics,
        observations=observations,
        metadata=metadata,
    )
