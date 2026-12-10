"""Regression tests for the KF-V6 review fixes (2026-12-06).

Offline: no network, no Neo4j/Weaviate/Postgres, no LLM. Graph-writer tests use
a recording fake Neo4j session, so they check the decisions and the Cypher
parameters, not Cypher execution (that is covered by test_v6_fixes_neo4j.py
when a local Neo4j is available).
"""
from __future__ import annotations

import json
from types import SimpleNamespace

import pytest

PL_WEALTH = "Private Banking and Wealth Management"
DOMAIN_WEALTH = "wealth_securities_management"
ONBOARDING_SF = "Wealth Client Onboarding and Investor Classification"
ONBOARDING_BLOCK = (
    "BR-03: The onboarding platform shall not convert a prospect to a client until "
    "KYC/CDD is complete, sanctions screening is clear and the signed client "
    "agreement is uploaded to Document Management."
)


class _Log:
    def __init__(self):
        self.events = []

    def _rec(self, level, event, **kw):
        self.events.append((level, event, kw))

    def info(self, event, *a, **kw):
        self._rec("info", event, **kw)

    def warning(self, event, *a, **kw):
        self._rec("warning", event, **kw)

    def error(self, event, *a, **kw):
        self._rec("error", event, **kw)

    def debug(self, event, *a, **kw):
        self._rec("debug", event, **kw)


def _composed(banking_loader, product_line=PL_WEALTH, domain=DOMAIN_WEALTH):
    from kbfabric_ingest.ingest.lane2_two_pass import build_lane2_ontology

    cfg = banking_loader.load("banking")
    composed = build_lane2_ontology(
        customer_ontology=cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
    )
    composed["frozen_run_scope"] = {
        "product_line_name": product_line,
        "domain_id": domain,
        "industry_id": "banking",
    }
    return cfg, composed


# ---------------------------------------------------------------------------
# Fix 4: confidence bands (0.95 write / 0.75 review / lower drop)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw, band, action",
    [
        (0.95, 0.95, "write"),
        (1.0, 0.95, "write"),
        ("0.95", 0.95, "write"),
        (0.9, 0.75, "review"),
        (0.85, 0.75, "review"),
        (0.75, 0.75, "review"),
        (0.6, 0.55, "drop"),
        (0.4, 0.30, "drop"),
        (0.1, 0.0, "drop"),
        (None, 0.75, "review"),
        ("high", 0.75, "review"),
    ],
)
def test_snap_to_band_rounds_down(raw, band, action):
    from kbfabric_ingest.ingest.confidence_bands import band_action, snap_to_band

    assert snap_to_band(raw) == band
    assert band_action(raw) == action


def test_apply_band_keeps_model_value():
    from kbfabric_ingest.ingest.confidence_bands import apply_band

    off_band = apply_band({"value": "x", "confidence": 0.9})
    assert off_band["confidence"] == 0.75
    assert off_band["confidence_raw"] == 0.9
    assert off_band["confidence_band"] == "review"
    exact = apply_band({"value": "x", "confidence": 0.95})
    assert exact["confidence"] == 0.95 and "confidence_raw" not in exact
    assert exact["confidence_band"] == "write"


def test_admission_engine_review_floor(banking_loader):
    from kbfabric_ingest.ingest.ontology_admission import OntologyAdmissionEngine

    _, composed = _composed(banking_loader)
    text = "Clients who do not complete KYC cannot be onboarded."
    def entity(conf):
        return {"type": "Rule", "value": "Clients without completed KYC cannot be onboarded",
                "confidence": conf, "description": text}

    strict = OntologyAdmissionEngine(composed)
    with_review = OntologyAdmissionEngine(composed, review_floor=0.75)

    control = strict.admit([entity(0.95)], [], source_text=text)
    if not control.admitted_entities:
        pytest.skip(f"evidence gate rejects the sample entity: {control.entity_rejection_reasons}")

    assert strict.admit([entity(0.75)], [], source_text=text).admitted_entities == []
    kept = with_review.admit([entity(0.75)], [], source_text=text).admitted_entities
    assert len(kept) == 1 and kept[0]["confidence_band"] == "review"
    assert with_review.admit([entity(0.55)], [], source_text=text).admitted_entities == []
    passed = with_review.admit([entity(0.95)], [], source_text=text).admitted_entities
    assert passed and passed[0].get("confidence_band") != "review"


