#!/usr/bin/env python3
"""Quick smoke test for the reranking client.

Usage (from kbfabric-hybrid-retriever/):
    PYTHONPATH=. python -m custom_ml.reranking.test_reranking
"""

import sys
import os

sys.path.insert(0, os.path.abspath(os.path.dirname(__file__) + "/../.."))

from custom_ml.reranking.reranker_client import RerankerClient


def main():
    print("=" * 60)
    print("CrossEncoder Reranker Test (mmarco-mMiniLMv2-L12-H384-v1)")
    print("=" * 60)

    client = RerankerClient()
    client.load_model()

    query = "What are the ESG compliance requirements for portfolio rebalancing?"

    documents = [
        "The weather today is sunny with a chance of rain.",
        "ESG rebalancing requires compliance with environmental, social, and governance standards.",
        "Portfolio optimization algorithms use mean-variance analysis.",
        "ESG compliance for portfolio management includes carbon footprint assessment.",
        "The stock market closed higher today on positive earnings reports.",
        "Rebalancing triggers when drift exceeds threshold bands defined in client profiles.",
    ]

    print(f"\nQuery: {query}")
    print(f"\nReranking {len(documents)} documents...")

    results = client.rerank(query, documents)

    print(f"\nReranked Results:")
    for rank, (orig_idx, doc, score) in enumerate(results, 1):
        print(f"  #{rank} [Score: {score:.4f}] (orig #{orig_idx+1})")
        print(f"      {doc[:70]}...")

    stats = client.get_load_stats()
    print(f"\nLoad stats: {stats}")
    print("\n" + "=" * 60)
    print("TEST PASSED")
    print("=" * 60)


if __name__ == "__main__":
    main()
