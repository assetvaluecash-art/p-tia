#!/usr/bin/env python3
"""Launch the KBFabric Hybrid Retriever API on port 6002 (same as ingestion).

Preferred: use the ingestion process — routes are mounted at /v2/retriever.
This script is for standalone runs only.

Usage (from KF-V2/retriever/):
    PYTHONPATH=. python scripts/start_retriever.py
    PYTHONPATH=. python scripts/start_retriever.py --port 6002

Swagger UI:  http://localhost:6002/docs
Health:      http://localhost:6002/v2/retriever/health
Query:       POST http://localhost:6002/v2/retriever/query
"""

import argparse
import os
import sys

_ROOT = os.path.abspath(os.path.dirname(__file__) + "/..")
sys.path.insert(0, _ROOT)
sys.path.insert(0, os.path.join(_ROOT, "custom_ml"))

import uvicorn

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="KBFabric Hybrid Retriever API")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address")
    parser.add_argument("--port", type=int, default=6002, help="Listen port")
    args = parser.parse_args()

    # KF-V2 store defaults; prefer V3_* from shared repo-root env when set.
    if (os.environ.get("V3_WEAVIATE_URL") or "").strip():
        os.environ["WEAVIATE_URL"] = os.environ["V3_WEAVIATE_URL"].strip()
    else:
        os.environ.setdefault("WEAVIATE_URL", "http://192.168.68.17:8089")
    if (os.environ.get("V3_NEO4J_URI") or "").strip():
        os.environ["NEO4J_URI"] = os.environ["V3_NEO4J_URI"].strip()
    else:
        os.environ.setdefault("NEO4J_URI", "bolt://192.168.68.17:7689")
    if (os.environ.get("V3_NEO4J_PASSWORD") or "").strip():
        os.environ["NEO4J_PASSWORD"] = os.environ["V3_NEO4J_PASSWORD"].strip()
    else:
        os.environ.setdefault("NEO4J_PASSWORD", "YourNewStrongPassword123")
    os.environ.setdefault("NEO4J_USER", "neo4j")

    uvicorn.run(
        "kbfabric_hybrid_retriever.api:app",
        host=args.host,
        port=args.port,
        log_level="info",
        reload=False,
    )
