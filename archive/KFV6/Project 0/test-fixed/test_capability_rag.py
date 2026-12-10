"""Capability RAG (CapabilitySpine) tests.

Offline tests use a fake weaviate-client v3 and a fake embedder. The live test
(KF_TEST_WEAVIATE_URL + KBF_ENV_FILE pointing at that Weaviate) uses the real
embedding model and the index loaded by scripts/load_capability_store.py.
"""
from __future__ import annotations

import math
import os

import pytest

ONBOARDING_BLOCK = (
    "Requirement: Atlas CRM shall capture prospect contact details, source, referral, estimated "
    "investable assets and stated objectives, and shall allow the advisor to convert a qualified "
    "prospect to an onboarding case."
)
PL_WEALTH = "Private Banking and Wealth Management"


class _FakeEmbedder:
    model_name = "fake-embedder"

    def __init__(self):
        self.calls = 0
        self.texts = 0

    def encode(self, texts):
        self.calls += 1
        self.texts += len(texts)
        vectors = []
        for t in texts:
            v = [0.0] * 16
            for i, w in enumerate((t or "").lower().split()):
                v[hash(w) % 16] += 1.0
            n = math.sqrt(sum(x * x for x in v)) or 1.0
            vectors.append([x / n for x in v])
        return vectors


class _FakeWeaviate:
    """Just enough of weaviate-client v3 for CapabilityStore."""

    def __init__(self):
        self.classes = {}
        self.objects = {}
        outer = self

        class _Property:
            def create(self_inner, class_name, spec):
                outer.classes[class_name].setdefault("properties", []).append(spec)

        class _Schema:
            property = _Property()

            def get(self_inner):
                return {"classes": [dict(spec) for spec in outer.classes.values()]}

            def create_class(self_inner, spec):
                outer.classes[spec["class"]] = dict(spec)

        class _Batch:
            def __enter__(self_inner):
                return self_inner

            def __exit__(self_inner, *exc):
                return False

            def add_data_object(self_inner, data, class_name, uuid=None, vector=None):
                outer.objects[uuid] = {"data": data, "vector": vector, "class": class_name}

        class _DataObject:
            def delete(self_inner, uid, class_name=None):
                outer.objects.pop(uid, None)

            def update(self_inner, data, class_name, uid):
                outer.objects[uid]["data"].update(data)

        self.schema, self.batch, self.data_object = _Schema(), _Batch(), _DataObject()
        self.queries = []

    @property
    def query(self):
        return _FakeQuery(self)


class _FakeQuery:
    MAX_RESULTS = 10000  # Weaviate QUERY_MAXIMUM_RESULTS default

    def __init__(self, client):
        self.client, self._vector, self._where, self._limit, self._props = client, None, None, 10000, []
        self._after = None

    def with_after(self, uid):
        self._after = uid
        return self

    def get(self, class_name, props):
        self._props = props
        return self

    def with_additional(self, _fields):
        return self

    def with_limit(self, n):
        self._limit = n
        return self

    def with_near_vector(self, spec):
        self._vector = spec["vector"]
        return self

    def with_where(self, where):
        self._where = where
        return self

    def do(self):
        self.client.queries.append({"where": self._where, "limit": self._limit, "after": self._after})
        if self._limit > self.MAX_RESULTS:  # like the real server: an error and no data
            return {"errors": [{"message": "query maximum results exceeded"}], "data": {"Get": {"CapabilitySpine": None}}}
        rows = []
        items = sorted(self.client.objects.items()) if self._vector is None else self.client.objects.items()
        if self._after is not None:
            items = [(u, o) for u, o in items if u > self._after]
        for uid, obj in items:
            data = obj["data"]
            if self._where:
                ok = all(data.get(o["path"][0]) == o["valueText"] for o in self._where["operands"])
                if not ok:
                    continue
            row = {p: data.get(p) for p in self._props}
            if self._vector is not None:
                sim = sum(a * b for a, b in zip(self._vector, obj["vector"]))
                row["_additional"] = {"distance": 1.0 - sim}
            else:
                row["_additional"] = {"id": uid}
            rows.append(row)
        if self._vector is not None:
            rows.sort(key=lambda r: r["_additional"]["distance"])
        return {"data": {"Get": {"CapabilitySpine": rows[: self._limit]}}}


def _store():
    from kbfabric_ingest.ingest.v6_context.capability_store import CapabilityStore

    client, embedder = _FakeWeaviate(), _FakeEmbedder()
    return CapabilityStore(client, embedder, model_name="fake-embedder"), client, embedder


TOTAL = 1165 + 1010 + 298  # banking (described) + insurance + healthcare (names only)


