"""Fetch OpenAPI from allowed hosts for gateway merge (Wave 10)."""
from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

import httpx

from kf_ingest.openapi_plugin import parse_openapi


def _host_allowed(url: str, allow_hosts: list[str]) -> bool:
    host = (urlparse(url).hostname or "").lower()
    if not host:
        return False
    for ah in allow_hosts or []:
        ah = (ah or "").lower()
        if host == ah or host.endswith("." + ah):
            return True
    return False


def fetch_openapi_draft(url: str, *, allow_hosts: list[str] | None = None, timeout: float = 15.0) -> dict[str, Any] | None:
    """GET openapi URL; return parse_openapi draft or None on skip/failure."""
    allow = list(allow_hosts or ["localhost", "127.0.0.1"])
    if not _host_allowed(url, allow):
        return None
    try:
        with httpx.Client(timeout=timeout, follow_redirects=True) as client:
            resp = client.get(url)
            resp.raise_for_status()
            text = resp.text
    except Exception:
        return None
    if not text.strip():
        return None
    return parse_openapi(raw_text=text)


def merge_entity_drafts(primary: dict[str, Any], secondary: dict[str, Any]) -> dict[str, Any]:
    """Merge entities/chunks; dedupe ApiEndpoint by method+path properties."""
    ents = list(primary.get("entities") or [])
    chunks = list(primary.get("chunks") or [])
    seen_ep: set[tuple[str, str]] = set()
    for e in ents:
        if e.get("type") == "ApiEndpoint":
            props = e.get("properties") or {}
            seen_ep.add((str(props.get("method") or ""), str(props.get("path") or "")))
    for e in secondary.get("entities") or []:
        if e.get("type") == "ApiEndpoint":
            props = e.get("properties") or {}
            key = (str(props.get("method") or ""), str(props.get("path") or ""))
            if key in seen_ep:
                continue
            seen_ep.add(key)
        ents.append(e)
    chunks.extend(secondary.get("chunks") or [])
    out = dict(primary)
    out["entities"] = ents
    out["chunks"] = chunks
    oas_note = secondary.get("source") or "openapi"
    out["oas_merged_from"] = oas_note
    return out
