"""Check a worker's input files against the run's source manifest (KF-V6.2-fixed, plan A4).

At submission the API records every input file with its size and SHA-256 (the run's
``source_manifest_json``). Before parsing, the worker compares the files it can see with
that list, so an incomplete copy to a remote Ray worker, or a file changed after
submission, stops the run instead of producing a partial knowledge graph.
"""
from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_inputs(manifest: dict[str, Any] | None, input_dir: Path) -> list[str]:
    """Problems found; an empty list means every recorded file is present and unchanged.

    Only manifests with a complete inventory can be checked; others return no problems.
    """
    if not isinstance(manifest, dict) or not manifest.get("inventory_complete"):
        return []
    files = manifest.get("files")
    if not isinstance(files, list):
        return ["the source manifest has no file list"]
    root = Path(input_dir).resolve()
    problems: list[str] = []
    for item in files:
        name = item.get("name") if isinstance(item, dict) else None
        if not name:
            problems.append("a source manifest entry has no file name")
            continue
        path = (root / name).resolve()
        if not path.is_relative_to(root):
            problems.append(f"{name}: outside the input folder")
            continue
        if not path.is_file():
            problems.append(f"{name}: missing")
            continue
        size = item.get("size_bytes")
        if size is not None and path.stat().st_size != size:
            problems.append(f"{name}: {path.stat().st_size} bytes, {size} recorded")
            continue
        expected = item.get("sha256")
        if expected and file_sha256(path) != expected:
            problems.append(f"{name}: content differs from the submitted file")
    return problems