def test_ensure_embeds_every_industry_once():
    store, client, embedder = _store()
    first = store.ensure()
    assert first["records"] == TOTAL and first["embedded"] == TOTAL
    assert first["records_banking"] == 1165
    assert first["records_insurance"] == 1010
    assert first["records_health_insurance_care_services"] == 298
    assert len(client.objects) == TOTAL
    levels = {o["data"]["level"] for o in client.objects.values()}
    assert levels == {"ProductLine", "Function", "SubFunction"}
    sources = {(o["data"]["industry_id"], o["data"]["source"]) for o in client.objects.values()}
    assert sources == {("banking", "capability_context"), ("insurance", "taxonomy_names"),
                       ("health_insurance_care_services", "taxonomy_names")}
    texts_before = embedder.texts
    second = store.ensure()
    assert second["embedded"] == 0 and second["patched"] == 0 and second["unchanged"] == TOTAL
    assert embedder.texts == texts_before  # nothing re-embedded


def test_ensure_pages_reads_and_never_treats_an_error_as_empty():
    store, client, embedder = _store()
    store.ensure()                      # creates the class; nothing to read yet
    before = len(client.queries)
    texts_before = embedder.texts
    second = store.ensure()             # 2,473 objects -> three pages of 1,000
    assert second["embedded"] == 0 and second["unchanged"] == TOTAL
    assert embedder.texts == texts_before
    paged = [q for q in client.queries[before:] if q["where"] is None]
    assert len(paged) == 3 and all(q["limit"] <= 10000 for q in paged)
    assert paged[0]["after"] is None and paged[1]["after"] is not None

    import pytest as _pytest

    from kbfabric_ingest.ingest.v6_context.capability_store import CapabilityStore

    broken = CapabilityStore(client, embedder, model_name="fake-embedder")
    client.objects.clear()
    _FakeQuery.MAX_RESULTS = 0  # every read now fails on the server
    try:
        with _pytest.raises(RuntimeError, match="CapabilitySpine read failed"):
            broken._existing()
    finally:
        _FakeQuery.MAX_RESULTS = 10000


def test_ensure_reembeds_only_changed_and_removes_stale():
    store, client, embedder = _store()
    store.ensure()
    any_uid = next(iter(client.objects))
    client.objects[any_uid]["data"]["content_hash"] = "outdated"
    client.objects["stale-uuid"] = {"data": {"content_hash": "x"}, "vector": [0.0] * 16, "class": "CapabilitySpine"}
    stats = store.ensure()
    assert stats["embedded"] == 1 and stats["deleted"] == 1
    assert "stale-uuid" not in client.objects


def test_existing_banking_vectors_are_patched_not_reembedded():
    from kbfabric_ingest.ingest.v6_context import capability_store as cs

    store, client, embedder = _store()
    store.ensure()
    banking_uid = next(u for u, o in client.objects.items() if o["data"]["industry_id"] == "banking")
    vector = list(client.objects[banking_uid]["vector"])
    client.objects[banking_uid]["data"]["industry_id"] = ""      # as written by schema v1
    client.objects[banking_uid]["data"]["schema_version"] = "1"
    texts_before = embedder.texts
    stats = store.ensure()
    assert stats["patched"] == 1 and stats["embedded"] == 0
    assert embedder.texts == texts_before
    assert client.objects[banking_uid]["data"]["industry_id"] == "banking"
    assert client.objects[banking_uid]["vector"] == vector
    assert client.objects[banking_uid]["data"]["schema_version"] == cs.SCHEMA_VERSION


def test_search_is_scoped_to_industry():
    store, client, _ = _store()
    store.ensure()
    hits = store.search(PL_WEALTH, ONBOARDING_BLOCK, industry="enterprise_banking")  # persisted alias
    assert hits["subfunctions"] and all(h["industry_id"] == "banking" for h in hits["subfunctions"])
    industry_filters = {o["valueText"] for q in client.queries if q["where"]
                        for o in q["where"]["operands"] if o["path"] == ["industry_id"]}
    assert industry_filters == {"banking"}


def test_product_line_in_two_domains_stays_separate():
    # Healthcare taxonomy: "Provider & Network" exists in the care and health_insurance domains.
    from kbfabric_ingest.ingest.v6_context.capability_store import load_records, record_uuid

    records = load_records("health_insurance_care_services")
    assert len({record_uuid(r) for r in records}) == len(records) == 298
    store, client, _ = _store()
    store.ensure()
    for domain in ("care", "health_insurance"):
        hits = store.search("Provider & Network", "provider credentialing and network contracts",
                            industry="health_insurance_care_services", domain=domain)
        assert hits["subfunctions"]
        assert {h["domain"] for h in hits["subfunctions"] + hits["functions"]} == {domain}


