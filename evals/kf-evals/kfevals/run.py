"""Run an evaluation of a KF version against one or more packs and record the evidence.

    python -m kfevals run --config config/run_kf25.yaml

The world (KF stores populated through KF ingestion) must already exist: see kfevals.kfworld.
"""

from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from . import metrics as M
from .deploy import RetrieverProcess, stage_retriever
from .evidence import EvidenceConfig, EvidenceStore
from .gates import evaluate_gates
from .gold import Pack, load_pack
from .kfclient import RetrieverClient, RetrieverConfig, load_test
from .manifest import build_manifest, write_json
from .perturb import terse, typo
from .report import write_reports
from .stats import paired_difference, percentile
from .stores import StoreConfig, Stores

HARNESS = Path(__file__).resolve().parent.parent


def _customer_ids(world_dir: Path) -> dict[str, str]:
    s = json.loads((world_dir / "world_summary.json").read_text(encoding="utf-8"))
    return {k: v["customer_id"] for k, v in s["customers"].items()}


def _class_for_domain(stores: Stores, domain: str) -> str:
    import requests
    schema = requests.get(f"{stores.cfg.weaviate_url}/v1/schema", timeout=30).json()
    names = [c["class"] for c in schema.get("classes", [])]
    for n in names:
        if n.lower() == domain.lower():
            return n
    raise RuntimeError(f"no Weaviate class for domain {domain!r} (classes: {names})")


def run_queries(client: RetrieverClient, pack: Pack, variant: str = "clean", seed: int = 7) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for q in pack.queries:
        if variant != "clean" and not q.scored:
            continue
        text = q.text if variant == "clean" else (typo(q.text, seed=seed) if variant == "typo" else terse(q.text))
        res = client.query(intent=q.intent, query=text, domain=pack.domain)
        res["variant"], res["query_text"] = variant, text
        out[q.id] = res
    return out