def _mapping(confidence):
    from kbfabric_ingest.ingest.entity_mapping import EntityMappingResult, MappingDecision
    from kbfabric_ingest.ingest.lane2_node_reconciliation import IncomingNode

    return EntityMappingResult(
        lane="test",
        incoming=IncomingNode(
            temporary_id="test:ent:0",
            node_type="Requirement",
            name="BR-03 Prospect converts only after KYC complete",
            extraction_confidence=confidence,
        ),
        decision=MappingDecision.CREATE_NEW,
        reason_code="no_candidate",
    )


def test_execution_gate_queues_review_band_for_hitl():
    from kbfabric_ingest.ingest.execution_gate import (
        ExecutionOutcome,
        HITLMode,
        evaluate_execution_gate,
    )
    from kbfabric_ingest.ingest.execution_plan import ExecutionAction, build_execution_plan

    for mode in (HITLMode.REVIEW_AMBIGUOUS, HITLMode.AUTO_WRITE, HITLMode.REVIEW_ALL):
        gate = evaluate_execution_gate(_mapping(0.75), hitl_mode=mode)
        assert gate.outcome == ExecutionOutcome.HITL_REQUIRED, mode
        assert gate.reason_code == "confidence_review_band"

    mapping = _mapping(0.75)
    gate = evaluate_execution_gate(mapping)
    plan = build_execution_plan(mapping=mapping, gate=gate, plan_id="plan-test-1")
    assert plan.action == ExecutionAction.QUEUE_FOR_REVIEW
    # Approval can write the node: the plan carries its CREATE operation.
    assert [op.operation for op in plan.entity_operations] == ["CREATE"]

    written = evaluate_execution_gate(_mapping(0.95))
    assert written.reason_code != "confidence_review_band"
    assert written.outcome != ExecutionOutcome.HITL_REQUIRED


def test_extraction_and_service_wiring(kf_root):
    ie = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    svc = (kf_root / "kbfabric_ingest/ingest/ingestion_service.py").read_text(encoding="utf-8")
    assert ie.count("apply_band(") >= 3  # text entities, text relationships, vision
    assert "review_floor=REVIEW_FLOOR" in ie
    assert "relationship_confidence_review_band" in svc
    assert "is_review_band(" in svc


# ---------------------------------------------------------------------------
# Fix 2: capability context in priority order inside a budget
# ---------------------------------------------------------------------------


def test_capability_context_keeps_every_name_and_top_detail():
    from kbfabric_ingest.ingest.v6_context import ontology_context_hook as hook
    from kbfabric_ingest.llm.prompts import _CAPABILITY_CONTEXT_CHAR_BUDGET as budget

    prefixes = ("PRODUCT LINE:", "FUNCTION:", "  DEFINITION (", "  SUBFUNCTION:")
    cases = 0
    for pl in hook._PRODUCT_LINES:
        fns = hook._FUNCTIONS[pl]
        all_sf = [s for f in fns for s in f["subfunctions"]]
        for f in fns:
            ctx, top = hook.build_ontology_context(pl, f["context_text"], budget_chars=budget)
            cases += 1
            assert len(ctx) <= budget, (pl, f["name"], len(ctx))
            missing = [s for s in all_sf if s not in ctx]
            assert not missing, (pl, f["name"], missing[:3])
            top_fn = next(x for x in fns if x["name"] == top[0])
            assert any(f"SUBFUNCTION: {s}" in ctx for s in top_fn["subfunctions"]), (pl, top[0])
            assert all(line.startswith(prefixes) for line in ctx.split("\n")), (pl, f["name"])
    assert cases == 108


def test_capability_context_shows_correct_subfunction_for_brd_block():
    from kbfabric_ingest.ingest.v6_context.ontology_context_hook import build_ontology_context
    from kbfabric_ingest.llm.prompts import _CAPABILITY_CONTEXT_CHAR_BUDGET as budget

    ctx, _ = build_ontology_context(PL_WEALTH, ONBOARDING_BLOCK, budget_chars=budget)
    assert f"SUBFUNCTION: {ONBOARDING_SF}" in ctx


