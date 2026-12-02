"""Shared fixtures: a tiny name index and fake TIA answers, so unit tests need no server."""
from __future__ import annotations

import pytest

from chat_retriever.index import NameIndex, entry_of
from chat_retriever.settings import Settings


NODES = [
    {"id": "demo:scheduler/api.py::get_job_client", "type": "function", "label": "get_job_client",
     "repo": "demo", "service": "scheduler", "file": "scheduler/api.py", "line": 40},
    {"id": "demo:scheduler/api.py::read_progress_file", "type": "function", "label": "read_progress_file",
     "repo": "demo", "service": "scheduler", "file": "scheduler/api.py", "line": 80},
    {"id": "demo:GET /jobs", "type": "endpoint", "label": "GET /jobs",
     "repo": "demo", "service": "scheduler", "file": "scheduler/api.py", "line": 100},
    {"id": "demo:POST /jobs", "type": "endpoint", "label": "POST /jobs",
     "repo": "demo", "service": "scheduler", "file": "scheduler/api.py", "line": 120},
    {"id": "demo:ingest/writer.py::WeaviateWriter.clear_domain", "type": "function",
     "label": "WeaviateWriter.clear_domain", "repo": "demo", "service": "ingest",
     "file": "ingest/writer.py", "line": 10},
    {"id": "demo:ingest/kg.py::KGWriter.clear_domain", "type": "function",
     "label": "KGWriter.clear_domain", "repo": "demo", "service": "ingest",
     "file": "ingest/kg.py", "line": 12},
    {"id": "demo:tests/test_jobs.py::test_create_job", "type": "test", "label": "test_create_job",
     "repo": "demo", "service": "scheduler", "file": "tests/test_jobs.py", "line": 5},
]


@pytest.fixture
def settings() -> Settings:
    return Settings()


@pytest.fixture
def index() -> NameIndex:
    entries = [e for e in (entry_of(n) for n in NODES) if e]
    return NameIndex(entries, "g-test")


class FakeClient:
    """Minimal stand-in for TiaClient used by ChatRetriever in offline tests."""

    fingerprint = "fake"

    def __init__(self, nodes=None, queries=None, resolve_map=None, versions_head="g-test"):
        self._nodes = nodes if nodes is not None else NODES
        self._queries = queries or {}
        self._resolve = resolve_map or {"analyses": []}
        self._head = versions_head

    def close(self):
        pass

    def graph_head(self):
        return self._head

    def graph_view(self, level="function", repos=None, limit=5000):
        nodes = self._nodes
        if repos:
            nodes = [n for n in nodes if n.get("repo") == repos]
        return {"nodes": nodes, "stats": {"truncated": False, "nodes": len(nodes), "total_nodes": len(nodes)}}

    def graph_query(self, question, component, repository=None, limit=200):
        key = (question, component)
        if key in self._queries:
            return self._queries[key]
        # default: consumers of get_job_client
        if "get_job_client" in component and question == "consumers":
            return {
                "status": "ok",
                "component": {"node": "demo:scheduler/api.py::get_job_client", "name": "get_job_client",
                              "type": "function", "service": "scheduler", "repo": "demo",
                              "file": "scheduler/api.py", "line": 40},
                "results": {"consumers": [
                    {"name": "POST /jobs", "type": "endpoint", "node": "demo:POST /jobs", "service": "scheduler",
                     "repo": "demo", "file": "scheduler/api.py", "line": 120, "depth": 1,
                     "evidence_status": "source_confirmed"},
                ]},
                "summary": {"consumers": 1, "entry_points": 1, "tests": 0, "services": 0},
                "limits": ["1 outbound call(s) could not be resolved"],
            }
        return {"status": "not_found"}

    def flows(self, endpoint=None, repos=None, depth=8):
        return {"flows": []}

    def coverage(self, repos=None):
        return {"entry_points": [], "summary": {}}

    def shared_components(self, min_entry_points=2, limit=100):
        return {"components": [], "summary": {"shared_components": 0}}

    def resolve(self, anchors):
        return dict(self._resolve)

    def query_tia(self, request):
        return {"status": "ok", "findings": [], "limits": [], "analysis_id": request.get("analysis_id")}
