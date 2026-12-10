#!/usr/bin/env python3
"""Unit tests for the structured retrieval-query logging helpers.

These are pure-function tests — no Weaviate / Neo4j / model dependencies.

Usage:
    pytest kbfabric_hybrid_retriever/test_log_utils.py
    # or, from kbfabric-hybrid-retriever/:
    PYTHONPATH=. python -m kbfabric_hybrid_retriever.test_log_utils
"""

from __future__ import annotations

import json
import logging

from kbfabric_hybrid_retriever.log_utils import (
    _REDACTED,
    build_retrieval_query_record,
    log_retrieval_query,
    redact_secrets,
    summarize_vectors,
)

_REQUIRED_KEYS = {
    "type", "provider", "operation", "query", "arguments",
    "timestamp", "source_function",
}


def test_redact_top_level_secret_keys():
    out = redact_secrets({"password": "hunter2", "uri": "bolt://host:7687"})
    assert out["password"] == _REDACTED
    assert out["uri"] == "bolt://host:7687"


def test_redact_is_case_insensitive_and_substring():
    out = redact_secrets({"API_KEY": "x", "AuthToken": "y", "name": "z"})
    assert out["API_KEY"] == _REDACTED
    assert out["AuthToken"] == _REDACTED
    assert out["name"] == "z"


def test_redact_nested_dicts_and_lists():
    out = redact_secrets(
        {"params": {"secret": "s", "limit": 10},
         "items": [{"bearer": "b"}, {"ok": 1}]}
    )
    assert out["params"]["secret"] == _REDACTED
    assert out["params"]["limit"] == 10
    assert out["items"][0]["bearer"] == _REDACTED
    assert out["items"][1]["ok"] == 1


def test_summarize_vectors_replaces_large_numeric_list():
    out = summarize_vectors({"query_vector": [0.1] * 1024, "limit": 20})
    assert out["query_vector"] == "<vector dim=1024>"
    assert out["limit"] == 20


def test_summarize_vectors_keeps_short_and_non_numeric_lists():
    out = summarize_vectors({
        "small": [1, 2, 3],
        "categories": ["Function", "Process", "System"] * 10,
    })
    assert out["small"] == [1, 2, 3]
    # non-numeric list stays intact even when long
    assert out["categories"][0] == "Function"


def test_build_record_has_required_keys_and_redacts():
    record = build_retrieval_query_record(
        provider="neo4j",
        operation="seed_entity_query",
        query="MATCH (e) RETURN e",
        arguments={"params": {"password": "p", "domain_key": "corporate"}},
        source_function="_expand_paths",
        request_id="ABCD1234",
    )
    assert _REQUIRED_KEYS.issubset(record.keys())
    assert record["type"] == "retrieval_query"
    assert record["request_id"] == "ABCD1234"
    assert record["arguments"]["params"]["password"] == _REDACTED
    assert record["arguments"]["params"]["domain_key"] == "corporate"


def test_build_record_omits_request_id_when_empty():
    record = build_retrieval_query_record(
        provider="weaviate",
        operation="near_vector",
        query="Corporate_commercial",
        arguments={"query_vector": [0.0] * 32},
        source_function="_search_chunks_v4",
    )
    assert "request_id" not in record
    assert record["arguments"]["query_vector"] == "<vector dim=32>"


def test_log_retrieval_query_emits_valid_json(caplog):
    logger = logging.getLogger("test_retrieval_query_logger")
    logger.setLevel(logging.DEBUG)
    with caplog.at_level(logging.DEBUG, logger=logger.name):
        log_retrieval_query(
            logger,
            provider="weaviate",
            operation="near_vector",
            query="Corporate_commercial",
            arguments={"limit": 20, "query_vector": [0.5] * 100, "token": "secret"},
            source_function="_search_chunks_v4",
        )

    messages = [r.getMessage() for r in caplog.records]
    assert any("event=retrieval_query" in m for m in messages)
    payload = next(m for m in messages if "event=retrieval_query" in m)
    json_str = payload.split("event=retrieval_query ", 1)[1]
    record = json.loads(json_str)
    assert record["provider"] == "weaviate"
    assert record["operation"] == "near_vector"
    assert record["arguments"]["query_vector"] == "<vector dim=100>"
    assert record["arguments"]["token"] == _REDACTED


def _run_as_script() -> None:
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    passed = 0
    for fn in tests:
        # Tests that take an arg rely on pytest's caplog fixture; skip them here.
        if fn.__code__.co_argcount:
            print(f"SKIP (needs pytest fixture): {fn.__name__}")
            continue
        fn()
        passed += 1
        print(f"PASS: {fn.__name__}")
    print(f"\n{passed} test(s) passed (run via pytest for full coverage).")


if __name__ == "__main__":
    _run_as_script()