def test_unknown_product_line_is_reported_not_silent():
    from kbfabric_ingest.llm.prompts import build_ie_user_content

    user = build_ie_user_content([("x", "d")], "d", product_line="No Such Product Line")
    assert "CAPABILITY CONTEXT: unavailable (KeyError" in user


# ---------------------------------------------------------------------------
# Fix 1: V6 rules, bands and spine_node in Lane 2 two-pass
# ---------------------------------------------------------------------------


def _provider(cfg, composed):
    from kbfabric_ingest.ingest.lane2_two_pass import YamlOntologyProvider

    return YamlOntologyProvider(
        cfg.ontology,
        canonical_model=cfg.model,
        extraction_policy=cfg.extraction_policy,
        run_scope=composed["frozen_run_scope"],
    )


def test_pass2_prompt_carries_v6_rules(banking_loader):
    cfg, composed = _composed(banking_loader)
    prompt = _provider(cfg, composed).get_prompt("Requirement").system_prompt
    assert "CONFIDENCE BANDS" in prompt
    assert "NODE NAMES" in prompt
    assert "SPINE ANCHORING" in prompt
    assert "spine_node" in prompt
    assert '"confidence": 0.9,' not in prompt
    assert "Entity value MUST be a short name or stable ID" not in prompt


def test_pass2_extraction_keeps_spine_node_and_bands(banking_loader):
    from kbfabric_ingest.ingest.lane2_two_pass import (
        ClassificationResult,
        Lane2TwoPassResult,
        extract_for_category,
        lane2_result_to_ie_dict,
        merge_extraction_results,
    )
    from kbfabric_ingest.ingest.models import CanonicalBlock

    cfg, composed = _composed(banking_loader)
    block = CanonicalBlock(
        block_id="blk-1", source_file="MW-BRD-001.docx", file_type="docx",
        domain=DOMAIN_WEALTH, block_index=1, block_type="paragraph",
        text=ONBOARDING_BLOCK, metadata={},
    )
    seen = {}

    def fake_llm(system_prompt, user_content):
        seen["system"], seen["user"] = system_prompt, user_content
        return json.dumps({
            "spine_node": ONBOARDING_SF,
            "entities": [
                {"type": "Requirement", "value": "BR-03 Prospect converts only after KYC complete",
                 "confidence": 0.95, "description": ONBOARDING_BLOCK},
                {"type": "Requirement", "value": "BR-03a Signed agreement uploaded before conversion",
                 "description": "the signed client agreement is uploaded"},
            ],
            "relationships": [],
            "confidence": 0.95,
        }), {"duration_ms": 1.0}

    cls = ClassificationResult(category="Requirement", confidence=0.95)
    result = extract_for_category(
        block, "Requirement", llm_callable=fake_llm,
        prompt_provider=_provider(cfg, composed), ontology=composed, classification=cls,
    )
    assert "CAPABILITY CONTEXT:" in seen["user"]
    assert f"SUBFUNCTION: {ONBOARDING_SF}" in seen["user"]
    assert result.spine_node == ONBOARDING_SF
    by_value = {e["value"]: e for e in result.entities}
    assert by_value["BR-03 Prospect converts only after KYC complete"]["confidence"] == 0.95
    # missing confidence -> review band, not 0.0 (which would be silently dropped)
    assert by_value["BR-03a Signed agreement uploaded before conversion"]["confidence"] == 0.75

    merged = merge_extraction_results(cls, [result])
    assert merged.spine_node == ONBOARDING_SF
    two_pass = Lane2TwoPassResult(
        block_id="blk-1", source_file="MW-BRD-001.docx", classification=cls, extraction=merged,
    )
    assert lane2_result_to_ie_dict(two_pass, composed)["spine_node"] == ONBOARDING_SF


def test_no_domain_root_default_left(kf_root):
    src = (kf_root / "kbfabric_ingest/ingest/lane2_two_pass.py").read_text(encoding="utf-8")
    assert 'spine_node="domain_root"' not in src
    assert '"spine_node": "domain_root"' not in src
    from kbfabric_ingest.ingest.models import EnrichedBlock

    assert EnrichedBlock.model_fields["spine_node"].default == ""


# ---------------------------------------------------------------------------
# Fix 3: prompt-size guard
# ---------------------------------------------------------------------------


