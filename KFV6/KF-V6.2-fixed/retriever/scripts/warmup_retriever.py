"""
Warm up the HybridRetriever: load embedding + reranker models and run a
throwaway query to establish DB connections, before real traffic arrives.

Why this matters: observed today, cold start vs warm — first query in a
fresh process averaged ~9-12s, subsequent queries in the same process
averaged ~4-6s. The difference is model loading (~1-2s each for embedder
and reranker) plus first-connection overhead to Weaviate/Neo4j, all paid
lazily on the first real request unless warmed up ahead of time.

Usage:
  python scripts/warmup_retriever.py                 # local dev warm-up
  (also called from api.py's startup lifespan — see _lifespan)
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "custom_ml"))

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever

WARMUP_QUERY = "system configuration change impact assessment"


def warmup(retriever: HybridRetriever | None = None) -> HybridRetriever:
    """Loads models and runs one throwaway query. Returns the retriever
    (reused if passed in, created fresh otherwise) so callers can keep
    using the now-warm instance rather than discard it."""
    t0 = time.perf_counter()
    owns_retriever = retriever is None
    if retriever is None:
        retriever = HybridRetriever()
    load_time = time.perf_counter() - t0

    t0 = time.perf_counter()
    try:
        retriever.retrieve(
            intent="any",
            query=WARMUP_QUERY,
            domain=None,
            top_k_semantic=1,
            top_k_graph=1,
        )
    except Exception as e:
        print(f"[warmup] warning: warm-up query failed ({e}) — models are still loaded, continuing")
    query_time = time.perf_counter() - t0

    print(f"[warmup] model load: {load_time:.2f}s | warm-up query: {query_time:.2f}s | total: {load_time + query_time:.2f}s")
    return retriever


if __name__ == "__main__":
    r = warmup()
    r.close()
    print("[warmup] complete — retriever is warm and ready.")
