"""Build per-block capability context for information extraction.

Returns (context_text, top_function_names). Always includes the product line and
every Function description; SubFunction descriptions are included only for the
top_k Functions ranked most relevant to the block text.
"""
from __future__ import annotations

import collections
import json
import math
import os
import re

_HERE = os.path.dirname(os.path.abspath(__file__))
_CTX = [
    json.loads(line)
    for line in open(os.path.join(_HERE, "capability_context_v6.jsonl"), encoding="utf-8")
]
_tok = lambda t: collections.Counter(re.findall(r"[a-z0-9]{3,}", t.lower()))
_DF = collections.Counter(
    w for c in _CTX if c["level"] == "Function" for w in set(_tok(c["context_text"]))
)


def rank_functions(product_line, text):
    q = _tok(text)
    scored = []
    for c in (
        c for c in _CTX if c["level"] == "Function" and c["product_line"] == product_line
    ):
        t = _tok(c["context_text"] + " " + " ".join(c["subfunctions"]))
        scored.append(
            (
                sum(
                    min(q[w], 3) * math.log(1 + 97 / max(1, _DF[w]))
                    for w in q
                    if w in t
                ),
                c["name"],
            )
        )
    return [n for _, n in sorted(scored, reverse=True)]


def build_ontology_context(product_line, block_text, top_k=3, provenance=True):
    top = rank_functions(product_line, block_text)[:top_k]
    pl = next(
        c for c in _CTX if c["level"] == "ProductLine" and c["name"] == product_line
    )
    out = ["PRODUCT LINE: " + pl["context_text"]]
    for f in (
        c for c in _CTX if c["level"] == "Function" and c["product_line"] == product_line
    ):
        line = "FUNCTION: " + f["context_text"]
        if provenance and f.get("provenance_text"):
            line += "  PROVENANCE: " + f["provenance_text"]
        out.append(line)
        if f["name"] in top:
            for s in (
                x
                for x in _CTX
                if x["level"] == "SubFunction"
                and x["product_line"] == product_line
                and x["function"] == f["name"]
            ):
                sline = "  SUBFUNCTION: " + s["context_text"]
                if provenance and s.get("provenance_text"):
                    sline += "  PROVENANCE: " + s["provenance_text"]
                out.append(sline)
        else:
            out.append("  SubFunctions: " + "; ".join(f["subfunctions"]))
    return "\n".join(out), top
