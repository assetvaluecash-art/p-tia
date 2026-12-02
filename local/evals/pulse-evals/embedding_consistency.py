"""
Embedding-based answer–context consistency for PulseEvals (non-LLM metric).

Uses the same offline EmbeddingsClient as kbfabric-hybrid-retriever (local Arctic
or other encoder on disk). No HuggingFace Hub download at runtime.

If embeddings are disabled in config, the client cannot load, or dependencies
are missing, this module returns None and evaluation continues without
embedding_metrics.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

logger = logging.getLogger("pulse_evals")

# Optional: hybrid-retriever + custom_ml on disk or via PYTHONPATH (not required for LLM-only judges)
_HERE = Path(__file__).resolve().parent
_CANDIDATES = (
    _HERE.parent / "kbfabric-hybrid-retriever",  # if placed beside pulse-evals
    _HERE.parents[2] / "QiBa-Python-ADO" / "kbfabric-hybrid-retriever",  # sibling Downloads tree
)
for _HYBRID_ROOT in _CANDIDATES:
    _CUSTOM_ML = _HYBRID_ROOT / "custom_ml"
    if _HYBRID_ROOT.is_dir() and str(_HYBRID_ROOT) not in sys.path:
        sys.path.insert(0, str(_HYBRID_ROOT))
    if _CUSTOM_ML.is_dir() and str(_CUSTOM_ML) not in sys.path:
        sys.path.insert(0, str(_CUSTOM_ML))
        break

_client = None
_client_failed = False


def _get_embeddings_client():
    """Lazy singleton EmbeddingsClient from hybrid-retriever, or None."""
    global _client, _client_failed

    if _client_failed:
        return None
    if _client is not None:
        return _client

    try:
        from config_loader import build_embeddings_client_config, get_embeddings_config

        emb_cfg = get_embeddings_config()
        if not emb_cfg.get("enabled", True):
            logger.info("Embeddings metric disabled via config (embeddings.enabled=false)")
            return None

        from custom_ml.embeddings.embeddings_client import EmbeddingsClient

        cfg = build_embeddings_client_config()
        _client = EmbeddingsClient(cfg)
        _client.load_model()
        return _client
    except Exception as e:
        logger.warning("Embeddings client unavailable (embedding_metrics skipped): %s", e)
        _client_failed = True
        _client = None
        try:
            import custom_ml.embeddings.embeddings_client as _emb_mod

            EC = getattr(_emb_mod, "EmbeddingsClient", None)
            if EC is not None:
                with EC._lock:
                    EC._instance = None
        except Exception:
            pass
        return None


def warm_embeddings_if_configured() -> None:
    """Load encoder when embeddings.enabled (used from startup warmup or preflight)."""
    try:
        from config_loader import get_embeddings_config

        if not get_embeddings_config().get("enabled", True):
            return
        c = _get_embeddings_client()
        if c is not None:
            logger.info("Embeddings model warmed for PulseEvals")
    except Exception as e:
        logger.debug("Embedding warmup skipped: %s", e)


def embeddings_model_ready() -> bool:
    """True if the encoder is loaded in this process (no I/O)."""
    return _client is not None


def ensure_embeddings_loaded() -> bool:
    """
    Load the encoder if enabled and not already failed. Use for GET .../health?preflight=1.

    Returns:
        True if a client is ready after this call; False if disabled, failed, or unavailable.
    """
    try:
        from config_loader import get_embeddings_config

        if not get_embeddings_config().get("enabled", True):
            return False
        return _get_embeddings_client() is not None
    except Exception as e:
        logger.debug("ensure_embeddings_loaded: %s", e)
        return False


def _cosine_similarity_normalized(a: list[float], b: list[float]) -> float:
    """Dot product for L2-normalized vectors → cosine in [-1, 1]."""
    if not a or not b or len(a) != len(b):
        return 0.0
    return float(sum(x * y for x, y in zip(a, b)))


def _score_to_rating(score: float, high: float = 0.8, medium: float = 0.5) -> str:
    if score >= high:
        return "high"
    if score >= medium:
        return "medium"
    return "low"


def compute_answer_context_consistency(
    answer: str,
    context: list[str],
    high_threshold: float = 0.8,
    medium_threshold: float = 0.5,
) -> "EmbeddingMetricsResult | None":
    """
    Mean cosine similarity of answer embedding to each context chunk (L2-normalized
    vectors from EmbeddingsClient). Mapped from [-1, 1] to [0, 1] for rating bands.
    """
    from models import EmbeddingMetricsResult

    from config_loader import get_embeddings_config

    if not get_embeddings_config().get("enabled", True):
        return None

    if not context or not answer or not answer.strip():
        return None

    client = _get_embeddings_client()
    if client is None:
        return None

    # Non-empty context strings only
    ctx_clean = [c.strip() for c in context if c and str(c).strip()]
    if not ctx_clean:
        return None

    try:
        texts = [answer.strip()] + ctx_clean
        vectors = client.encode(texts)
        if len(vectors) < 2:
            return None
        ans_vec = vectors[0]
        chunk_vecs = vectors[1:]
        sims = [_cosine_similarity_normalized(ans_vec, cv) for cv in chunk_vecs]
        mean_cos = sum(sims) / len(sims) if sims else 0.0
        consistency_score = round(max(0.0, min(1.0, (mean_cos + 1.0) / 2.0)), 3)
        consistency_rating = _score_to_rating(consistency_score, high_threshold, medium_threshold)

        stats = client.get_load_stats()
        path_hint = stats.get("model_path") or ""
        enc_name = Path(str(path_hint)).name if path_hint else (
            get_embeddings_config().get("model_name") or "local_encoder"
        )

        return EmbeddingMetricsResult(
            consistency_score=consistency_score,
            consistency_rating=consistency_rating,
            method="mean_cosine_l2_normalized",
            encoder_model=str(enc_name),
        )
    except Exception as e:
        logger.warning("Embedding consistency computation failed: %s", e)
        return None
