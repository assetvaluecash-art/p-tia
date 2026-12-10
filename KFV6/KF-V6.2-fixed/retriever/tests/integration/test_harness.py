import requests
import time
from itertools import combinations

BASE_URL = "http://192.168.68.17:8000"
ENDPOINT = "/kbfabric-hybrid-retriever/query"

SME_QUERIES = [
    {"intent": "change_impact", "domain": "corporate_commercial",
     "query": "Our current sprint has a new user story around SME loan repayments. If we move from repayment type from EMI to Bullet for SME Fixed and Variable products, what impacted areas would we need to regress and newly test?"},
    {"intent": "business_function_scoping", "domain": "corporate_commercial",
     "query": "Before writing a user story for SME loan collateral revaluation, which functions and systems does this touch?"},
    {"intent": "test_coverage", "domain": "corporate_commercial",
     "query": "Is the SME loan disbursement requirement fully covered by test cases?"},
]

def run_query(payload, n=5):
    chunk_results, path_results, latencies = [], [], []
    for _ in range(n):
        t0 = time.perf_counter()
        r = requests.post(f"{BASE_URL}{ENDPOINT}", json={**payload, "top_k_semantic": 10, "top_k_graph": 10})
        latencies.append((time.perf_counter() - t0) * 1000)
        r.raise_for_status()
        data = r.json()
        chunk_results.append(frozenset(c["weaviate_uuid"] for c in data.get("reranked_chunks", [])))
        path_results.append(frozenset(p["path_text"] for p in data.get("reranked_paths", [])))
    return chunk_results, path_results, latencies

def jaccard(a, b):
    if not a and not b:
        return 1.0
    return len(a & b) / len(a | b) if (a | b) else 1.0

def consistency_score(results):
    pairs = list(combinations(results, 2))
    if not pairs:
        return 1.0
    return sum(jaccard(a, b) for a, b in pairs) / len(pairs)

if __name__ == "__main__":
    for q in SME_QUERIES:
        chunk_results, path_results, latencies = run_query(q, n=5)
        print(f"\n[{q['intent']}] {q['query'][:70]}...")
        print(f"  chunk consistency: {consistency_score(chunk_results):.2%}")
        print(f"  path  consistency: {consistency_score(path_results):.2%}")
        print(f"  latency: avg={sum(latencies)/len(latencies):.0f}ms  max={max(latencies):.0f}ms  min={min(latencies):.0f}ms")
