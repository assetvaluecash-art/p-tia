"""
Configuration loader for PulseEvals.

Judge LLM settings come from environment (``.env`` / ``.env.test``).
Rubric dimensions, logging, and embeddings still load from pulse_evals.yaml.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml

_config_cache: dict[str, Any] | None = None


def _env_str(key: str) -> str:
    return (os.getenv(key) or "").strip().strip('"').strip("'")


def _require_env(key: str) -> str:
    value = _env_str(key)
    if not value:
        raise RuntimeError(
            f"Missing required env var: {key}. "
            "Set it in the QiBa .env / .env.test (PulseEvals judge / LiteLLM block)."
        )
    return value


def get_config() -> dict[str, Any]:
    """Load and return the PulseEvals YAML configuration (non-LLM settings)."""
    global _config_cache

    if _config_cache is not None:
        return _config_cache

    module_dir = Path(__file__).parent
    config_path = module_dir / "config" / "pulse_evals.yaml"

    if not config_path.exists():
        raise FileNotFoundError(f"Configuration file not found: {config_path}")

    with open(config_path, "r", encoding="utf-8") as f:
        _config_cache = yaml.safe_load(f) or {}

    return _config_cache


def get_judge_config() -> dict[str, Any]:
    """
    Judge LLM settings from environment only (no YAML / in-code defaults).

    Required:
      PULSE_EVALS_JUDGE_MODEL              e.g. OLLAMA_DEEPSEEK
      PULSE_EVALS_JUDGE_TEMPERATURE
      PULSE_EVALS_JUDGE_MAX_TOKENS
      PULSE_EVALS_JUDGE_RETRIEVAL_MAX_TOKENS
      PULSE_EVALS_JUDGE_INPUT_TOKEN_LIMIT
      PULSE_EVALS_JUDGE_MAX_ATTEMPTS

    Optional:
      PULSE_EVALS_LITELLM_TOKEN   — JWT for LiteLLM; else LITELLM_API_KEY is used
    """
    return {
        "model": _require_env("PULSE_EVALS_JUDGE_MODEL"),
        "temperature": float(_require_env("PULSE_EVALS_JUDGE_TEMPERATURE")),
        "max_tokens": int(_require_env("PULSE_EVALS_JUDGE_MAX_TOKENS")),
        "retrieval_max_tokens": int(
            _require_env("PULSE_EVALS_JUDGE_RETRIEVAL_MAX_TOKENS")
        ),
        "input_token_limit": int(_require_env("PULSE_EVALS_JUDGE_INPUT_TOKEN_LIMIT")),
        "max_attempts": int(_require_env("PULSE_EVALS_JUDGE_MAX_ATTEMPTS")),
        "token": _env_str("PULSE_EVALS_LITELLM_TOKEN") or None,
    }


def get_answer_dimensions() -> list[dict[str, Any]]:
    """Get answer dimension definitions: list of {name, weight, description}."""
    return get_config().get("answer_dimensions", [])


def get_dimension_weights() -> dict[str, float]:
    """Get dimension weights keyed by dimension name."""
    return {d["name"]: d["weight"] for d in get_answer_dimensions()}


def get_retrieval_metrics() -> list[str]:
    """Get retrieval metric names (e.g. ['context_precision', 'context_recall'])."""
    return get_config().get("retrieval_metrics", [])


def get_score_thresholds() -> dict[str, float]:
    """Score → rating bands from environment."""
    return {
        "high": float(_require_env("PULSE_EVALS_SCORE_THRESHOLD_HIGH")),
        "medium": float(_require_env("PULSE_EVALS_SCORE_THRESHOLD_MEDIUM")),
    }


def get_logging_config() -> dict[str, Any]:
    """Get logging configuration (level, log_dir)."""
    return get_config().get("logging", {"level": "INFO", "log_dir": "pulse_evals/logs"})


def _kbfabric_root() -> Path:
    """Parent of PulseEvals package directory (hybrid-retriever project root)."""
    return Path(__file__).resolve().parent.parent


def get_embeddings_config() -> dict[str, Any]:
    """
    Embeddings block for offline Arctic / local encoder (same stack as hybrid-retriever).

    Keys: enabled, local_model_path (relative paths resolved from repo root), model_name,
    device, batch_size, max_length, dimension.
    """
    return get_config().get(
        "embeddings",
        {
            "enabled": True,
            "local_model_path": "",
            "model_name": "Snowflake/snowflake-arctic-embed-l-v2.0",
            "device": "cpu",
            "batch_size": 8,
            "max_length": 512,
            "dimension": 1024,
            "warmup_on_startup": True,
            "warmup_async": True,
        },
    )


def resolve_embeddings_local_model_path(raw: str) -> str:
    """Expand optional repo-relative local_model_path to an absolute path."""
    if not raw or not str(raw).strip():
        return ""
    p = Path(raw.strip())
    if p.is_absolute():
        return str(p.resolve())
    return str((_kbfabric_root() / p).resolve())


def build_embeddings_client_config() -> dict[str, Any]:
    """
    Build the dict expected by hybrid-retriever EmbeddingsClient (__init__ config).

    Merges embeddings.* under top-level key 'embeddings' for the client.
    """
    emb = dict(get_embeddings_config())
    raw_path = emb.get("local_model_path") or ""
    resolved = resolve_embeddings_local_model_path(str(raw_path)) if raw_path else ""
    if resolved:
        emb["local_model_path"] = resolved
    return {"embeddings": emb}
