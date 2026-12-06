"""
SCENARIO: Rank 3 fix — pattern category enforcement (hard filter, top-up merge).

Why this matters: primary_categories declared per-intent in
retrieval_patterns.yaml (e.g. change_impact -> [UserStory, Requirement,
Process]) previously only applied a soft score boost, not a filter — a
wrong-category chunk with high base similarity could still outrank a
correct-category chunk (confirmed on real data: a Narrative chunk scoring
0.9417 outranked a Process chunk it shouldn't have been compared against
at all under change_impact's declared categories).

Design evolved during testing: an early version discarded filtered results
entirely and fell back to a fresh unfiltered query whenever filtered count
fell below half the limit. Real testing showed this was wrong — e.g.
business_function_scoping found exactly 5 correct-category chunks (of a
requested 20) and the old logic threw all 5 away. The corrected design
(filtered-first, unfiltered top-up) keeps every correct-category result
found and only tops up the shortfall from an unfiltered query, deduped by
uuid. should_use_category_filter is the only decision left in this module;
the top-up/merge/dedup logic lives directly in _search_chunks_v4 since it
needs the live Weaviate response objects, not something a pure function
can decide in isolation.

WHAT WE ARE VALIDATING:
  1. No filter is applied when a pattern declares no primary_categories.
  2. Filter IS applied when primary_categories are declared.
"""

import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.pattern_filters import should_use_category_filter

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


check(
    "no filter when primary_categories is empty list",
    False,
    should_use_category_filter([]),
)
check(
    "no filter when primary_categories is None", False, should_use_category_filter(None)
)
check(
    "filter applied when primary_categories declared",
    True,
    should_use_category_filter(["UserStory", "Requirement", "Process"]),
)

print(f"\n{passed} passed, {failed} failed")
if failed:
    raise SystemExit(1)
