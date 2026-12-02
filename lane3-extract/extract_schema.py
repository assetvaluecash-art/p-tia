"""Lightweight validation for Lane 3 system extract (schema v1).

Full JSON Schema lives at specs/system-extract-v1.schema.json.
This module avoids a hard jsonschema dependency: structural checks + predicate allow-list.
"""
from __future__ import annotations

from typing import Any

ALLOWED_PREDS = frozenset(
    {"exposes", "traces", "orchestrates", "covers", "violates", "partOf"}
)


def validate_system_extract(data: Any) -> list[str]:
    """Return list of quality / contract warnings (empty = ok enough to parse)."""
    warns: list[str] = []
    if data is None:
        return ["extract_not_object"]
    if isinstance(data, list):
        return warns  # list → wrapped as items by parser
    if not isinstance(data, dict):
        return ["extract_not_object"]

    ver = data.get("schemaVersion")
    if ver is not None and str(ver) not in {"1", "1.0"}:
        warns.append(f"unsupported_schemaVersion:{ver}")

    for key in ("systems", "endpoints", "apis", "dataEntities", "entities", "actors", "processes", "businessProcesses", "relations", "links"):
        if key in data and data[key] is not None and not isinstance(data[key], list):
            warns.append(f"{key}_not_array")

    for s in data.get("systems") or []:
        if not isinstance(s, dict):
            warns.append("system_entry_not_object")
            continue
        for ek in ("endpoints", "apis", "dataEntities", "entities", "actors", "processes", "businessProcesses", "relations"):
            if ek in s and s[ek] is not None and not isinstance(s[ek], list):
                warns.append(f"system.{ek}_not_array")

    for rel in list(data.get("relations") or []) + list(data.get("links") or []):
        if not isinstance(rel, dict):
            warns.append("relation_not_object")
            continue
        pred = str(rel.get("predicate") or rel.get("rel") or "").strip()
        if pred and pred not in ALLOWED_PREDS:
            warns.append(f"unknown_predicate:{pred}")
        frm = rel.get("from") or rel.get("from_name")
        to = rel.get("to") or rel.get("to_name")
        if pred and (not frm or not to):
            warns.append("relation_missing_ends")

    # Unknown top-level keys → warn only when schemaVersion claimed (strict-ish)
    if ver is not None:
        known = {
            "schemaVersion",
            "systems",
            "endpoints",
            "apis",
            "dataEntities",
            "entities",
            "actors",
            "processes",
            "businessProcesses",
            "relations",
            "links",
            "items",
        }
        for k in data.keys():
            if k not in known:
                warns.append(f"unknown_key:{k}")

    return warns
