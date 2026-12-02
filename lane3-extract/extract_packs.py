"""YAML extract packs — role synonyms, families, ID joins (general candidate extract).

Packs replace hardcoded-only HEADER_ROLES as the synonym SoR. Induction uses
cell-shape hints when headers are unknown. Never invents governed Requirement IDs.
"""
from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from kf_core.settings import ROOT, settings

_EXTRACT_DIRS = (
    settings.config_dir / "extract",
    ROOT / "config" / "extract",
)


def _first_existing(*names: str) -> Path | None:
    for d in _EXTRACT_DIRS:
        for name in names:
            p = d / name
            if p.is_file():
                return p
    return None


@lru_cache(maxsize=1)
def load_roles_pack() -> dict[str, Any]:
    path = _first_existing("roles.yaml")
    if not path:
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return data if isinstance(data, dict) else {}


@lru_cache(maxsize=1)
def load_families_pack() -> dict[str, Any]:
    path = _first_existing("families.yaml")
    if not path:
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return data if isinstance(data, dict) else {}


@lru_cache(maxsize=1)
def load_joins_pack() -> dict[str, Any]:
    path = _first_existing("joins.yaml")
    if not path:
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return data if isinstance(data, dict) else {}


def clear_extract_pack_caches() -> None:
    load_roles_pack.cache_clear()
    load_families_pack.cache_clear()
    load_joins_pack.cache_clear()
    role_synonym_index.cache_clear()


@lru_cache(maxsize=1)
def role_synonym_index() -> dict[str, frozenset[str]]:
    """role → frozenset of normalized synonyms from pack (fallback empty)."""
    roles = (load_roles_pack().get("roles") or {}) if load_roles_pack() else {}
    out: dict[str, frozenset[str]] = {}
    for role, meta in roles.items():
        if not isinstance(meta, dict):
            continue
        syns = {_norm(s) for s in (meta.get("synonyms") or []) if s}
        if syns:
            out[str(role)] = frozenset(syns)
    return out


def _norm(h: str) -> str:
    return re.sub(r"\s+", " ", (h or "").strip().lower())


def cell_shape_score(role: str, samples: list[str]) -> float:
    """Fraction of sample cells matching role's cell_shapes (0..1)."""
    pack = load_roles_pack()
    roles = pack.get("roles") or {}
    patterns = pack.get("cell_shape_patterns") or {}
    meta = roles.get(role) if isinstance(roles, dict) else None
    if not isinstance(meta, dict):
        return 0.0
    shape_names = list(meta.get("cell_shapes") or [])
    if not shape_names or not samples:
        return 0.0
    compiled: list[re.Pattern[str]] = []
    for name in shape_names:
        pat = patterns.get(name)
        if pat:
            try:
                compiled.append(re.compile(str(pat)))
            except re.error:
                continue
    if not compiled:
        return 0.0
    hits = 0
    n = 0
    for s in samples[:12]:
        t = (s or "").strip()
        if not t:
            continue
        n += 1
        if any(c.search(t) for c in compiled):
            hits += 1
    return hits / n if n else 0.0


def induce_header_roles(
    headers: list[str],
    *,
    sample_rows: list[list[str]] | None = None,
    base_map: dict[str, int] | None = None,
) -> dict[str, int]:
    """Fill missing roles by cell-shape induction (never overrides base_map)."""
    out = dict(base_map or {})
    index = role_synonym_index()
    rows = sample_rows or []
    for i, raw in enumerate(headers):
        h = _norm(raw)
        if not h:
            continue
        # Already bound via synonym?
        already = any(out.get(r) == i for r in out)
        if already:
            continue
        samples = []
        for row in rows[:15]:
            if i < len(row) and (row[i] or "").strip():
                samples.append(str(row[i]))
        if not samples:
            continue
        best_role = None
        best = 0.0
        for role in index:
            if role in out:
                continue
            score = cell_shape_score(role, samples)
            # Prefer path/url columns for URL-like cells
            if role in ("path", "system") and score >= 0.5:
                score += 0.1
            if score > best and score >= 0.45:
                best = score
                best_role = role
        if best_role:
            out[best_role] = i
    # Alias: path role also fills system for API tables if system missing
    if "path" in out and "system" not in out:
        out["system"] = out["path"]
    return out


def is_quarantine_document(
    *,
    filename: str | None = None,
    headers: list[str] | None = None,
    sheet_names: list[str] | None = None,
) -> tuple[bool, str | None]:
    """True if document matches quarantine family (Factsheet / GraphDB Inputs)."""
    fams = (load_families_pack().get("families") or {}) if load_families_pack() else {}
    name = (filename or "").lower()
    hdr = " ".join(_norm(h) for h in (headers or []))
    sheets = " ".join((s or "").lower() for s in (sheet_names or []))
    blob = f"{name} {hdr} {sheets}"
    for fam_id, meta in fams.items():
        if not str(fam_id).startswith("quarantine"):
            continue
        if not isinstance(meta, dict):
            continue
        for tok in meta.get("filename_any") or []:
            if str(tok).lower() in name:
                return True, str(fam_id)
        for tok in meta.get("header_any") or []:
            if str(tok).lower() in hdr or str(tok).lower() in blob:
                return True, str(fam_id)
    return False, None


def resolve_join_id(raw: str) -> str:
    """Map alias requirement/story IDs to canonical (exact pack first)."""
    v = (raw or "").strip()
    if not v:
        return v
    pack = load_joins_pack()
    exact = pack.get("exact") or {}
    # try raw and normalized keys
    for key in (v, v.upper(), v.upper().replace(" ", "-")):
        if key in exact:
            return str(exact[key])
        # case-insensitive exact
        for ek, ev in exact.items():
            if str(ek).upper() == key.upper():
                return str(ev)
    # multi-line cells: map each token
    if "\n" in v:
        parts = [resolve_join_id(p.strip()) for p in v.splitlines() if p.strip()]
        return "\n".join(parts) if parts else v
    return v


def load_joins_from_csv(path: str | Path) -> int:
    """Merge story_id,requirement_id CSV into exact joins (runtime; for tests/ops)."""
    import csv

    p = Path(path)
    if not p.is_file():
        return 0
    pack = dict(load_joins_pack())
    exact = dict(pack.get("exact") or {})
    n = 0
    with p.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            lower = {str(k).lower().strip(): v for k, v in row.items() if k}
            story = str(lower.get("story_id") or lower.get("story") or "").strip()
            req = str(lower.get("requirement_id") or lower.get("fr") or "").strip()
            if story and req:
                exact[story] = req
                exact[story.upper()] = req
                n += 1
    pack["exact"] = exact
    # mutate cache by clearing and monkeypatching is hard — write side file for session
    # Instead update in-memory via cache clear + module-level override
    _JOIN_OVERRIDE["exact"] = exact
    clear_extract_pack_caches()
    return n


_JOIN_OVERRIDE: dict[str, Any] = {}


def get_exact_joins() -> dict[str, str]:
    base = dict((load_joins_pack().get("exact") or {}))
    base.update(_JOIN_OVERRIDE.get("exact") or {})
    return {str(k): str(v) for k, v in base.items()}


def resolve_join_id_live(raw: str) -> str:
    v = (raw or "").strip()
    if not v:
        return v
    exact = get_exact_joins()
    for key in (v, v.upper(), v.upper().replace(" ", "-")):
        if key in exact:
            return exact[key]
        for ek, ev in exact.items():
            if str(ek).upper() == key.upper():
                return ev
    if "\n" in v:
        return "\n".join(resolve_join_id_live(p.strip()) for p in v.splitlines() if p.strip())
    return v
