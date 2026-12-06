"""Post-rerank quality gating: score floor + result cap."""

from __future__ import annotations
from typing import Any


def apply_quality_cutoff(
    items: list[dict[str, Any]],
    *,
    min_score: float | None,
    max_count: int | None,
) -> list[dict[str, Any]]:
    """Filter reranked items below min_score, then cap to max_count.
    Assumes items are already sorted by score descending (rerank output is)."""
    filtered = items
    if min_score is not None:
        filtered = [i for i in filtered if i.get("_rerank_score", 0.0) >= min_score]
    if max_count is not None:
        filtered = filtered[:max_count]
    return filtered
