#!/usr/bin/env python
"""Load (or refresh) the CapabilitySpine RAG index in Weaviate.

Embeds the capability taxonomy of every industry under config/industries once,
with the configured ingestion embedding model: banking from capability_context_v6.jsonl
(26 product lines, 108 Functions, 1,031 SubFunctions, with descriptions); other
industries from config/industries/<industry>/capability_context.jsonl when present,
else from their taxonomy names. Re-running only embeds new or changed records.

Usage:
    python scripts/load_capability_store.py
    python scripts/load_capability_store.py --search "Private Banking and Wealth Management" "KYC must be clear before onboarding"
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--search", nargs=2, metavar=("PRODUCT_LINE", "TEXT"),
                        help="after loading, show the retrieved capabilities for one text")
    parser.add_argument("--industry", default="banking", help="industry for --search (default: banking)")
    args = parser.parse_args()

    from kbfabric_ingest.ingest.v6_context.capability_store import (
        CLASS_NAME,
        build_retrieved_context,
        get_capability_store,
    )

    started = time.time()
    store = get_capability_store()  # creates the class and embeds what is missing
    stats = store.ensure()          # second pass: reports the steady state
    print(json.dumps({"class": CLASS_NAME, **stats, "seconds": round(time.time() - started, 1)}))

    if args.search:
        product_line, text = args.search
        hits = store.search(product_line, text, industry=args.industry)
        for level in ("subfunctions", "functions"):
            for hit in hits[level]:
                print(f"{level[:-1]:<12} {hit['similarity']:.3f}  {hit['name']}")
        print("\n" + build_retrieved_context(product_line, hits, industry=args.industry))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
