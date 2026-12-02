"""Measuring the retriever on a golden set (golden/kfabric_questions.yaml): how often the question type is read correctly, how
often the right component is resolved, and how often the expected rows are among the answers shown.

  intent   the question type equals the expected one
  res@1    the first resolved component is an expected one
  res@3    an expected component is among the first three of resolved + alternatives
  sure     of the questions answered for one component only (no alternative offered), how many had the right one. A miss here
           is the worst outcome: a wrong component answered as if it were certain
  hit@n    every row in `expect_top` is among the answers shown (n = top_n, 5 by default)
  status   the answer's status equals the expected one (only where the golden question states one)

A measure is counted only for the questions it applies to, and the report says how many that was.
"""
from __future__ import annotations

from pathlib import Path

import yaml

MEASURES = ("intent", "res@1", "res@3", "sure", "hit", "status")


def load(path: str | Path) -> dict:
    data = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    ids = [q["id"] for q in data["questions"]]
    if len(ids) != len(set(ids)):
        raise ValueError(f"{path}: question ids repeat")
    return data


def judge(expected: dict, got: dict) -> dict:
    """-> {measure: True | False} for the measures this golden question states."""
    out = {}
    if expected.get("intent"):
        out["intent"] = (got.get("intent") or {}).get("value") == expected["intent"]
    wanted = expected.get("components")
    if wanted:
        nodes = [c["node"] for c in got.get("resolved") or []] + [c["node"] for c in got.get("alternatives") or []]
        out["res@1"] = bool(got.get("resolved")) and got["resolved"][0]["node"] in wanted
        out["res@3"] = any(n in wanted for n in nodes[:3])
        if len(got.get("resolved") or []) == 1:                 # one component answered with no alternative: it had better be right
            out["sure"] = got["resolved"][0]["node"] in wanted
    if expected.get("expect_top"):
        names = {a.get("name") for a in got.get("answers") or []}
        out["hit"] = all(n in names for n in expected["expect_top"])
    if expected.get("status"):
        out["status"] = got.get("status") == expected["status"]
    return out


def run(retriever, golden: dict, **ask) -> dict:
    """-> {"rows": [{id, question, marks, got...}], "totals": {measure: {"ok", "of", "rate"}}, "graph_version", "stale"}."""
    rows, versions = [], set()
    for item in golden["questions"]:
        got = retriever.ask(item["question"],
                            repository=golden.get("repository_filter") or golden.get("repository"), **ask)
        versions.add(got.get("graph_version"))
        rows.append({"id": item["id"], "question": item["question"], "marks": judge(item, got), "status": got.get("status"),
                     "intent": (got.get("intent") or {}).get("value"),
                     "resolved": [f"{c['name']} [{c['match']} {c['score']}]" for c in got.get("resolved") or []],
                     "alternatives": [c["name"] for c in (got.get("alternatives") or [])[:3]],
                     "answers": [a.get("name") for a in got.get("answers") or []], "hard": bool(item.get("hard"))})
    totals = {}
    for m in MEASURES:
        marks = [r["marks"][m] for r in rows if m in r["marks"]]
        totals[m] = {"ok": sum(marks), "of": len(marks), "rate": round(sum(marks) / len(marks), 3) if marks else None}
    version = next(iter(versions)) if len(versions) == 1 else None
    return {"rows": rows, "totals": totals, "graph_version": version,
            "stale": bool(golden.get("graph_version")) and version != golden.get("graph_version")}


def render(report: dict, top_n: int = 5) -> str:
    lines = []
    for r in report["rows"]:
        marks = " ".join(f"{m}:{'ok' if v else 'MISS'}" for m, v in r["marks"].items())
        lines.append(f"{r['id']}{' (hard)' if r['hard'] else ''}  {marks}")
        lines.append(f"      {r['question']}")
        if any(v is False for v in r["marks"].values()):
            lines.append(f"      got: {r['intent']} / {r['status']} / resolved {r['resolved'] or '-'}"
                         + (f" / also {r['alternatives']}" if r["alternatives"] else "") + f" / answers {r['answers'] or '-'}")
    lines.append("")
    for m, t in report["totals"].items():
        if t["of"]:
            label = f"hit@{top_n}" if m == "hit" else m
            lines.append(f"{label:8} {t['ok']:3} of {t['of']:3}  {t['rate']:.0%}")
    if report["stale"]:
        lines.append("\nThe graph has changed since the golden set was written: expectations may no longer hold.")
    return "\n".join(lines)