def _bare_llm_client(window=32768):
    from kbfabric_ingest.llm.client import LLMClient

    client = object.__new__(LLMClient)
    client.text_max_context_tokens = window
    client.token_buffer_percent = 10
    client.logger = _Log()
    return client


def test_ensure_prompt_fits_raises_instead_of_truncating():
    from kbfabric_ingest.llm.client import PromptTooLargeError

    client = _bare_llm_client(window=65536)
    assert client.ensure_prompt_fits("s" * 4000, "u" * 4000, num_ctx=65536) > 0
    with pytest.raises(PromptTooLargeError):
        client.ensure_prompt_fits("s" * 193_000, "u" * 12_000, num_ctx=32768)
    with pytest.raises(PromptTooLargeError):  # the smaller of num_ctx and the text limit wins
        client.ensure_prompt_fits("s" * 30_000, "u" * 1_000, num_ctx=8192)


def test_lane2_callable_checks_size_before_calling_model():
    from kbfabric_ingest.ingest.lane2_two_pass import make_llm_callable_from_client
    from kbfabric_ingest.llm.client import PromptTooLargeError

    client = _bare_llm_client(window=8192)

    def _no_chat():
        raise AssertionError("model must not be called for an oversized prompt")

    client._create_chat_client = _no_chat
    call = make_llm_callable_from_client(client)
    with pytest.raises(PromptTooLargeError):
        call("s" * 60_000, "u")


def test_text_limit_is_not_the_vision_limit(kf_root):
    src = (kf_root / "kbfabric_ingest/llm/client.py").read_text(encoding="utf-8")
    assert "self.max_context_tokens = self.text_max_context_tokens" in src
    assert src.count("self.ensure_prompt_fits(") >= 2  # chat + generate paths


# ---------------------------------------------------------------------------
# Fixes 6 + 7: one ANCHORED_TO writer, exact SubFunction, batch-scoped
# ---------------------------------------------------------------------------


class _FakeSession:
    def __init__(self, spine_rows, content_rows):
        self.spine_rows, self.content_rows = spine_rows, content_rows
        self.calls = []

    def run(self, query, **params):
        self.calls.append((query, params))
        if "WHERE s:SubFunction OR s:Function OR s:ProductLine" in query:
            return list(self.spine_rows)
        if "$anchorable" in query:
            return list(self.content_rows)
        if "$infra" in query or "rel_pattern" in query:
            return []
        return []

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class _FakeDriver:
    def __init__(self, session):
        self._session = session

    def session(self, *a, **kw):
        return self._session


def _writer(banking_loader, session):
    from kbfabric_ingest.ingest.kg_writer import KGWriter

    _, composed = _composed(banking_loader)
    writer = object.__new__(KGWriter)
    writer._run_context = SimpleNamespace(
        tenant_context=SimpleNamespace(customer_id="cust-1", tenant_id="ten-1"),
    )
    writer._runtime_ontology = lambda: composed
    writer._run_product_line_name = lambda: PL_WEALTH
    writer.driver = _FakeDriver(session)
    writer.logger = _Log()
    return writer


