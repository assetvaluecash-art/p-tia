"""Structural deduplication of graph paths that traverse the same edges
in opposite directions — a direct consequence of undirected Cypher traversal
in _expand_paths (MATCH path = (seed)-[*1..max_depth]-(target), no arrow).

This catches EXACT edge-set duplicates only (same nodes + relationship type,
regardless of walk direction, hop order, or which seed found it). It does NOT
catch near-duplicate paths through semantically-similar-but-distinct nodes
(e.g. "Bullet Repayment" vs "Bullet Repayment Change" both reaching the same
target via different intermediate hops) — that requires node-similarity
clustering, a separate, harder problem, tracked as a follow-up.
"""

from __future__ import annotations
from typing import Any

DEBUG = False  # temporary — prints each merge decision, remove once verified


def _edge_signature(node_chain: list[dict], rel_chain: list[str]) -> tuple:
    """Undirected, order-independent identity for a path: a sorted tuple of
    (frozenset({node_a, node_b}), rel_type) per hop."""
    edges = []
    for i, rel in enumerate(rel_chain):
        a = node_chain[i].get("name", "")
        b = node_chain[i + 1].get("name", "")
        edges.append((frozenset({a, b}), rel))
    return tuple(sorted(edges, key=lambda e: (sorted(e[0]), e[1])))


def dedupe_paths_by_edge_set(
    paths: list[dict[str, Any]],
    *,
    score_key: str = "_rerank_score",
) -> list[dict[str, Any]]:
    """Collapse paths with identical undirected edge sets, keeping the
    highest-scoring one. Preserves original relative order among survivors."""
    best_for_signature: dict[tuple, dict] = {}
    order: list[tuple] = []

    for p in paths:
        node_chain = p.get("_node_chain", [])
        rel_chain = p.get("_rel_chain", [])
        if not node_chain or not rel_chain:
            sig = (id(p),)
        else:
            sig = _edge_signature(node_chain, rel_chain)

        if sig not in best_for_signature:
            best_for_signature[sig] = p
            order.append(sig)
        else:
            current_best = best_for_signature[sig]
            if DEBUG:
                new_text = str(p.get("chain_natural", ""))[:60]
                new_score = p.get(score_key, 0.0)
                old_text = str(current_best.get("chain_natural", ""))[:60]
                old_score = current_best.get(score_key, 0.0)
                print("[dedup] MERGE:")
                print(
                    "   incoming: " + new_text + "  score=" + str(round(new_score, 4))
                )
                print(
                    "   existing: " + old_text + "  score=" + str(round(old_score, 4))
                )
                print("   signature: " + str(sig))
            if p.get(score_key, 0.0) > current_best.get(score_key, 0.0):
                best_for_signature[sig] = p

    return [best_for_signature[sig] for sig in order]
