"""
SCENARIO: Rank 1 fix — post-rerank quality gating (score floor + count cap).

Why this matters (proven against real data, 2026-07-11 test run, SME bullet-
repayment user story, change_impact intent):
  Before this fix, reranked_chunks included 2 items scoring exactly 0.0
  (duplicate "Narrative" boilerplate text from two near-identical source
  files) and reranked_paths included items below the configured relevance
  floor — all shown to the LLM as if equally vetted. Applying rerank_min_score
  as a hard filter removed only the genuinely irrelevant items, confirmed by
  reading their actual text, not just their score.

  Separately: max_chunks_for_llm/max_paths_for_llm were placeholder counts
  (8/8) that cut off items still ABOVE the relevance floor purely due to an
  arbitrary ceiling — contradicting the stated goal of giving the LLM maximum
  relevant knowledge. Config was changed to null (no cap), floor-only gating.

WHAT WE ARE VALIDATING:
  1. Items below min_score are removed; items at or above are kept.
  2. max_count truncates the list when set, but is a no-op when None
     (this is the "give LLM everything relevant" behavior we chose).
  3. Both filters compose correctly when used together.
  4. None/None (both disabled) is a true no-op — returns input unchanged.
"""

import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.retrieval_quality import apply_quality_cutoff

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


def item(score):
    return {"_rerank_score": score}


# --- Scenario 1: real pattern — items at/above floor kept, below dropped ---
# mirrors actual run: scores [1.0, 1.0, 0.7049, 0.7049, 0.6635, 0.6126, 0.0, 0.0]
items = [
    item(1.0),
    item(1.0),
    item(0.7049),
    item(0.7049),
    item(0.6635),
    item(0.6126),
    item(0.0),
    item(0.0),
]
out = apply_quality_cutoff(items, min_score=0.3, max_count=None)
check("items below rerank_min_score (0.3) are removed", 6, len(out))
check("no item below floor survives", True, all(i["_rerank_score"] >= 0.3 for i in out))

# --- Scenario 2: max_count=None is a no-op (the chosen production config) ---
items = [item(0.9), item(0.8), item(0.7), item(0.6), item(0.5)]
out = apply_quality_cutoff(items, min_score=None, max_count=None)
check("max_count=None does not truncate (maximum knowledge to LLM)", 5, len(out))

# --- Scenario 3: max_count DOES truncate when explicitly set ---
out = apply_quality_cutoff(items, min_score=None, max_count=2)
check("max_count=2 truncates to top 2", 2, len(out))

# --- Scenario 4: both filters compose (floor first, then cap) ---
items = [item(0.9), item(0.5), item(0.4), item(0.1)]
out = apply_quality_cutoff(items, min_score=0.3, max_count=2)
check(
    "floor + cap compose: 0.1 dropped by floor, then capped to 2",
    [0.9, 0.5],
    [i["_rerank_score"] for i in out],
)

# --- Scenario 5: both None is a true no-op, empty list handled ---
check(
    "empty list returns empty", [], apply_quality_cutoff([], min_score=0.3, max_count=2)
)

print(f"\n{passed} passed, {failed} failed")
if failed:
    raise SystemExit(1)