def test_link_content_to_spine_rules(banking_loader):
    pl = PL_WEALTH
    sf_a, sf_b, fn = ONBOARDING_SF, "Investment Proposal and Recommendation", "Wealth Advisory"
    spine_rows = [
        {"label": "ProductLine", "name": pl, "eid": "pl", "product_line": pl, "parent_fn": None},
        {"label": "Function", "name": fn, "eid": "fn", "product_line": pl, "parent_fn": None},
        {"label": "SubFunction", "name": sf_a, "eid": "sfA", "product_line": pl, "parent_fn": "fn"},
        {"label": "SubFunction", "name": sf_b, "eid": "sfB", "product_line": pl, "parent_fn": "fn"},
    ]

    def row(label, name, eid, block, anchored=()):
        return {"label": label, "name": name, "eid": eid, "sbid": None, "sblocks": [block],
                "anchored_ids": [a for a, _, _ in anchored], "anchored_names": [n for _, n, _ in anchored],
                "anchored_levels": [lv for _, _, lv in anchored]}

    content_rows = [
        row("Requirement", "BR-03 Prospect converts after KYC", "e1", "b1"),                       # exact SF -> A
        row("Process", "Client onboarding flow", "e2", "b2"),                                       # Function -> fn
        row("System", "Onboarding platform core", "e3", "b3"),                                      # unknown name
        row("Rule", "KYC must be clear", "e4", "b4"),                                                # no spine
        row("Requirement", "BR-04 Mandate uploaded", "e5", "b1", [("sfB", sf_b, "SubFunction")]),   # conflict
        row("Requirement", "BR-05 Proposal reviewed", "e6", "b1"),                                  # own spine -> B
        row("Requirement", "BR-06 Already anchored", "e7", "b1", [("sfA", sf_a, "SubFunction")]),   # no-op
        row("Requirement", "BR-07 Was Function-level", "e8", "b1", [("fn", fn, "Function")]),      # upgrade -> A
        row("Process", "Advice flow already specific", "e9", "b2", [("sfB", sf_b, "SubFunction")]), # fn satisfied
    ]
    blocks = [
        SimpleNamespace(block=SimpleNamespace(block_id="b1", text="t", source_block_ids=None), spine_node=sf_a,
                        candidate_entities=[{"type": "Requirement", "value": "BR-05 Proposal reviewed",
                                             "spine_node": sf_b}]),
        SimpleNamespace(block=SimpleNamespace(block_id="b2", text="t", source_block_ids=None), spine_node=fn,
                        candidate_entities=[]),
        SimpleNamespace(block=SimpleNamespace(block_id="b3", text="onboarding platform", source_block_ids=None),
                        spine_node="Made Up Capability", candidate_entities=[]),
        SimpleNamespace(block=SimpleNamespace(block_id="b4", text="t", source_block_ids=None), spine_node="",
                        candidate_entities=[]),
    ]
    session = _FakeSession(spine_rows, content_rows)
    stats = _writer(banking_loader, session).link_content_to_spine(DOMAIN_WEALTH, blocks)

    links = [(p["cid"], p["sid"], p["level"]) for q, p in session.calls if "MERGE (e)-[r:ANCHORED_TO]->(s)" in q]
    assert sorted(links) == [
        ("e1", "sfA", "SubFunction"),
        ("e2", "fn", "Function"),       # two-level: Function when no SubFunction fits
        ("e6", "sfB", "SubFunction"),
        ("e8", "sfA", "SubFunction"),   # upgraded from its Function anchor
    ]
    removed = [p for q, p in session.calls if "DELETE r" in q]
    assert removed == [{"cid": "e8", "fid": "fn"}]
    conflicts = [p for q, p in session.calls if "anchor_conflicts" in q]
    assert conflicts == [{"cid": "e5", "proposed": sf_a}]
    assert stats["linked"] == 4
    assert stats["linked_subfunction"] == 3 and stats["linked_function"] == 1
    assert stats["upgraded_to_subfunction"] == 1
    assert stats["already_anchored"] == 2   # e7 (same SF) and e9 (Function above its SF)
    assert stats["anchor_conflicts"] == 1
    assert stats["unanchored_unknown_name"] == 1
    assert stats["unanchored_no_spine"] == 1

    content_query, params = next((q, p) for q, p in session.calls if "$anchorable" in q)
    assert set(params["anchorable"]) == {
        "Requirement", "Rule", "Control", "Process", "DataEntity", "System", "UserStory"}
    assert set(params["block_ids"]) == {"b1", "b2", "b3", "b4"}
    assert "source_blocks" in content_query


def test_derive_is_not_appended_by_extraction(kf_root):
    ie = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    assert "derive_anchored_to" not in ie
    assert "anchored_to.derived" not in ie


def test_orphan_safety_net_counts_anchored_to(banking_loader):
    session = _FakeSession([], [])
    _writer(banking_loader, session).attach_orphans_to_spine(DOMAIN_WEALTH)
    orphan_query = next(q for q, _ in session.calls if "RETURN id(n) AS nid" in q)
    assert "ANCHORED_TO" in orphan_query
    assert "MITIGATES" in orphan_query  # ontology relationship types count too


# ---------------------------------------------------------------------------
# Fix 8: spine ids resolve the same way at seeding and at write time
# ---------------------------------------------------------------------------


