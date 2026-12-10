"""
SCENARIO: Weaviate hybrid alpha + raw-query embed knobs for empty-chunk rescue.

Leadership ask: investigate query presentation, then play alpha 0.7 → 0.5 so BM25
can catch demo keywords (T24). These helpers must match kbfabric.yaml defaults.
"""

import sys

sys.path.insert(0, ".")
sys.path.insert(0, "custom_ml")

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever

passed, failed = 0, 0


def check(name, expect, actual):
    global passed, failed
    ok = expect == actual
    print(f"{'PASS' if ok else 'FAIL'}: {name}")
    if not ok:
        print(f"      expected: {expect}\n      actual:   {actual}")
    passed += ok
    failed += not ok


class _CfgOnly(HybridRetriever):
    """Bypass __init__ connections; only config accessors under test."""

    def __init__(self, cfg: dict):
        self._config = cfg


r = _CfgOnly({
    "retrieval": {
        "weaviate_hybrid": True,
        "weaviate_hybrid_alpha": 0.5,
        "weaviate_embed_raw_query": False,
        "max_vector_distance": 0.4,
    }
})

check("hybrid enabled", True, r._weaviate_hybrid_enabled())
check("alpha 0.5", 0.5, r._weaviate_hybrid_alpha())
check("embed intent+query (raw flag off)", False, r._weaviate_embed_raw_query_enabled())

r2 = _CfgOnly({"retrieval": {"weaviate_hybrid_alpha": 1.5}})
check("alpha clamped to 1.0", 1.0, r2._weaviate_hybrid_alpha())

r3 = _CfgOnly({"retrieval": {"weaviate_hybrid_alpha": -1}})
check("alpha clamped to 0.0", 0.0, r3._weaviate_hybrid_alpha())

r4 = _CfgOnly({"retrieval": {}})
check("hybrid default off", False, r4._weaviate_hybrid_enabled())
check("alpha default 0.5 when unset", 0.5, r4._weaviate_hybrid_alpha())

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
