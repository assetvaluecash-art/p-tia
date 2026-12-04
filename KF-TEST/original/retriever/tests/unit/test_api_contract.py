"""
import sys; sys.path.insert(0, "custom_ml")
SCENARIO: Contract-safety guard for QueryResponse/ChunkItem/PathItem.

Why this matters: this API is consumed by existing agents/chat integrations
(per explicit instruction: request/response shape must not silently change).
This test locks the field set for every response model so any accidental
addition, removal, or rename is caught here, not discovered downstream.

WHAT WE ARE VALIDATING:
  1. QueryResponse and ChunkItem are UNCHANGED from the original contract.
  2. PathItem has ONLY the two new fields we deliberately, additively
     introduced (hop_count, hops) — nothing else moved or was removed.
  3. The new hops field is structured (from/relationship_type/to), not prose,
     confirming it's usable by an LLM without string-parsing source_evidence.
"""

import sys

sys.path.insert(0, ".")
sys.path.insert(0, "custom_ml")
from kbfabric_hybrid_retriever.api import QueryResponse, ChunkItem, PathItem, PathHop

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
    "QueryResponse fields unchanged",
    {
        "query",
        "domain",
        "detected_domains",
        "chunks",
        "reranked_chunks",
        "paths",
        "reranked_paths",
        "metadata",
    },
    set(QueryResponse.model_fields.keys()),
)

check(
    "ChunkItem fields = original set (additive only)",
    {
        "text",
        "source_file",
        "category",
        "score",
        "weaviate_uuid",
        "block_id",
        "page_number",
        "block_index",
        "block_type",
        "kg_node_type",
        "domain",
        "extracted_fields",
        "extracted_knowledge",
    },
    set(ChunkItem.model_fields.keys()),
)

check(
    "PathItem fields = original set + hop_count + hops + journey fields (additive only)",
    {
        "path_text",
        "score",
        "from_entity",
        "relationship_type",
        "to_entity",
        "source_block_id",
        "source_file",
        "source_page",
        "source_evidence",
        "hop_count",
        "hops",
        "direction",
        "seed_entity",
    },
    set(PathItem.model_fields.keys()),
)

check(
    "PathHop is structured data (from/relationship_type/to), not prose",
    {"from_", "relationship_type", "to"},
    set(PathHop.model_fields.keys()),
)

item = PathItem(
    hop_count=3,
    hops=[
        PathHop(
            **{
                "from": "Bullet Repayment",
                "relationship_type": "IMPACTS",
                "to": "Sme Loan Repayment Structure Change",
            }
        ),
        PathHop(
            **{
                "from": "Sme Loan Repayment Structure Change",
                "relationship_type": "IMPACTS",
                "to": "Loan Booking",
            }
        ),
        PathHop(
            **{
                "from": "Loan Booking",
                "relationship_type": "IMPACTS",
                "to": "Bullet Repayment Change",
            }
        ),
    ],
)
serialized = item.model_dump(by_alias=True)
check("3-hop path serializes hop_count correctly", 3, serialized["hop_count"])
check("3-hop path serializes all 3 hops", 3, len(serialized["hops"]))
check(
    "hop uses 'from' key in JSON (not 'from_')",
    "Bullet Repayment",
    serialized["hops"][0]["from"],
)

print(f"\n{passed} passed, {failed} failed")
if failed:
    raise SystemExit(1)
