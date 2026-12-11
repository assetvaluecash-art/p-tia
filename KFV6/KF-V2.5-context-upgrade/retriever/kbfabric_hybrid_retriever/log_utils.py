"""
Shared logging utilities for the kbfabric hybrid retriever service.

Provides a consistent logger factory (matching the format already used by the
``custom_ml`` embeddings/reranker clients), a debug-logging gate driven by the
``RETRIEVAL_DEBUG_LOGS`` env var, and small helpers for safe/truncated logging.

None of these helpers affect retrieval behavior — they exist purely for
structured, greppable server-side observability.
"""

from __future__ import annotations

import json
import logging
import os
import sys
import time
import uuid
from typing import Any

_LOG_FORMAT = "[%(asctime)s] [%(levelname)s] [%(name)s] %(message)s"
_DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

# Keys whose values must never be logged verbatim. Matched case-insensitively
# as a substring of the key name.
_SECRET_KEY_HINTS = (
    "password", "passwd", "secret", "token", "api_key", "apikey",
    "authorization", "auth", "credential", "bearer",
)
_REDACTED = "***REDACTED***"


def get_retriever_logger(name: str) -> logging.Logger:
    """Return a configured stdout logger.

    Mirrors the format used by ``EmbeddingsClient`` / ``RerankerClient`` so all
    service logs look uniform. Honors the ``LOG_LEVEL`` env var (default INFO)
    and is idempotent — it will not attach a second handler if one exists.
    """
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter(_LOG_FORMAT, datefmt=_DATE_FORMAT))
        logger.addHandler(handler)
    # Always emit in-depth retrieval logs: force this logger to DEBUG regardless
    # of LOG_LEVEL or the RETRIEVAL_DEBUG_LOGS flag, and independent of any global
    # logging config the host process (e.g. PULSE_Backend) applies. The verbose
    # per-chunk / per-path / per-score lines stay at DEBUG level so PULSE_Backend's
    # INFO root handler won't double-print them — you see each detail line once.
    logger.setLevel(logging.DEBUG)
    return logger


def is_debug_logging_enabled() -> bool:
    """True unless ``RETRIEVAL_DEBUG_LOGS`` is explicitly set to ``false``.

    Verbose per-chunk / per-path / per-score logs are ON by default. To disable
    them, set ``RETRIEVAL_DEBUG_LOGS=false`` (case-insensitive).
    """
    return os.getenv("RETRIEVAL_DEBUG_LOGS", "true").strip().lower() != "false"


def truncate_for_log(text: str | None, max_length: int = 500) -> str:
    """Return ``text`` truncated to ``max_length`` chars, ``None``-safe."""
    if text is None:
        return ""
    text = str(text)
    if len(text) > max_length:
        return text[:max_length] + "...[truncated]"
    return text


def estimate_tokens(text: str | None) -> int:
    """Rough token-count heuristic (no tokenizer): ``words * 1.3``."""
    if not text:
        return 0
    return int(len(str(text).split()) * 1.3)


def generate_request_id() -> str:
    """Return a short 8-char uppercase hex request id, e.g. ``"A3F7C219"``."""
    return uuid.uuid4().hex[:8].upper()


def redact_secrets(value: Any) -> Any:
    """Recursively redact values whose key name looks like a secret.

    Walks dicts/lists; any dict key containing a hint from ``_SECRET_KEY_HINTS``
    (case-insensitive substring match) has its value replaced with
    ``***REDACTED***``. Non-container values are returned unchanged.
    """
    if isinstance(value, dict):
        redacted: dict[Any, Any] = {}
        for key, val in value.items():
            if any(hint in str(key).lower() for hint in _SECRET_KEY_HINTS):
                redacted[key] = _REDACTED
            else:
                redacted[key] = redact_secrets(val)
        return redacted
    if isinstance(value, (list, tuple)):
        return [redact_secrets(item) for item in value]
    return value


def summarize_vectors(arguments: dict[str, Any]) -> dict[str, Any]:
    """Replace large numeric vectors with a compact ``<vector dim=N>`` summary.

    Embedding vectors (e.g. 1024 floats) would otherwise dominate the log line.
    A value is treated as a vector when it is a list/tuple longer than 16 whose
    leading elements are all numbers.
    """
    out: dict[str, Any] = {}
    for key, val in arguments.items():
        if (
            isinstance(val, (list, tuple))
            and len(val) > 16
            and all(isinstance(x, (int, float)) for x in val[:4])
        ):
            out[key] = f"<vector dim={len(val)}>"
        else:
            out[key] = val
    return out


def build_retrieval_query_record(
    *,
    provider: str,
    operation: str,
    query: str,
    arguments: dict[str, Any],
    source_function: str,
    request_id: str = "",
) -> dict[str, Any]:
    """Build the structured ``retrieval_query`` record (vectors summarized,
    secrets redacted). Separated from emission so it is easy to unit-test."""
    record: dict[str, Any] = {
        "type": "retrieval_query",
        "provider": provider,
        "operation": operation,
        "query": query,
        "arguments": redact_secrets(summarize_vectors(arguments)),
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "source_function": source_function,
    }
    if request_id:
        record["request_id"] = request_id
    return record


def log_retrieval_query(
    logger: logging.Logger,
    *,
    provider: str,
    operation: str,
    query: str,
    arguments: dict[str, Any],
    source_function: str,
    request_id: str = "",
    level: int = logging.DEBUG,
) -> None:
    """Emit a single structured ``retrieval_query`` record before a DB call.

    ``provider`` is ``"weaviate"`` or ``"neo4j"``; ``query`` is the Cypher
    string (Neo4j) or a human-facing target/description (Weaviate). Vectors are
    summarized and secret-looking values redacted before emission.
    """
    record = build_retrieval_query_record(
        provider=provider,
        operation=operation,
        query=query,
        arguments=arguments,
        source_function=source_function,
        request_id=request_id,
    )
    logger.log(
        level,
        "[retriever] event=retrieval_query %s",
        json.dumps(record, default=str),
    )
