"""
SCENARIO: Rank 2 fix — structural path dedup.

Why this matters (found in real data, 2026-07-11 test run, change_impact
intent on the SME bullet-repayment user story):
  reranked_paths contained #2 "Bullet Repayment -> Bullet Repayment Change"
  (score 0.93) and #4 "Bullet Repayment Change -> Bullet Repayment"
  (score 0.86) — the SAME edge, walked in opposite directions, because
  _expand_paths' Cypher traversal is undirected (-[*1..max_depth]-, no
  arrow). Both were shown to the LLM as if they were distinct facts.

WHAT WE ARE VALIDATING:
  1. Two single-hop paths over the same node pair + relationship type,
     in opposite directions, collapse into one (the real #2/#4 case).
  2. The higher-scoring of the pair survives, not just the first-seen.
  3. Genuinely distinct paths (different node pairs) are never removed.
  4. Multi-hop paths are not falsely merged with single-hop paths that
     happen to share an endpoint (the #5/#9 case — this is a KNOWN
     non-goal, asserted explicitly so this test fails loudly if someone
     "fixes" it via an overly-aggressive dedup, unless done deliberately).
  5. Empty input handled cleanly.
"""

import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.path_dedup import dedupe_paths_by_edge_set

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


def path(node_names, rel_types, score, pid):
    node_chain = [{"name": n, "type": "Entity"} for n in node_names]
    return {
        "_node_chain": node_chain,
        "_rel_chain": rel_types,
        "_rerank_score": score,
        "id": pid,
    }


# --- Scenario 1+2: real #2/#4 case — reversed single-hop edge, keep higher score ---
paths = [
    path(
        ["Bullet Repayment", "Bullet Repayment Change"],
        ["IMPACTS"],
        0.9292,
        "run2_rank2",
    ),
    path(
        ["Bullet Repayment Change", "Bullet Repayment"],
        ["IMPACTS"],
        0.8619,
        "run2_rank4",
    ),
]
out = dedupe_paths_by_edge_set(paths)
check("reversed single-hop duplicate collapses to one path", 1, len(out))
check("higher-scoring direction survives (rank2, 0.9292)", "run2_rank2", out[0]["id"])

# --- Scenario 3: genuinely distinct paths are preserved ---
paths = [
    path(["Bullet Repayment", "Bullet Repayment Change"], ["IMPACTS"], 0.93, "a"),
    path(
        ["Sme Loan Repayment Structure Change", "Loan Booking"], ["IMPACTS"], 0.55, "b"
    ),
]
out = dedupe_paths_by_edge_set(paths)
check("distinct node pairs both survive", 2, len(out))

# --- Scenario 4: KNOWN NON-GOAL — multi-hop vs single-hop overlap NOT merged ---
paths = [
    # real #5: 2-hop, via Loan Booking
    path(
        [
            "Bullet Repayment Change",
            "Loan Booking",
            "Sme Loan Repayment Structure Change",
        ],
        ["IMPACTS", "IMPACTS"],
        0.8577,
        "run2_rank5",
    ),
    # real #9: 1-hop, direct
    path(
        ["Bullet Repayment", "Sme Loan Repayment Structure Change"],
        ["IMPACTS"],
        0.3989,
        "run2_rank9",
    ),
]
out = dedupe_paths_by_edge_set(paths)
check(
    "multi-hop and single-hop near-duplicates are NOT merged (known limitation)",
    2,
    len(out),
)

# --- Scenario 5: empty input ---
check("empty input returns empty output", [], dedupe_paths_by_edge_set([]))

print(f"\n{passed} passed, {failed} failed")
if failed:
    raise SystemExit(1)