def test_spine_lookup_matches_seeded_ids_for_every_name(banking_loader):
    from collections import defaultdict

    writer = _writer(banking_loader, _FakeSession([], []))
    cfg = banking_loader.load("banking")
    checked = 0
    for dom in cfg.ontology["domains"]:
        lookup = writer._get_spine_entity_ids(dom["name"])
        writer_keys = defaultdict(set)
        for pl in dom.get("spine") or []:
            for fn in pl.get("functions") or []:
                for sf in fn.get("subfunctions") or []:
                    seeded = lookup[("SubFunction", sf.strip().lower())]
                    key = writer._normalize_entity_value(writer._normalize_to_camelcase(sf, "SubFunction"))
                    assert lookup[("SubFunction", key)] == seeded, sf
                    writer_keys[key].add(sf)
                    checked += 1
        assert all(len(v) == 1 for v in writer_keys.values())  # no two names collapse
    assert checked == 1031
    assert writer._normalize_to_camelcase("Account Information APIs", "SubFunction") == "Account Information APIs"


# ---------------------------------------------------------------------------
# Fix 9: vision gets the spine and returns spine_node
# ---------------------------------------------------------------------------


def test_vision_prompt_models_and_user_content(banking_loader):
    from kbfabric_ingest.ingest.ontology_prompt import build_compact_ontology_prompt
    from kbfabric_ingest.llm.client import VisionIEResponse
    from kbfabric_ingest.llm.prompts import build_vision_user_content, get_system_prompt

    assert "spine_node" in get_system_prompt("ie_vision")
    parsed = VisionIEResponse(
        description="d", spine_node=ONBOARDING_SF,
        entities=[{"type": "Process", "value": "v", "confidence": 0.95, "spine_node": "Y"}],
    ).model_dump()
    assert parsed["spine_node"] == ONBOARDING_SF and parsed["entities"][0]["spine_node"] == "Y"

    user = build_vision_user_content([{
        "domain": DOMAIN_WEALTH, "context_text": "page text",
        "capability_context": "CAPABILITY CONTEXT:\nPRODUCT LINE: x",
    }])
    assert "CAPABILITY CONTEXT:" in user

    _, composed = _composed(banking_loader)
    compact = build_compact_ontology_prompt(composed)
    assert "NODE TYPES:" in compact and "ALLOWED RELATIONSHIP TRIPLES" in compact
    assert "  - Requirement" in compact
    assert "ANCHORED_TO" not in compact
    assert len(compact) < 20000


def test_vision_post_process_keeps_spine_node(kf_root):
    src = (kf_root / "kbfabric_ingest/llm/client.py").read_text(encoding="utf-8")
    assert '"spine_node": str(llm_result.get("spine_node") or "").strip()' in src
    assert "build_compact_ontology_prompt(ontology or {})" in src
    assert src.count('"capability_context": capability_section') == 4


# ---------------------------------------------------------------------------
# Fix 5: retriever follows ANCHORED_TO on the spine intents, with a hub guard
# ---------------------------------------------------------------------------


def test_retriever_patterns_and_verbs(retriever_root, kf_root):
    import yaml

    patterns = yaml.safe_load(
        (retriever_root / "config/retrieval_patterns.yaml").read_text(encoding="utf-8")
    )["traversal_patterns"]
    assert "ANCHORED_TO" in patterns["knowledge_discovery"]["relationship_types"]
    assert "ANCHORED_TO" in patterns["business_function_scoping"]["relationship_types"]
    assert "ANCHORED_TO" not in patterns["change_impact"]["relationship_types"]
    assert "ANCHORED_TO" not in patterns["regression_scope"]["relationship_types"]
    ontology = yaml.safe_load(
        (retriever_root / "config/enterprise_banking_ontology.yaml").read_text(encoding="utf-8")
    )
    assert ontology["path_format"]["rel_type_to_natural"]["ANCHORED_TO"] == "is anchored to"

    guard = "AND type(relationships(path)[i + 1]) = 'ANCHORED_TO'"
    assert guard in (retriever_root / "kbfabric_hybrid_retriever/hybrid_retriever.py").read_text(encoding="utf-8")
    assert guard in (kf_root / "kbfabric_ingest/retrieval/hybrid_retriever.py").read_text(encoding="utf-8")
