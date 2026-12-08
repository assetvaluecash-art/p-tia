"""Run manifest: everything needed to reproduce a run, with content hashes.

Pins: KF code trees (hash over every .py/.yaml file), the retriever deployment config and
its diff from KF's shipped config, model files, gold files, the harness itself, container
images and library versions. Secrets are never recorded (passwords are redacted).
"""

from __future__ import annotations

import hashlib
import json
import platform
import subprocess
import sys
from datetime import datetime, timezone
from importlib import metadata
from pathlib import Path
from typing import Any

CODE_SUFFIXES = {".py", ".yaml", ".yml", ".sql", ".toml", ".txt"}
SKIP_DIRS = {"__pycache__", ".venv", "logs", "artifacts", "reports", "node_modules", ".git", "PulseEvals", "tests"}


def tree_hash(root: Path, suffixes: set[str] = CODE_SUFFIXES) -> dict[str, Any]:
    files = sorted(p for p in root.rglob("*") if p.is_file() and p.suffix in suffixes
                   and not any(part in SKIP_DIRS for part in p.relative_to(root).parts))
    h = hashlib.sha256()
    for p in files:
        h.update(str(p.relative_to(root)).replace("\\", "/").encode())
        h.update(hashlib.sha256(p.read_bytes()).digest())
    return {"root": str(root), "files": len(files), "sha256": h.hexdigest()}


def model_fingerprint(model_dir: Path) -> dict[str, Any]:
    """Hash small files fully; for weight files hash size + first/last 4 MiB (fast, collision-resistant)."""
    h = hashlib.sha256()
    for p in sorted(x for x in model_dir.rglob("*") if x.is_file() and ".cache" not in x.parts):
        h.update(str(p.relative_to(model_dir)).replace("\\", "/").encode())
        size = p.stat().st_size
        h.update(str(size).encode())
        with p.open("rb") as fh:
            if size <= 16 * 1024 * 1024:
                h.update(fh.read())
            else:
                h.update(fh.read(4 * 1024 * 1024))
                fh.seek(-4 * 1024 * 1024, 2)
                h.update(fh.read())
    return {"dir": str(model_dir), "fingerprint_sha256": h.hexdigest(), "method": "full small files; size+head+tail for weights"}


def docker_images(names: list[str]) -> dict[str, Any]:
    out = {}
    for n in names:
        try:
            r = subprocess.run(["docker", "inspect", "--format", "{{.Config.Image}} {{.Image}}", n],
                               capture_output=True, text=True, timeout=30)
            out[n] = r.stdout.strip() or r.stderr.strip()
        except Exception as exc:  # noqa: BLE001
            out[n] = f"unavailable: {exc}"
    return out


def lib_versions(names: list[str]) -> dict[str, str]:
    out = {}
    for n in names:
        try:
            out[n] = metadata.version(n)
        except metadata.PackageNotFoundError:
            out[n] = "not installed"
    return out


def build_manifest(*, run_id: str, kf_version: str, kf_retriever_root: Path, kf_ingestion_root: Path,
                   staged_retriever_root: Path, harness_root: Path, gold_hashes: dict[str, str],
                   models: dict[str, Path], containers: list[str], config_diff: dict[str, Any],
                   world_summaries: dict[str, Any], settings: dict[str, Any]) -> dict[str, Any]:
    shipped = tree_hash(kf_retriever_root, {".py"})
    staged = tree_hash(staged_retriever_root, {".py"})
    return {
        "run_id": run_id,
        "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "kf_version": kf_version,
        "kf_code": {"retriever_shipped_py": shipped, "retriever_staged_py": staged,
                    "retriever_code_unchanged": shipped["sha256"] == staged["sha256"],
                    "ingestion_tree": tree_hash(kf_ingestion_root)},
        "retriever_deploy_config_diff": config_diff,
        "harness": tree_hash(harness_root / "kfevals", {".py"}),
        "gold": gold_hashes,
        "models": {k: model_fingerprint(v) for k, v in models.items()},
        "containers": docker_images(containers),
        "libraries": lib_versions(["pytrec-eval-terrier", "ranx", "scipy", "statsmodels", "numpy", "presidio-analyzer",
                                   "requests", "PyYAML", "psycopg"]),
        "python": sys.version.split()[0], "platform": platform.platform(),
        "world": world_summaries,
        "settings": settings,
    }


def clean_nan(obj: Any) -> Any:
    """Strict JSON: NaN/inf become null (PostgreSQL jsonb and many readers reject NaN)."""
    import math
    if isinstance(obj, float):
        return None if math.isnan(obj) or math.isinf(obj) else obj
    if isinstance(obj, dict):
        return {k: clean_nan(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [clean_nan(v) for v in obj]
    return obj


def write_json(path: Path, obj: Any) -> str:
    text = json.dumps(clean_nan(obj), indent=1, sort_keys=True, default=str, allow_nan=False)
    path.write_text(text, encoding="utf-8")
    return hashlib.sha256(text.encode()).hexdigest()
