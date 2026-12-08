"""Maximal Marginal Relevance — generic, pluggable similarity function.
Supports lexical (token overlap, no model calls) and semantic (embedding cosine) modes.
"""

from __future__ import annotations
import re
from typing import Callable
import numpy as np


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", (text or "").lower()))


def lexical_similarity(text_a: str, text_b: str) -> float:
    """Jaccard token overlap. 0.0 (no overlap) to 1.0 (identical tokens)."""
    a, b = _tokenize(text_a), _tokenize(text_b)
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    a, b = np.array(vec_a, dtype=float), np.array(vec_b, dtype=float)
    norm_a, norm_b = np.linalg.norm(a), np.linalg.norm(b)
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b + 1e-9))


def build_lexical_similarity_fn(texts: list[str]) -> Callable[[int, int], float]:
    def sim(i: int, j: int) -> float:
        return lexical_similarity(texts[i], texts[j])

    return sim


def build_semantic_similarity_fn(
    vectors: list[list[float]],
) -> Callable[[int, int], float]:
    def sim(i: int, j: int) -> float:
        return cosine_similarity(vectors[i], vectors[j])

    return sim


def mmr_select(
    n: int,
    relevance_scores: list[float],
    similarity_fn: Callable[[int, int], float],
    *,
    lambda_param: float = 0.5,
    top_k: int | None = None,
) -> list[int]:
    """Returns selected indices in MMR order.
    lambda_param: weight on relevance (1.0 = pure relevance/no diversity, 0.0 = pure diversity).
    """
    if n == 0:
        return []
    top_k = top_k or n
    remaining = list(range(n))
    first = max(remaining, key=lambda i: relevance_scores[i])
    selected = [first]
    remaining.remove(first)

    while remaining and len(selected) < top_k:
        best_idx, best_mmr = None, float("-inf")
        for i in remaining:
            max_sim = max(similarity_fn(i, j) for j in selected)
            mmr_score = (
                lambda_param * relevance_scores[i] - (1 - lambda_param) * max_sim
            )
            if mmr_score > best_mmr:
                best_mmr, best_idx = mmr_score, i
        selected.append(best_idx)
        remaining.remove(best_idx)

    return selected


def apply_mmr(
    items: list[dict],
    *,
    text_fn: Callable[[dict], str],
    relevance_key: str = "_rerank_score",
    mode: str = "lexical",
    lambda_param: float = 0.7,
    embed_fn: Callable[[list[str]], list[list[float]]] | None = None,
) -> list[dict]:
    """Reorder items via MMR. mode='lexical' (default, cheap) or 'semantic' (needs embed_fn)."""
    if not items:
        return items
    texts = [text_fn(i) for i in items]
    scores = [i.get(relevance_key, 0.0) for i in items]

    if mode == "semantic":
        if embed_fn is None:
            raise ValueError("semantic MMR mode requires embed_fn")
        vectors = embed_fn(texts)
        sim_fn = build_semantic_similarity_fn(vectors)
    else:
        sim_fn = build_lexical_similarity_fn(texts)

    order = mmr_select(
        len(items), scores, sim_fn, lambda_param=lambda_param, top_k=len(items)
    )
    return [items[i] for i in order]
