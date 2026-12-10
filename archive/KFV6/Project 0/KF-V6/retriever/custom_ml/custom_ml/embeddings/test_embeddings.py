#!/usr/bin/env python3
"""Quick smoke test for the embeddings client.

Usage (from kbfabric-hybrid-retriever/):
    PYTHONPATH=. python -m custom_ml.embeddings.test_embeddings
"""

import sys
import os

sys.path.insert(0, os.path.abspath(os.path.dirname(__file__) + "/../.."))

import numpy as np
from custom_ml.embeddings.embeddings_client import EmbeddingsClient


def main():
    print("=" * 60)
    print("Embeddings Client Test (Snowflake Arctic Embed L v2.0)")
    print("=" * 60)

    client = EmbeddingsClient()
    client.load_model()

    test_texts = [
        "The portfolio shows strong ESG compliance metrics.",
        "Risk assessment for derivative instruments requires careful analysis.",
        "Letter of Credit issuance follows UCP 600 guidelines.",
    ]

    print(f"\nEncoding {len(test_texts)} test texts...")
    vectors = client.encode(test_texts)

    print(f"\nResults:")
    for i, (text, vec) in enumerate(zip(test_texts, vectors)):
        print(f"  [{i+1}] Text: {text[:50]}...")
        print(f"      Dimension: {len(vec)}, First 5: {[round(v, 4) for v in vec[:5]]}")

    vec1 = np.array(vectors[0])
    vec2 = np.array(vectors[1])
    similarity = float(np.dot(vec1, vec2) / (np.linalg.norm(vec1) * np.linalg.norm(vec2)))
    print(f"\nCosine similarity between text 1 and 2: {similarity:.4f}")

    stats = client.get_load_stats()
    print(f"\nLoad stats: {stats}")
    print("\n" + "=" * 60)
    print("TEST PASSED")
    print("=" * 60)


if __name__ == "__main__":
    main()
