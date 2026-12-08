"""Stage and run KF's hybrid retriever for an eval, without changing a line of KF code.

KF reads its domain list from config/kbfabric.yaml inside the package (no override path),
so the harness copies the retriever tree and writes a deployment config into the copy:
local store addresses, and any pack domain missing from the shipped list (KF 2.5 ships
banking domains only). The .py tree hash of the copy is checked against the original, and
the config diff is recorded in the run manifest.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any

import requests
import yaml

IGNORE = shutil.ignore_patterns("PulseEvals", "tests", "logs", "__pycache__", "*.pyc", ".venv")


def stage_retriever(src: Path, dst: Path, *, weaviate_http: tuple[str, int], weaviate_grpc_port: int,
                    neo4j_uri: str, domains: dict[str, str]) -> dict[str, Any]:
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=IGNORE)
    cfg_path = dst / "config" / "kbfabric.yaml"
    shipped = yaml.safe_load((src / "config" / "kbfabric.yaml").read_text(encoding="utf-8"))
    cfg = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
    diff: dict[str, Any] = {}
    host, port = weaviate_http
    for k, v in {"host": host, "port": port, "url": f"http://{host}:{port}", "grpc_port": weaviate_grpc_port}.items():
        if cfg["weaviate"].get(k) != v:
            diff[f"weaviate.{k}"] = {"shipped": shipped["weaviate"].get(k), "deployed": v}
            cfg["weaviate"][k] = v
    if cfg["neo4j"].get("uri") != neo4j_uri:
        diff["neo4j.uri"] = {"shipped": shipped["neo4j"].get("uri"), "deployed": neo4j_uri}
        cfg["neo4j"]["uri"] = neo4j_uri
    diff["neo4j.password"] = {"shipped": "<redacted>", "deployed": "<redacted, from NEO4J_PASSWORD>"}
    for dom, store in domains.items():
        if dom not in cfg["domains"]:
            cfg["domains"][dom] = {"store_name": store}
            diff[f"domains.{dom}"] = {"shipped": None, "deployed": {"store_name": store},
                                      "note": "domain not registered in the shipped retriever config"}
    cfg_path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    diff["PYTHONPATH"] = {"shipped": "<project dir> (start_hybrid_retriever.sh)",
                          "deployed": "<project dir>;<project dir>/custom_ml",
                          "note": "custom_ml is nested one level deep; the shipped start script cannot import it"}
    return diff


class RetrieverProcess:
    def __init__(self, staged: Path, python: Path, port: int, env: dict[str, str], log_path: Path,
                 extra_paths: list[Path] | None = None) -> None:
        self.staged, self.python, self.port, self.env, self.log_path = staged, python, port, env, log_path
        self.extra_paths = [Path(p) for p in extra_paths or []]
        self.proc: subprocess.Popen | None = None

    def start(self, timeout_s: float = 600.0) -> float:
        # KF 2.5 ships custom_ml nested one level deep (retriever/custom_ml/custom_ml); its own start
        # script (PYTHONPATH=<project>) cannot import it, so the inner folder's parent is added too.
        pythonpath = os.pathsep.join([str(p) for p in self.extra_paths] +
                                     [str(self.staged), str(self.staged / "custom_ml")])
        env = {**os.environ, **self.env, "PYTHONPATH": pythonpath, "PYTHONIOENCODING": "utf-8"}
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        log = self.log_path.open("w", encoding="utf-8")
        t0 = time.perf_counter()
        self.proc = subprocess.Popen([str(self.python), "-m", "uvicorn", "kbfabric_hybrid_retriever.api:app",
                                      "--host", "127.0.0.1", "--port", str(self.port)],
                                     cwd=str(self.staged), env=env, stdout=log, stderr=subprocess.STDOUT)
        url = f"http://127.0.0.1:{self.port}/v2/retriever/health"
        while time.perf_counter() - t0 < timeout_s:
            if self.proc.poll() is not None:
                raise RuntimeError(f"retriever exited with code {self.proc.returncode}; see {self.log_path}")
            try:
                if requests.get(url, timeout=5).status_code == 200:
                    return round(time.perf_counter() - t0, 1)
            except requests.RequestException:
                pass
            time.sleep(2)
        raise TimeoutError(f"retriever not healthy after {timeout_s}s; see {self.log_path}")

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=30)
            except subprocess.TimeoutExpired:
                self.proc.kill()
