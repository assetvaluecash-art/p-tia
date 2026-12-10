"""
Data models for PulseEvals.

Defines request/response structures for the evaluation pipeline.
"""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class GatewayRequest:
    """
    Input request to the RAG pipeline.

    Attributes:
        query:           The user's question.
        domain:          Detected or specified banking domain.
        top_k_semantic:  Number of semantic chunks requested.
        top_k_graph:     Number of graph paths requested.
    """
    query: str
    domain: str | None = None
    top_k_semantic: int = 5
    top_k_graph: int = 5


@dataclass
class RetrievedContext:
    """
    Context retrieved from the RAG pipeline.

    Attributes:
        chunks:     List of semantic text chunks shown to the model.
        paths:      List of graph relationship strings shown to the model.
        raw_prompt: The full prompt sent to the LLM (optional, for audit).
    """
    chunks: list[str] = field(default_factory=list)
    paths: list[str] = field(default_factory=list)
    raw_prompt: str = ""


@dataclass
class GatewayResponse:
    """
    Response from the RAG pipeline.

    Attributes:
        answer:      The LLM-generated answer.
        context:     Retrieved context used for the answer.
        model:       LLM model that produced the answer.
        temperature: Temperature used.
        top_p:       Top-p used.
    """
    answer: str
    context: RetrievedContext
    model: str = ""
    temperature: float = 0.7
    top_p: float = 0.9


# ---------------------------------------------------------------------------
# Answer scoring models (LLM judge output)
# ---------------------------------------------------------------------------

@dataclass
class DimensionScore:
    """
    Score for a single answer quality dimension.

    Attributes:
        dimension:   Name of the dimension (e.g. "faithfulness").
        score:       Numeric score in [0, 1].
        rating:      "high", "medium", or "low".
        explanation: Required 6–8 word explanation (good or bad).
    """
    dimension: str
    score: float
    rating: str          # "high" | "medium" | "low"
    explanation: str = ""


@dataclass
class AnswerScoresResult:
    """
    Aggregated answer quality scores from the LLM judge.

    Attributes:
        scores:         One DimensionScore per answer_dimension.
        weighted_total: Config-weighted average across all dimensions.
        overall_rating: "high", "medium", or "low".
    """
    scores: list[DimensionScore] = field(default_factory=list)
    weighted_total: float = 0.0
    overall_rating: str = ""


# ---------------------------------------------------------------------------
# Retrieval scoring models (only when context + ground_truth are supplied)
# ---------------------------------------------------------------------------

@dataclass
class RetrievalScoresResult:
    """
    Retrieval quality scores.

    Only produced when both context and ground_truth are provided.

    Attributes:
        context_precision: Fraction of retrieved contexts that are relevant.
        context_recall:    Fraction of required information that was retrieved.
        precision_rating:  Rating band for context_precision.
        recall_rating:     Rating band for context_recall.
    """
    context_precision: float | None = None
    context_recall: float | None = None
    precision_rating: str = ""
    recall_rating: str = ""


# ---------------------------------------------------------------------------
# Embedding-based metrics (optional; no LLM, deterministic)
# ---------------------------------------------------------------------------

@dataclass
class EmbeddingMetricsResult:
    """
    Embedding-based answer–context consistency (flagship non-LLM metric).

    Only produced when context is provided. One score: how semantically
    aligned the answer is with the retrieved context (cosine similarity).

    Attributes:
        consistency_score: Mean cosine similarity of answer to context chunks [0, 1].
        consistency_rating: "high", "medium", or "low".
        method: How the score was derived (API / audit).
        encoder_model: Human-readable encoder id or local path hint.
    """
    consistency_score: float
    consistency_rating: str
    method: str = "mean_cosine_l2_normalized"
    encoder_model: str = ""


# ---------------------------------------------------------------------------
# Observations and metadata
# ---------------------------------------------------------------------------

@dataclass
class Observation:
    """
    A human-readable observation from the evaluation.

    Attributes:
        type: "strength", "note", "warning", or "tip".
        text: Description of the observation.
    """
    type: str
    text: str


