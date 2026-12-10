"""Build per-block capability context for information extraction.

Returns ``(context_text, top_function_names)``.

The context is built in priority order inside a character budget, so the text
the model needs is never cut off:

1. Always: the product line and EVERY Function with the exact names of all its
   SubFunctions (the complete spine_node vocabulary for the product line).
2. The top-ranked Functions' definition and "not this" boundary.
3. The SubFunctions of the top-ranked Functions, most relevant to the block
   first: definition and where similar work parks instead.
4. If room remains, the BIAN service domains for those SubFunctions.

Lines are added whole; nothing is truncated mid-line. With ``budget_chars=None``
every top-ranked detail is included.
"""
from __future__ import annotations

import collections
import json
import math
import os
import re

_HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(_HERE, "capability_context_v6.jsonl"), encoding="utf-8") as _fh:
    _CTX = [json.loads(line) for line in _fh if line.strip()]


def _tok(text):
    return collections.Counter(re.findall(r"[a-z0-9]{3,}", (text or "").lower()))


_DF = collections.Counter(
    w for c in _CTX if c["level"] == "Function" for w in set(_tok(c["context_text"]))
)
_SF_DF = collections.Counter(
    w for c in _CTX if c["level"] == "SubFunction" for w in set(_tok(c["context_text"]))
)
_N_FN = max(1, sum(1 for c in _CTX if c["level"] == "Function"))
_N_SF = max(1, sum(1 for c in _CTX if c["level"] == "SubFunction"))

_PRODUCT_LINES = {c["name"]: c for c in _CTX if c["level"] == "ProductLine"}
_FUNCTIONS = collections.defaultdict(list)
_SUBFUNCTIONS = collections.defaultdict(list)
for _c in _CTX:
    if _c["level"] == "Function":
        _FUNCTIONS[_c["product_line"]].append(_c)
    elif _c["level"] == "SubFunction":
        _SUBFUNCTIONS[(_c["product_line"], _c["function"])].append(_c)


def _score(query, text, df, n_docs):
    terms = _tok(text)
    return sum(
        min(query[w], 3) * math.log(1 + n_docs / max(1, df[w]))
        for w in query
        if w in terms
    )


def rank_functions(product_line, text):
    """Function names of ``product_line`` ranked by relevance to ``text``.

    Ties keep the ontology order (stable), not reverse-alphabetical order.
    """
    query = _tok(text)
    fns = _FUNCTIONS.get(product_line, [])
    scored = [
        (_score(query, f["context_text"] + " " + " ".join(f["subfunctions"]), _DF, _N_FN), -i, f["name"])
        for i, f in enumerate(fns)
    ]
    return [name for _, _, name in sorted(scored, reverse=True)]


def _short(text, limit):
    """First sentence of ``text``, cut at a word boundary if longer than ``limit``."""
    text = " ".join((text or "").split())
    end = text.find(". ")
    sentence = text if end == -1 else text[: end + 1]
    if len(sentence) > limit:
        sentence = sentence[:limit].rsplit(" ", 1)[0].rstrip(",;:") + " ..."
    return sentence


def _bian_names(record):
    standards = record.get("standards") or {}
    names = list((standards.get("BIAN_service_domains") or {}).keys())
    return ", ".join(names[:4])


def build_ontology_context(
    product_line,
    block_text,
    top_k=3,
    provenance=True,
    budget_chars=None,
):
    if product_line not in _PRODUCT_LINES:
        raise KeyError(f"unknown product line for capability context: {product_line!r}")
    top = rank_functions(product_line, block_text)[:top_k]
    pl = _PRODUCT_LINES[product_line]
    fns = _FUNCTIONS[product_line]
    fn_by_name = {f["name"]: f for f in fns}
    budget = budget_chars if budget_chars else float("inf")

    header = (
        f"PRODUCT LINE: {pl['name']} [{pl.get('domain', '')}]. "
        f"{_short(pl.get('context_text', ''), 300)} "
        "Every Function and SubFunction of this product line is listed below by its "
        "exact name; spine_node must be one of these names or empty."
    )
    base = {
        f["name"]: f"FUNCTION: {f['name']}. SubFunctions: " + "; ".join(f["subfunctions"])
        for f in fns
    }
    used = len(header) + sum(len(line) + 1 for line in base.values())

    def fits(line):
        nonlocal used
        if used + len(line) + 1 > budget:
            return False
        used += len(line) + 1
        return True

    # Priority 2: definition and boundary of the top-ranked Functions.
    fn_detail = {}
    for name in top:
        f = fn_by_name[name]
        line = f"  DEFINITION ({name}): {_short(f.get('definition') or f['context_text'], 420)}"
        excludes = f.get("excludes") or []
        if excludes:
            line += " NOT THIS: " + "; ".join(excludes[:6])
        if fits(line):
            fn_detail[name] = line

    # Priority 3: SubFunctions of the top-ranked Functions, most relevant first.
    query = _tok(block_text)
    candidates = []
    for rank, name in enumerate(top):
        for order, sf in enumerate(_SUBFUNCTIONS.get((product_line, name), [])):
            relevance = _score(query, sf["context_text"], _SF_DF, _N_SF)
            candidates.append((-relevance, rank, order, sf))
    candidates.sort(key=lambda item: item[:3])

    sf_lines = {}
    for _, _, _, sf in candidates:
        line = f"  SUBFUNCTION: {sf['name']} [{sf['function']}]: {_short(sf.get('definition') or sf['context_text'], 260)}"
        parks = _short(sf.get("disambiguation") or "", 220)
        if parks:
            line += f" Parks elsewhere: {parks}"
        if fits(line):
            sf_lines[sf["id"]] = line

    # Priority 4: BIAN service domains for the SubFunctions already shown.
    if provenance:
        for _, _, _, sf in candidates:
            if sf["id"] not in sf_lines:
                continue
            bian = _bian_names(sf)
            if not bian:
                continue
            extra = f" BIAN: {bian}."
            if used + len(extra) <= budget:
                sf_lines[sf["id"]] += extra
                used += len(extra)

    out = [header]
    for f in fns:
        out.append(base[f["name"]])
        if f["name"] in fn_detail:
            out.append(fn_detail[f["name"]])
        for sf in _SUBFUNCTIONS.get((product_line, f["name"]), []):
            if sf["id"] in sf_lines:
                out.append(sf_lines[sf["id"]])
    return "\n".join(out), top
