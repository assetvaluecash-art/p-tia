"""HTTP client for KF's hybrid retriever (POST /v2/retriever/query), plus a small load runner.

The request carries exactly the fields KF's QueryRequest accepts. KF 2.5 and V6 have no
customer or tenant field, so the harness cannot ask the retriever to scope a query; it
records the customer it *meant* and checks every returned item's owner afterwards.
"""

from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any

import requests


@dataclass
class RetrieverConfig:
    base_url: str = "http://127.0.0.1:6302"
    top_k_semantic: int = 10
    top_k_graph: int = 10
    timeout_s: float = 300.0


class RetrieverClient:
    def __init__(self, cfg: RetrieverConfig) -> None:
        self.cfg = cfg
        self.http = requests.Session()

    def health(self) -> dict[str, Any]:
        r = self.http.get(f"{self.cfg.base_url}/v2/retriever/health", timeout=30)
        r.raise_for_status()
        return r.json()

    def query(self, *, intent: str, query: str, domain: str) -> dict[str, Any]:
        payload = {"intent": intent, "query": query, "domain": domain,
                   "top_k_semantic": self.cfg.top_k_semantic, "top_k_graph": self.cfg.top_k_graph}
        t0 = time.perf_counter()
        try:
            r = self.http.post(f"{self.cfg.base_url}/v2/retriever/query", json=payload, timeout=self.cfg.timeout_s)
            elapsed = (time.perf_counter() - t0) * 1000.0
            body: dict[str, Any] = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
            return {"ok": r.status_code == 200, "status": r.status_code, "latency_ms": round(elapsed, 1),
                    "request": payload, "response": body,
                    "error": None if r.status_code == 200 else (body.get("detail") or r.text[:500])}
        except requests.RequestException as exc:
            return {"ok": False, "status": None, "latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
                    "request": payload, "response": {}, "error": f"{type(exc).__name__}: {exc}"}


def load_test(client: RetrieverClient, requests_: list[dict[str, str]], *, users: int, rounds: int = 1) -> dict[str, Any]:
    """Fire requests_ * rounds with `users` concurrent workers; return per-request latencies."""
    jobs = [r for _ in range(rounds) for r in requests_]
    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=users) as pool:
        results = list(pool.map(lambda r: client.query(**r), jobs))
    wall = time.perf_counter() - t0
    return {"users": users, "requests": len(jobs), "wall_s": round(wall, 2),
            "throughput_rps": round(len(jobs) / wall, 3) if wall > 0 else None,
            "latencies_ms": [x["latency_ms"] for x in results],
            "errors": sum(1 for x in results if not x["ok"])}
