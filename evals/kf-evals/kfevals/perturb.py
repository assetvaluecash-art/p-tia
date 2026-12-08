"""Seeded query perturbations for robustness (RET-14): typos and keyword-only rewrites.

Deterministic: the same query and seed always give the same variant, so runs are paired.
Identifiers (REQ-..., TC-...) are never altered, because a user copies those exactly.
"""

from __future__ import annotations

import random
import re

_ID = re.compile(r"^(?:REQ|TC|DEF|INC)-[A-Z]+-\d+[?.,]?$", re.IGNORECASE)
_STOP = set("a an the is are was were be been of to for in on at by with from and or if what which who whom how "
            "when where why does do did can could should would will shall this that these those it its their "
            "there any all every during before after into than then".split())


def typo(text: str, *, seed: int, edits: int = 2) -> str:
    rng = random.Random(f"{seed}:{text}")
    words = text.split()
    candidates = [i for i, w in enumerate(words) if len(w) >= 5 and not _ID.match(w)]
    rng.shuffle(candidates)
    for i in candidates[:edits]:
        w = words[i]
        j = rng.randrange(1, len(w) - 2)
        words[i] = w[:j] + w[j + 1] + w[j] + w[j + 2:]  # swap two adjacent letters
    return " ".join(words)


def terse(text: str) -> str:
    words = [w.strip("?.,") for w in text.split()]
    kept = [w for w in words if _ID.match(w) or w.lower() not in _STOP]
    return " ".join(kept)
