"""V6 confidence bands: the single source of truth for write / review / drop.

The V6 prompts ask the model for exactly one of four bands per entity,
relationship and block:

    0.95  EXPLICIT   -> written to the knowledge graph
    0.75  PROBABLE   -> kept for human review (HITL), never auto-written
    0.55  PLAUSIBLE  -> dropped from the graph (still visible in IE logs/reports)
    0.30  WEAK       -> dropped

A model that ignores the bands (0.9, 0.85, 0.6 ...) is rounded DOWN to the
band at or below its value, which follows the prompt's own rule "when in doubt
choose the lower band". A missing or unparsable confidence goes to the review
band: it is neither written unseen nor silently discarded.
"""
from __future__ import annotations

from typing import Any

BANDS: tuple[float, ...] = (0.95, 0.75, 0.55, 0.30)
WRITE_BAND = 0.95
REVIEW_BAND = 0.75

# Exclusive gate: only a band above this value is written without review.
WRITE_THRESHOLD = 0.90
# Lowest band kept for human review; anything below it is dropped.
REVIEW_FLOOR = REVIEW_BAND
# Band given to an item whose confidence is missing or not a number.
MISSING_CONFIDENCE_BAND = REVIEW_BAND

ACTION_WRITE = "write"
ACTION_REVIEW = "review"
ACTION_DROP = "drop"

_EPS = 1e-9


def snap_to_band(value: Any) -> float:
    """Round a model confidence down to the nearest V6 band.

    Returns 0.0 for a value below the lowest band (0.30).
    """
    if value is None or isinstance(value, bool):
        return MISSING_CONFIDENCE_BAND
    if isinstance(value, str) and not value.strip():
        return MISSING_CONFIDENCE_BAND
    try:
        number = float(value)
    except (TypeError, ValueError):
        return MISSING_CONFIDENCE_BAND
    if number != number:  # NaN
        return MISSING_CONFIDENCE_BAND
    number = max(0.0, min(1.0, number))
    for band in BANDS:
        if number + _EPS >= band:
            return band
    return 0.0


def band_action(confidence: Any) -> str:
    """Return ``write``, ``review`` or ``drop`` for a raw or banded confidence."""
    band = snap_to_band(confidence)
    if band > WRITE_THRESHOLD:
        return ACTION_WRITE
    if band + _EPS >= REVIEW_FLOOR:
        return ACTION_REVIEW
    return ACTION_DROP


def is_review_band(confidence: Any) -> bool:
    return band_action(confidence) == ACTION_REVIEW


def apply_band(item: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of ``item`` with its confidence snapped to a band.

    The model's original value is kept in ``confidence_raw`` when it changed,
    and ``confidence_band`` records the resulting action.
    """
    copy = dict(item)
    raw = item.get("confidence")
    band = snap_to_band(raw)
    try:
        changed = raw is None or abs(float(raw) - band) > _EPS
    except (TypeError, ValueError):
        changed = True
    if changed:
        copy["confidence_raw"] = raw
    copy["confidence"] = band
    copy["confidence_band"] = band_action(band)
    return copy
