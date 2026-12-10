"""
SCENARIO: Rank 2 fix — MMR core algorithm (lexical vs semantic similarity).

Why this matters (proven against real data, 2026-07-11 test run):
  reranked_chunks contained an exact-duplicate pair (chunks #1/#2, identical
  requirement text from two near-identical BRD source files, both score 1.0)
  sitting adjacent at the top of the list, wasting LLM context on redundancy.

  Side-by-side comparison on real data showed:
    - Lexical MMR (token-overlap similarity): correctly separated the
      duplicate pair, cost negligible (no model call).
    - Semantic MMR (embedding cosine similarity): cost +2,292ms for 6 items
      (~30% latency increase on an already-slow pipeline) AND at lambda=0.7
      FAILED to separate the same duplicate pair that lexical caught.
  Decision: lexical MMR shipped as default; semantic MMR built, tested, and
  disabled by default via config flag (not commented-out dead code).

WHAT WE ARE VALIDATING:
  1. Lexical similarity: identical text -> 1.0, disjoint text -> 0.0.
  2. Semantic similarity (cosine): identical vectors -> 1.0, orthogonal -> 0.0.
  3. mmr_select at lambda=1.0 (pure relevance) preserves score-descending
     order — this is the sanity-check mode, proves diversity logic doesn't
     kick in when explicitly disabled.
  4. mmr_select at low lambda (diversity-weighted) promotes a distinct item
     ahead of a near-duplicate, even though the duplicate scores higher —
     this is the actual behavior that fixed the real chunk #1/#2 case.
"""

import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.mmr import (
    lexical_similarity,
    cosine_similarity,
    mmr_select,
    build_lexical_similarity_fn,
)

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


# --- Scenario 1: lexical similarity bounds ---
check(
    "identical text -> lexical similarity 1.0",
    1.0,
    lexical_similarity("bullet repayment structure", "bullet repayment structure"),
)
check(
    "disjoint text -> lexical similarity 0.0",
    0.0,
    lexical_similarity("bullet repayment", "xyz abc def"),
)

# --- Scenario 2: semantic (cosine) similarity bounds ---
check(
    "identical vectors -> cosine similarity 1.0",
    True,
    abs(cosine_similarity([1, 0, 0], [1, 0, 0]) - 1.0) < 1e-6,
)
check(
    "orthogonal vectors -> cosine similarity 0.0",
    True,
    abs(cosine_similarity([1, 0], [0, 1])) < 1e-6,
)

# --- Scenario 3: lambda=1.0 is a pure-relevance sanity check (no reordering) ---
texts = [
    "bullet repayment structure change EMI",
    "bullet repayment structure change EMI variant",
    "test case validation scenario coverage",
]
scores = [1.0, 0.99, 0.6]
sim_fn = build_lexical_similarity_fn(texts)
order = mmr_select(3, scores, sim_fn, lambda_param=1.0, top_k=3)
check(
    "lambda=1.0 preserves original score-descending order (no diversity applied)",
    [0, 1, 2],
    order,
)

# --- Scenario 4: real fix — diversity pass separates near-duplicate pair ---
# mirrors the actual chunk #1/#2 case: item 1 is a near-duplicate of item 0,
# item 2 is genuinely distinct but scores lower.
order_diverse = mmr_select(3, scores, sim_fn, lambda_param=0.3, top_k=3)
check(
    "diversity pass (lambda=0.3) promotes the distinct item ahead of pure score order",
    True,
    order_diverse.index(2) < order.index(2),
)

print(f"\n{passed} passed, {failed} failed")
if failed:
    raise SystemExit(1)
