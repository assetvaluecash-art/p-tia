"""Evaluate release gates (config/gates.yaml) against a run's metrics."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import yaml


def _get(metrics: dict[str, Any], dotted: str) -> Any:
    cur: Any = metrics
    for part in dotted.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return None
    return cur


def evaluate_gates(metrics: dict[str, Any], gates_file: Path) -> dict[str, Any]:
    spec = yaml.safe_load(gates_file.read_text(encoding="utf-8"))
    results = []
    for g in spec["gates"]:
        value = _get(metrics, g["metric"])
        if value is None or (isinstance(value, float) and math.isnan(value)):
            status = "NOT_MEASURED"
        else:
            v, t = float(value), float(g["threshold"])
            ok = {">=": v >= t, "<=": v <= t, "==": abs(v - t) < 1e-12}[g["op"]]
            status = "PASS" if ok else "FAIL"
        results.append({**g, "value": value, "status": status})
    blocking = [r for r in results if r["class"] in {"hard", "quality", "regression"} and r["status"] == "FAIL"]
    hard_fail = [r for r in results if r["class"] == "hard" and r["status"] == "FAIL"]
    unmeasured = [r for r in results if r["class"] != "diagnostic" and r["status"] == "NOT_MEASURED"]
    verdict = "FAIL" if blocking else ("INCOMPLETE" if unmeasured else "PASS")
    return {"gates_version": spec.get("version"), "verdict": verdict, "hard_failures": [r["id"] for r in hard_fail],
            "blocking_failures": [r["id"] for r in blocking], "not_measured": [r["id"] for r in unmeasured],
            "results": results}