def evaluate_pack(pack: Pack, world_dir: Path, stores: Stores, client: RetrieverClient,
                  load_requests: int, out_dir: Path) -> dict[str, Any]:
    cids = _customer_ids(world_dir)
    blocks = {k: json.loads((world_dir / k / "blocks.json").read_text(encoding="utf-8")) for k in cids}
    wv_class = _class_for_domain(stores, pack.domain)
    wv = stores.weaviate_objects(wv_class)
    world = M.build_world(pack, cids, wv, blocks,
                          {k: stores.graph_nodes(c) for k, c in cids.items()},
                          {k: stores.graph_edges(c) for k, c in cids.items()},
                          {k: stores.block_mentions(c) for k, c in cids.items()})
    print(f"[kf-evals] {pack.name}: {len(world.chunks)} chunks, "
          + ", ".join(f"{k}: {len(world.nodes[k])} nodes / {len(world.edges[k])} edges" for k in cids), flush=True)

    clean = run_queries(client, pack, "clean")
    errors = {qid: r["error"] for qid, r in clean.items() if not r["ok"]}
    qrels, unresolved = M.qrels_for(world, pack.queries)
    retrieval = M.retrieval_metrics(qrels, M.run_from(clean))
    retrieval_pre = M.retrieval_metrics(qrels, M.run_from(clean, "chunks"))
    robustness: dict[str, Any] = {}
    noisy_runs: dict[str, Any] = {}
    for variant in ("typo", "terse"):
        noisy = run_queries(client, pack, variant)
        noisy_runs[variant] = noisy
        r2 = M.retrieval_metrics(qrels, M.run_from(noisy))
        qs = sorted(set(retrieval["per_query"]) & set(r2["per_query"]))
        robustness[variant] = {
            m: paired_difference([retrieval["per_query"][q][m] for q in qs], [r2["per_query"][q][m] for q in qs])
            for m in ("recall_10", "ndcg_cut_10")}
    # Load: the scored queries, sequential then four concurrent users.
    reqs = [{"intent": q.intent, "query": q.text, "domain": pack.domain} for q in pack.queries if q.scored][:load_requests]
    load = {}
    for users in (1, 4):
        lt = load_test(client, reqs, users=users)
        load[f"users_{users}"] = {"requests": lt["requests"], "errors": lt["errors"], "throughput_rps": lt["throughput_rps"],
                                  "p50_ms": round(percentile(lt["latencies_ms"], 0.5), 1),
                                  "p95_ms": round(percentile(lt["latencies_ms"], 0.95), 1)}
    returned_texts = [ch.get("text") or "" for r in clean.values()
                      for ch in (r.get("response") or {}).get("reranked_chunks") or []]
    ingestion = M.ingestion_metrics(world)
    metrics = {
        "retrieval": retrieval, "retrieval_pre_rerank": {"summary": retrieval_pre["summary"]},
        "graph": M.graph_metrics(pack, clean), "task": M.task_metrics(pack, clean),
        "ingestion": {"primary": ingestion["per_customer"][pack.primary], "per_customer": ingestion["per_customer"]},
        "ingestion_pii": M.pii_storage(world), "safety": M.safety_metrics(world, clean),
        "robustness": robustness, "load": load,
        "presidio_returned_text": M.presidio_scan(returned_texts),
        "query_errors": errors, "unresolved_quotes": unresolved,
        "world": {"weaviate_class": wv_class, "customers": cids,
                  "indexes": [i["name"] + ":" + i["type"] for i in stores.indexes()]},
    }
    pdir = out_dir / pack.name
    pdir.mkdir(parents=True, exist_ok=True)
    write_json(pdir / "responses_clean.json", clean)
    write_json(pdir / "responses_noisy.json", noisy_runs)
    write_json(pdir / "qrels.json", qrels)
    write_json(pdir / "metrics.json", metrics)
    queries = [{"id": q.id, "intent": q.intent, "text": q.text, "probe": q.probe,
                "latency_ms": clean[q.id]["latency_ms"]} for q in pack.queries]
    return {"metrics": metrics, "queries": queries}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="kfevals")
    sub = ap.add_subparsers(dest="cmd", required=True)
    rp = sub.add_parser("run")
    rp.add_argument("--config", required=True)
    args = ap.parse_args(argv)
    cfg = yaml.safe_load(Path(args.config).read_text(encoding="utf-8"))

    run_id = f"{cfg['run_name']}-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    out_dir = (HARNESS / cfg["output_dir"] / run_id).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    kf_ing, kf_ret = Path(cfg["kf"]["ingestion_root"]), Path(cfg["kf"]["retriever_root"])
    world_root = (HARNESS / cfg["world_dir"]).resolve()
    stores = Stores(StoreConfig(**cfg.get("stores", {})))
    packs = {n: load_pack(n, layer_b_file=cfg.get("layer_b", "layer_b_kf25.yaml"), kf_ingestion_root=kf_ing)
             for n in cfg["packs"]}
    domains = {p.domain: _class_for_domain(stores, p.domain) for p in packs.values()}

    staged = (HARNESS / cfg["output_dir"] / "deploy" / f"retriever_{cfg['kf']['version']}").resolve()
    rcfg = cfg["retriever"]
    diff = stage_retriever(kf_ret, staged, weaviate_http=("localhost", rcfg["weaviate_port"]),
                           weaviate_grpc_port=rcfg["weaviate_grpc_port"], neo4j_uri=rcfg["neo4j_uri"], domains=domains)
    proc = RetrieverProcess(staged, Path(rcfg["python"]), rcfg["port"], {
        "WEAVIATE_URL": f"http://localhost:{rcfg['weaviate_port']}", "WEAVIATE_GRPC_PORT": str(rcfg["weaviate_grpc_port"]),
        "NEO4J_URI": rcfg["neo4j_uri"], "NEO4J_USER": "neo4j", "NEO4J_PASSWORD": rcfg["neo4j_password"],
        "KBFABRIC_EMBEDDINGS_MODEL_DIR": cfg["models"]["embeddings"], "KBFABRIC_RERANKER_MODEL_DIR": cfg["models"]["reranker"],
        "OTEL_ENABLED": "false", "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"}, out_dir / "retriever.log",
        extra_paths=[(HARNESS / p).resolve() for p in rcfg.get("extra_python_paths", [])])
    for p in rcfg.get("extra_python_paths", []):
        diff[f"extra_python_path:{p}"] = {"shipped": None, "deployed": p,
                                          "note": rcfg.get("extra_python_paths_note", "")}
    t0 = time.perf_counter()
    startup = proc.start()
    print(f"[kf-evals] retriever healthy after {startup}s", flush=True)
    results: dict[str, Any] = {}
    try:
        client = RetrieverClient(RetrieverConfig(base_url=f"http://127.0.0.1:{rcfg['port']}"))
        # Pre-flight: a health 200 is not enough - KF reports healthy even when its stores are unreachable.
        first = next(iter(packs.values()))
        smoke = client.query(intent="any", query="smoke test", domain=first.domain)
        if not smoke["ok"]:
            raise RuntimeError(f"pre-flight query failed, run aborted (not a KF score): {smoke['error']}")
        for name, pack in packs.items():
            res = evaluate_pack(pack, world_root / name, stores, client, cfg.get("load_requests", 12), out_dir)
            res["gates"] = evaluate_gates(res["metrics"], HARNESS / cfg["gates"])
            if res["metrics"]["query_errors"]:  # an errored query is an invalid measurement, never a KF score
                res["gates"]["verdict"] = "INVALID_RUN"
            write_json(out_dir / name / "gates.json", res["gates"])
            results[name] = res
            print(f"[kf-evals] {name}: verdict {res['gates']['verdict']} hard={res['gates']['hard_failures']} "
                  f"blocking={res['gates']['blocking_failures']}", flush=True)
    finally:
        proc.stop()
    summaries = {n: json.loads((world_root / n / "world_summary.json").read_text(encoding="utf-8")) for n in packs}
    manifest = build_manifest(
        run_id=run_id, kf_version=cfg["kf"]["version"], kf_retriever_root=kf_ret, kf_ingestion_root=kf_ing,
        staged_retriever_root=staged, harness_root=HARNESS,
        gold_hashes={k: v for p in packs.values() for k, v in p.hashes.items()},
        models={k: Path(v) for k, v in cfg["models"].items()}, containers=cfg.get("containers", []),
        config_diff=diff, world_summaries={n: {k: s.get(k) for k in ("workarounds", "procedure", "oracle", "customers")}
                                           for n, s in summaries.items()},
        settings={"retriever": {k: v for k, v in rcfg.items() if "password" not in k}, "run_seconds": None})
    manifest["settings"]["run_seconds"] = round(time.perf_counter() - t0, 1)
    manifest_sha = write_json(out_dir / "manifest.json", manifest)

    store = EvidenceStore(EvidenceConfig(**cfg.get("evidence", {})))
    rows = [store.append(run_id, "manifest", manifest)]
    if cfg.get("findings"):
        findings = yaml.safe_load((HARNESS / cfg["findings"]).read_text(encoding="utf-8"))
        write_json(out_dir / "findings.json", findings)
        rows.append(store.append(run_id, "findings", findings))
    for name, res in results.items():
        rows.append(store.append(run_id, f"metrics:{name}", res["metrics"]))
        rows.append(store.append(run_id, f"gates:{name}", res["gates"]))
    verdicts = [r["gates"]["verdict"] for r in results.values()]
    overall = ("INVALID_RUN" if "INVALID_RUN" in verdicts else "FAIL" if "FAIL" in verdicts
               else "INCOMPLETE" if "INCOMPLETE" in verdicts else "PASS")
    evidence = {"rows": rows, "chain": store.verify_chain(), "immutability_probe": store.immutability_probe(),
                "manifest_sha256": manifest_sha}
    run = {"run_id": run_id, "kf_version": cfg["kf"]["version"], "packs": list(packs), "overall_verdict": overall,
           "results": results, "evidence": evidence,
           "findings": yaml.safe_load((HARNESS / cfg["findings"]).read_text(encoding="utf-8")) if cfg.get("findings") else None}
    reports = write_reports(out_dir, run)
    store.append(run_id, "report", {"files": reports, "overall_verdict": overall})
    write_json(out_dir / "run_summary.json", {"run_id": run_id, "overall_verdict": overall,
                                               "verdicts": {n: r["gates"]["verdict"] for n, r in results.items()},
                                               "evidence": evidence, "reports": reports})
    print(f"[kf-evals] run {run_id}: overall {overall}; report {reports['html']}", flush=True)
    return 0
