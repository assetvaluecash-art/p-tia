"""Pipeline post-step: derive ANCHORED_TO edges. The model never emits ANCHORED_TO.

Input: extracted nodes (dicts with type, value, confidence, spine_node) plus the block's product line.
Rule: one primary edge per node, only for Requirement, Rule, Control, Process, DataEntity, System, UserStory,
only when spine_node names a SubFunction of that product line (Function-level or empty anchors give no edge).
Only nodes with confidence > 0.90 should be written.
"""
from __future__ import annotations

import collections
import csv
from pathlib import Path

ANCHORABLE = {
    "Requirement",
    "Rule",
    "Control",
    "Process",
    "DataEntity",
    "System",
    "UserStory",
}

# <repo>/config/industries/banking/spine_v6/spine_preload.tsv
_TSV = (
    Path(__file__).resolve().parents[2]
    / "config"
    / "industries"
    / "banking"
    / "spine_v6"
    / "spine_preload.tsv"
)


def _load() -> dict[str, set[str]]:
    sf: dict[str, set[str]] = collections.defaultdict(set)
    with _TSV.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle, delimiter="\t"):
            sf[row["product_line"]].add(row["subfunction"])
    return sf


_SF = _load()


def derive(nodes, product_line, threshold: float | None = None):
    """Return the ANCHORED_TO edges the anchoring rule implies for ``nodes``.

    Pure function (no graph access). The KG writer applies the same rule when
    it writes edges; this helper is kept for offline checks and reports.
    """
    if threshold is None:
        from kbfabric_ingest.ingest.confidence_bands import WRITE_THRESHOLD

        threshold = WRITE_THRESHOLD
    edges = []
    for n in nodes:
        if n.get("type") not in ANCHORABLE:
            continue
        if float(n.get("confidence") or 0) <= threshold:
            continue
        k = str(n.get("spine_node") or "").split(" / ")[-1].split(" > ")[-1].strip()
        if k in _SF[product_line]:
            edges.append(
                {
                    "rel_type": "ANCHORED_TO",
                    "from_type": n["type"],
                    "from_value": n["value"],
                    "to_type": "SubFunction",
                    "to_value": k,
                }
            )
    return edges