def test_names_only_industry_is_labelled_in_context():
    from kbfabric_ingest.ingest.v6_context.capability_store import build_retrieved_context, load_records

    store, _, _ = _store()
    store.ensure()
    insurance_pl = next(r["name"] for r in load_records("insurance") if r["level"] == "ProductLine")
    hits = store.search(insurance_pl, "claims intake and first notice of loss", industry="insurance")
    assert hits["subfunctions"], insurance_pl
    ctx = build_retrieved_context(insurance_pl, hits, industry="insurance")
    assert "matched on names only" in ctx
    assert all(f"SUBFUNCTION: {h['name']}" in ctx for h in hits["subfunctions"])


def test_search_is_scoped_to_product_line_and_level():
    store, client, _ = _store()
    store.ensure()
    hits = store.search(PL_WEALTH, ONBOARDING_BLOCK)
    assert 1 <= len(hits["subfunctions"]) <= 5 and 1 <= len(hits["functions"]) <= 3
    assert all(h["product_line"] == PL_WEALTH for h in hits["subfunctions"] + hits["functions"])
    assert all(h["level"] == "SubFunction" for h in hits["subfunctions"])
    assert all(h["level"] == "Function" for h in hits["functions"])
    wheres = [q["where"] for q in client.queries if q["where"]]
    assert {o["valueText"] for w in wheres for o in w["operands"] if o["path"] == ["product_line"]} == {PL_WEALTH}


def test_retrieved_context_is_small_and_names_parent_functions():
    from kbfabric_ingest.ingest.v6_context.capability_store import build_retrieved_context

    store, _, _ = _store()
    store.ensure()
    hits = store.search(PL_WEALTH, ONBOARDING_BLOCK)
    ctx = build_retrieved_context(PL_WEALTH, hits)
    assert ctx.startswith("PRODUCT LINE: " + PL_WEALTH)
    assert len(ctx) < 12000  # a handful of capabilities, not the whole product line
    for sf in hits["subfunctions"]:
        assert f"SUBFUNCTION: {sf['name']}" in ctx
        assert f"FUNCTION: {sf['function']}" in ctx  # Function fallback always offered
    assert "SubFunction that fits; if no SubFunction fits but a Function does" in ctx


def test_prompt_uses_rag_when_available_and_falls_back(monkeypatch):
    from kbfabric_ingest.ingest.v6_context import capability_store
    from kbfabric_ingest.llm import prompts

    store, _, _ = _store()
    store.ensure()
    monkeypatch.setenv("KBFABRIC_CAPABILITY_RAG", "on")
    monkeypatch.setattr(capability_store, "get_capability_store", lambda: store)
    prompts._RETRIEVAL_CACHE.clear()
    rag = prompts.build_capability_context_section(PL_WEALTH, ONBOARDING_BLOCK)
    assert "Candidate capabilities retrieved for this block" in rag

    def _down():
        raise ConnectionError("weaviate down")

    monkeypatch.setattr(capability_store, "get_capability_store", _down)
    prompts._RETRIEVAL_CACHE.clear()
    fallback = prompts.build_capability_context_section(PL_WEALTH, ONBOARDING_BLOCK)
    assert fallback.startswith("CAPABILITY CONTEXT:\nPRODUCT LINE:")
    assert "Every Function and SubFunction of this product line is listed" in fallback

    monkeypatch.setenv("KBFABRIC_CAPABILITY_RAG", "off")
    monkeypatch.setattr(capability_store, "get_capability_store", lambda: store)
    off = prompts.build_capability_context_section(PL_WEALTH, ONBOARDING_BLOCK)
    assert "Every Function and SubFunction of this product line is listed" in off


@pytest.mark.skipif(not os.environ.get("KF_TEST_WEAVIATE_URL"), reason="Set KF_TEST_WEAVIATE_URL (+KBF_ENV_FILE) for live RAG")
def test_live_capability_index_and_retrieval():
    from kbfabric_ingest.ingest.v6_context.capability_store import get_capability_store, reset_capability_store

    reset_capability_store()
    store = get_capability_store()
    stats = store.ensure()
    assert stats["records"] == TOTAL and stats["embedded"] == 0  # loaded once already
    hits = store.search(PL_WEALTH, ONBOARDING_BLOCK, industry="banking")
    names = [h["name"] for h in hits["subfunctions"][:3]]
    assert "Wealth Prospecting and Referral Management" in names, names
