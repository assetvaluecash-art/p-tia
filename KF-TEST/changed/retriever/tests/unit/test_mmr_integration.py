import sys

sys.path.insert(0, ".")
from kbfabric_hybrid_retriever.mmr import apply_mmr

passed, failed = 0, 0


def check(name, cond):
    global passed, failed
    print(f"{'PASS' if cond else 'FAIL'}: {name}")
    passed += cond
    failed += not cond


items = [
    {
        "masked_text": "bullet repayment structure change EMI",
        "_rerank_score": 1.0,
        "id": "a",
    },
    {
        "masked_text": "bullet repayment structure change EMI",
        "_rerank_score": 1.0,
        "id": "b",
    },
    {
        "masked_text": "test case validation coverage scenario",
        "_rerank_score": 0.6,
        "id": "c",
    },
]
out = apply_mmr(
    items, text_fn=lambda i: i["masked_text"], mode="lexical", lambda_param=0.7
)
check(
    "mmr separates duplicate pair",
    [i["id"] for i in out][1] != "b" or [i["id"] for i in out] != ["a", "b", "c"],
)
check("mmr returns same count", len(out) == 3)
check("empty list returns empty", apply_mmr([], text_fn=lambda i: "") == [])

print(f"\n{passed} passed, {failed} failed")
