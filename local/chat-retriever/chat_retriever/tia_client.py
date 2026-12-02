"""A thin client for the TIA endpoints the retriever reads. Nothing here changes TIA: every call is a query.

The two POSTs (`/query/tia/resolve`, `/query/tia`) are lookups too: the first resolves exact identifiers, the second returns a finished
report. The caller's own bearer token is passed through, so TIA's per-repository permissions decide what is visible.

`RecordingClient` and `ReplayClient` store and replay the answers (tests run on a recording, with no server).
"""
from __future__ import annotations

import gzip
import hashlib
import json
from pathlib import Path
from typing import Any, Optional

import httpx


class TiaError(Exception):
    """TIA answered with an error status, or could not be reached (status 0)."""

    def __init__(self, status: int, detail: str):
        super().__init__(f"TIA answered {status}: {detail}" if status else f"TIA could not be reached: {detail}")
        self.status = status
        self.detail = detail


def _key(method: str, path: str, params: Optional[dict], body: Optional[dict]) -> str:
    clean = {k: v for k, v in sorted((params or {}).items()) if v is not None}
    return json.dumps([method, path, clean, body], sort_keys=True, separators=(",", ":"))


class TiaClient:
    def __init__(self, base_url: str, token: Optional[str] = None, timeout: float = 30.0,
                 transport: Optional[httpx.BaseTransport] = None):
        self.base_url = base_url.rstrip("/")
        self._token = token or None
        headers = {"Accept": "application/json"}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        self._http = httpx.Client(base_url=self.base_url, headers=headers, timeout=timeout, transport=transport)

    @property
    def fingerprint(self) -> str:
        """Identifies the server and the caller without holding the token: what a cache may be shared by."""
        return hashlib.sha256(f"{self.base_url}\n{self._token or ''}".encode()).hexdigest()[:16]

    def close(self) -> None:
        self._http.close()

    def _request(self, method: str, path: str, params: Optional[dict] = None, body: Optional[dict] = None) -> Any:
        params = {k: v for k, v in (params or {}).items() if v is not None}
        try:
            r = self._http.request(method, path, params=params, json=body)
        except httpx.HTTPError as e:
            raise TiaError(0, f"{type(e).__name__}: {e}") from e
        if r.status_code >= 400:
            try:
                detail = r.json().get("detail")
            except (ValueError, AttributeError):
                detail = None
            raise TiaError(r.status_code, str(detail if detail is not None else r.text[:300]))
        try:
            return r.json()
        except ValueError as e:
            raise TiaError(r.status_code, "the answer was not JSON") from e

    # ---- the graph -------------------------------------------------------------------------------------------------------------
    def graph_head(self) -> Optional[str]:
        """The id of the current graph version (None before the first scan)."""
        head = self._request("GET", "/api/v1/graph/versions", {"limit": 1}).get("head")
        return head.get("graph_id") if head else None

    def graph_view(self, level: str = "function", repos: Optional[str] = None, limit: int = 5000) -> dict:
        return self._request("GET", "/api/v1/graph", {"level": level, "repos": repos, "limit": limit})

    def graph_query(self, question: str, component: str, repository: Optional[str] = None, limit: int = 200) -> dict:
        return self._request("GET", "/api/v1/graph/query",
                             {"question": question, "component": component, "repository": repository, "limit": limit})

    def flows(self, endpoint: Optional[str] = None, repos: Optional[str] = None, depth: int = 8) -> dict:
        return self._request("GET", "/api/v1/graph/flows", {"endpoint": endpoint, "repos": repos, "depth": depth})

    def coverage(self, repos: Optional[str] = None) -> dict:
        return self._request("GET", "/api/v1/coverage", {"repos": repos})

    def shared_components(self, min_entry_points: int = 2, limit: int = 100) -> dict:
        return self._request("GET", "/api/v1/graph/shared-components", {"min_entry_points": min_entry_points, "limit": limit})

    # ---- finished change reports --------------------------------------------------------------------------------------------------
    def resolve(self, anchors: list) -> dict:
        """Exact lookup of identifiers found in a question (issue key, pull request, commit...) to the analyses that name them."""
        return self._request("POST", "/query/tia/resolve", body={"anchors": anchors})

    def query_tia(self, request: dict) -> dict:
        """A finished Change Impact Report, named by analysis id. TIA does not read the question text."""
        return self._request("POST", "/query/tia", body=request)


class RecordingClient(TiaClient):
    """A client that also keeps every answer (and every error) it received, to be saved as a recording."""

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.recorded: dict = {}

    def _request(self, method, path, params=None, body=None):
        key = _key(method, path, params, body)
        try:
            out = super()._request(method, path, params, body)
        except TiaError as e:
            if e.status:                                   # an unreachable server is not an answer worth replaying
                self.recorded[key] = {"__error__": e.status, "detail": e.detail}
            raise
        self.recorded[key] = out
        return out

    def save(self, path: str | Path) -> int:
        data = json.dumps({"base_url": self.base_url, "answers": self.recorded}, sort_keys=True, separators=(",", ":")).encode()
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with gzip.GzipFile(filename=str(path), mode="wb", mtime=0) as f:      # mtime=0: the same answers give the same file
            f.write(data)
        return len(self.recorded)


class ReplayClient(TiaClient):
    """Answers from a recording made by RecordingClient. A call that was not recorded is an error that says how to record again."""

    def __init__(self, path: str | Path):
        with gzip.open(path, "rb") as f:
            data = json.loads(f.read().decode())
        super().__init__(data.get("base_url") or "http://recorded")
        self._answers: dict = data["answers"]
        self.path = str(path)

    def _request(self, method, path, params=None, body=None):
        key = _key(method, path, params, body)
        if key not in self._answers:
            raise LookupError(f"not in the recording {self.path}: {method} {path} {params or body or ''}. The retriever now asks TIA "
                              "something it did not ask when the recording was made: record again (see README, 'Recording').")
        out = self._answers[key]
        if isinstance(out, dict) and "__error__" in out:
            raise TiaError(out["__error__"], out.get("detail", ""))
        return out
