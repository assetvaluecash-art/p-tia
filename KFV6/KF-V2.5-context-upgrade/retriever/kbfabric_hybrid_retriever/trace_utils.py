"""
Structured trace logging for the hybrid retrieval pipeline.

Detailed retrieval trace logs are enabled by default at INFO level on the
``retrieval.trace`` logger. Limit per-stage list sizes with::

    export RETRIEVAL_TRACE_TOP_N=25
"""

from __future__ import annotations

import json
import logging
import math
import os
import sys
from typing import Any

_LOG_FORMAT = "[%(asctime)s] [%(levelname)s] [%(name)s] %(message)s"
_DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

TRACE_TOP_N = int(os.getenv("RETRIEVAL_TRACE_TOP_N", "25"))


def _ensure_trace_logger() -> logging.Logger:
    """Configure the retrieval trace logger (idempotent)."""
    trace_logger = logging.getLogger("retrieval.trace")
    if not trace_logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter(_LOG_FORMAT, datefmt=_DATE_FORMAT))
        trace_logger.addHandler(handler)
    trace_logger.setLevel(logging.INFO)
    trace_logger.propagate = False
    return trace_logger


logger = _ensure_trace_logger()


def trace_log(trace_id: str, stage: str, payload: dict) -> None:
    logger.info(
        "[retrieval-trace] trace_id=%s stage=%s payload=%s",
        trace_id,
        stage,
        json.dumps(payload, default=str, ensure_ascii=False, indent=2),
    )


def _short_text(value: Any, max_len: int = 500) -> str | None:
    if value is None:
        return None
    value = str(value)
    return value if len(value) <= max_len else value[:max_len] + "...<truncated>"


def _vec_stats(vec: Any) -> dict[str, Any] | None:
    if vec is None:
        return None
    values = list(vec)
    norm = math.sqrt(sum(float(x) * float(x) for x in values)) if values else 0
    return {
        "dim": len(values),
        "norm": norm,
        "min": min(values) if values else None,
        "max": max(values) if values else None,
        "head_8": values[:8],
    }


def _round(value: Any, digits: int = 6) -> Any:
    try:
        return round(float(value), digits)
    except Exception:
        return value


def _get(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _chunk_title(chunk: Any) -> str:
    title = _get(chunk, "source_file") or _get(chunk, "kg_node_type")
    if title:
        return str(title)
    masked = _get(chunk, "masked_text")
    if masked:
        return str(masked)[:80]
    return ""


def _chunk_uuid(chunk: Any) -> str:
    return str(_get(chunk, "_weaviate_id") or _get(chunk, "uuid") or "")


def _chunk_category(chunk: Any) -> str:
    return str(_get(chunk, "block_category") or _get(chunk, "category") or "")


def _node_display_name(node: Any) -> str:
    """Prefer enriched display name, then description-aware fallbacks."""
    if isinstance(node, dict):
        name = (
            node.get("name")
            or node.get("name_display")
            or node.get("canonical_name")
            or node.get("title")
            or node.get("id")
        )
        description = (node.get("description") or "").strip()
        canonical = (
            node.get("canonical_name")
            or node.get("name_display")
            or node.get("title")
            or node.get("id")
            or ""
        )
        if description and name and str(name).strip() == str(canonical).strip():
            if description.lower().startswith(str(canonical).strip().lower()):
                return str(description)
            return f"{canonical} : {description}"
        return str(name) if name is not None else ""
    name = _get(node, "name") or _get(node, "title") or _get(node, "id")
    return str(name) if name is not None else ""


def _path_node_names(path: Any) -> list[str]:
    node_chain = _get(path, "_node_chain")
    if not node_chain:
        return []
    return [_node_display_name(node) for node in node_chain]


def _path_relationship_types(path: Any) -> list[str]:
    rel_chain = _get(path, "_rel_chain")
    if not rel_chain:
        return []
    return [str(r) for r in rel_chain]


def _raw_path_natural(path: Any) -> str:
    symbolic = _get(path, "chain_symbolic")
    if symbolic:
        return str(symbolic)
    node_names = _path_node_names(path)
    rel_types = _path_relationship_types(path)
    if not node_names:
        return ""
    parts: list[str] = []
    for i, name in enumerate(node_names):
        parts.append(name)
        if i < len(rel_types):
            parts.append(f"-[{rel_types[i]}]->")
    return " ".join(parts)


def _path_id(path: Any, index: int | None = None) -> str:
    symbolic = _get(path, "chain_symbolic")
    if symbolic:
        return str(symbolic)[:120]
    if index is not None:
        return f"path_{index + 1}"
    return _raw_path_natural(path)[:120]


def _category_match_label(
    category: str,
    primary_categories: set[str] | list[str],
    secondary_categories: set[str] | list[str],
) -> str:
    primary = set(primary_categories or [])
    secondary = set(secondary_categories or [])
    if primary:
        if category in primary:
            return "primary"
        if category in secondary:
            return "secondary"
        return "other"
    return "secondary"


def _weaviate_boost_multiplier(
    category: str,
    primary_categories: set[str] | list[str],
    secondary_categories: set[str] | list[str],
) -> float:
    primary = set(primary_categories or [])
    secondary = set(secondary_categories or [])
    if primary:
        if category in primary:
            return 1.2
        if category in secondary:
            return 1.0
        return 0.9
    return 1.0


def _neo4j_boost_multiplier(
    category: str,
    primary_categories: set[str] | list[str],
    secondary_categories: set[str] | list[str],
) -> float:
    primary = set(primary_categories or [])
    secondary = set(secondary_categories or [])
    if primary:
        if category in primary:
            return 1.3
        if category in secondary:
            return 1.15
        return 1.0
    return 1.0
