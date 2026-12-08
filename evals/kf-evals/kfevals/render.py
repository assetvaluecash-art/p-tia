"""Render a pack's corpus.yaml into the .docx / .xlsx files KF ingests (one folder per customer).

Rendering is deterministic: core properties carry a fixed timestamp so the same spec
always yields the same document text (file bytes may differ only in zip metadata).
"""

from __future__ import annotations

import datetime as _dt
import json
from pathlib import Path

from docx import Document
from openpyxl import Workbook

from .gold import Pack, sha256_file

_FIXED = _dt.datetime(2026, 12, 1, 0, 0, 0)


def render_pack(pack: Pack, out_dir: Path) -> dict[str, dict[str, str]]:
    """Write every document; return {customer: {file: sha256}}."""
    out: dict[str, dict[str, str]] = {}
    for doc in pack.corpus["documents"]:
        cdir = out_dir / doc["customer"]
        cdir.mkdir(parents=True, exist_ok=True)
        path = cdir / doc["file"]
        if doc["kind"] == "docx":
            _docx(doc, path)
        else:
            _xlsx(doc, path)
        out.setdefault(doc["customer"], {})[doc["file"]] = sha256_file(path)
    (out_dir / "render_manifest.json").write_text(json.dumps(out, indent=2, sort_keys=True), encoding="utf-8")
    return out


def _docx(spec: dict, path: Path) -> None:
    d = Document()
    cp = d.core_properties
    cp.author = "KF-Evals synthetic corpus"
    cp.created = _FIXED
    cp.modified = _FIXED
    cp.title = spec["title"]
    d.add_heading(spec["title"], level=1)
    for sec in spec.get("sections", []):
        d.add_heading(sec["heading"], level=2)
        for p in sec.get("paragraphs", []):
            d.add_paragraph(str(p))
    d.save(str(path))


def _xlsx(spec: dict, path: Path) -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = spec.get("sheet", "Sheet1")
    ws.append(list(spec["columns"]))
    for row in spec["rows"]:
        ws.append([str(v) for v in row])
    wb.properties.creator = "KF-Evals synthetic corpus"
    wb.properties.created = _FIXED
    wb.properties.modified = _FIXED
    wb.save(str(path))