@dataclass
class EvalMetadata:
    """
    Metadata about the evaluation run.

    Attributes:
        judge_model:          Model used for LLM judging.
        answer_model:         Model that generated the answer being evaluated.
        eval_time_sec:        Total wall-clock evaluation time.
        context_provided:     Whether context chunks were supplied by caller.
        ground_truth_provided: Whether a ground_truth reference was supplied.
        chunks_evaluated:     Number of context chunks in the input.
        paths_evaluated:      Number of graph paths in the input.
    """
    judge_model: str = ""
    answer_model: str = ""
    eval_time_sec: float = 0.0
    context_provided: bool = False
    ground_truth_provided: bool = False
    chunks_evaluated: int = 0
    paths_evaluated: int = 0


# ---------------------------------------------------------------------------
# Top-level evaluation result
# ---------------------------------------------------------------------------

@dataclass
class EvalResult:
    """
    Complete evaluation result returned by EvaluateAndCalculateScores.

    Attributes:
        answer_scores:    LLM judge scores for all answer dimensions.
        retrieval_scores: Retrieval quality scores (None when not computed).
        embedding_metrics: Optional embedding-based consistency (no LLM).
        observations:     Auto-generated observations and tips.
        metadata:         Evaluation run metadata.
    """
    answer_scores: AnswerScoresResult
    retrieval_scores: RetrievalScoresResult | None = None
    embedding_metrics: EmbeddingMetricsResult | None = None
    observations: list[Observation] = field(default_factory=list)
    metadata: EvalMetadata = field(default_factory=EvalMetadata)

    def to_dict(self) -> dict[str, Any]:
        """Convert to a JSON-serialisable dictionary."""
        def _score_by_dim(name: str) -> dict[str, Any] | None:
            for s in self.answer_scores.scores:
                if s.dimension == name:
                    return {
                        "score": s.score,
                        "rating": s.rating,
                        "explanation": s.explanation,
                    }
            return None

        answer_scores_dict: dict[str, Any] = {}
        for dim in ["faithfulness", "relevancy", "coherence", "completeness", "conciseness"]:
            entry = _score_by_dim(dim)
            if entry is not None:
                answer_scores_dict[dim] = entry

        retrieval_dict: dict[str, Any] | None = None
        if self.retrieval_scores is not None:
            retrieval_dict = {}
            if self.retrieval_scores.context_precision is not None:
                retrieval_dict["context_precision"] = {
                    "score": self.retrieval_scores.context_precision,
                    "rating": self.retrieval_scores.precision_rating,
                }
            if self.retrieval_scores.context_recall is not None:
                retrieval_dict["context_recall"] = {
                    "score": self.retrieval_scores.context_recall,
                    "rating": self.retrieval_scores.recall_rating,
                }

        embedding_dict: dict[str, Any] | None = None
        if self.embedding_metrics is not None:
            embedding_dict = {
                "answer_context_consistency": {
                    "score": self.embedding_metrics.consistency_score,
                    "rating": self.embedding_metrics.consistency_rating,
                },
                "method": self.embedding_metrics.method,
                "encoder_model": self.embedding_metrics.encoder_model,
            }

        return {
            "answer_scores": answer_scores_dict,
            "overall_score": self.answer_scores.weighted_total,
            "overall_rating": self.answer_scores.overall_rating,
            "retrieval_scores": retrieval_dict,
            "embedding_metrics": embedding_dict,
            "observations": [{"type": o.type, "text": o.text} for o in self.observations],
            "metadata": {
                "judge_model": self.metadata.judge_model,
                "answer_model": self.metadata.answer_model,
                "eval_time_sec": self.metadata.eval_time_sec,
                "context_provided": self.metadata.context_provided,
                "ground_truth_provided": self.metadata.ground_truth_provided,
                "chunks_evaluated": self.metadata.chunks_evaluated,
                "paths_evaluated": self.metadata.paths_evaluated,
            },
        }
