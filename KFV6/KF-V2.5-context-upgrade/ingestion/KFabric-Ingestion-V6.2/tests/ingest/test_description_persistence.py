"""Description persistence across the Neo4j write boundaries (mocked Neo4j, no live DB).

Objective: a node ``description`` that was extracted from source text must reach
Neo4j through every writer, and must behave safely on re-ingestion.

Invariants protected here:

* the HITL plan builders carry ``IncomingNode.description`` into CREATE/REUSE
  operations (it is deliberately excluded from ``IncomingNode.properties``);
* every create/match Cypher fills a blank description, never overwrites a valid
  one, and never writes an empty string (blank is stored as ``null``);
* node identity is ``entity_id``-keyed, so re-ingestion updates the same node and
  never creates a duplicate;
* an absent description stays unset (nothing is invented).

The in-memory graph below emulates only the description semantics of the Cypher
under test. Each test also asserts the exact Cypher clause, so a change to the
query text cannot silently diverge from the emulated behavior.
"""

import importlib
import sys
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock

import pytest


def _stub_missing_optional_modules(target: str) -> None:
    """Import ``target``, stubbing only third-party modules absent from this env."""
    try:
        importlib.import_module("kbfabric_ingest._common.telemetry")
    except Exception:  # noqa: BLE001 - broken optional telemetry stack
        sys.modules.pop("kbfabric_ingest._common.telemetry", None)

        class _AnyAttributeModule(ModuleType):
            def __getattr__(self, name):
                if name.startswith("__"):
                    raise AttributeError(name)
                value = MagicMock()
                setattr(self, name, value)
                return value

        sys.modules["kbfabric_ingest._common.telemetry"] = _AnyAttributeModule(
            "kbfabric_ingest._common.telemetry"
        )

    stubbed: set[str] = set()
    for _ in range(80):
        try:
            importlib.import_module(target)
            return
        except ModuleNotFoundError as exc:
            missing = exc.name or ""
            if missing.startswith("kbfabric_ingest") or missing in stubbed or not missing:
                raise
            stubbed.add(missing)
            sys.modules[missing] = MagicMock()
    raise RuntimeError(f"could not import {target}")


for _target in (
    "kbfabric_ingest.ingest.hitl_write_executor",
    "kbfabric_ingest.ingest.kg_writer",
    "kbfabric_ingest.ingest.hitl_api",
):
    _stub_missing_optional_modules(_target)

from kbfabric_ingest.ingest.execution_plan import (  # noqa: E402
    EntityOperation,
    ExecutionAction,
    ExecutionPlan,
    build_execution_plan,
)
from kbfabric_ingest.ingest.hitl_write_executor import HITLPlanWriter  # noqa: E402
from kbfabric_ingest.ingest.kg_writer import KGWriter  # noqa: E402
from kbfabric_ingest.ingest.lane2_node_reconciliation import IncomingNode  # noqa: E402
from kbfabric_ingest.ingest.models import BlockCategory, CanonicalBlock, EnrichedBlock  # noqa: E402


# --------------------------------------------------------------------------- #
# In-memory graph emulating the description semantics of the Cypher under test
# --------------------------------------------------------------------------- #

def _blank(value) -> bool:
    return value is None or not str(value).strip()


class _Result:
    def __init__(self, record):
        self._record = record

    def single(self):
        return self._record


class FakeGraph:
    """Records every query and emulates entity_id-keyed MERGE description rules."""

    def __init__(self):
        self.calls: list[tuple[str, dict]] = []
        self.nodes: dict[str, dict] = {}
        self.merge_count = 0

    # -- transaction/session/driver surface used by both writers ------------- #
    def run(self, query, **params):
        self.calls.append((query, params))
        entity_id = params.get("entity_id")
        description = params.get("description")

        is_merge_node = "MERGE (e:" in query or "MERGE (n:`" in query
        is_fill_blank = "SET n.description = $description" in query
        if is_merge_node and entity_id is not None and "description" in params:
            self.merge_count += 1
            node = self.nodes.get(entity_id)
            if node is None:
                # ON CREATE: CASE WHEN $description <> '' THEN $description ELSE null
                self.nodes[entity_id] = {
                    "entity_id": entity_id,
                    "description": description if description != "" else None,
                }
            elif _blank(node.get("description")) and description != "":
                # ON MATCH: fill only when blank and a new value exists
                node["description"] = description
            return _Result({"node_id": entity_id, "entity_id": entity_id})
        if is_fill_blank:
            node = self.nodes.get(entity_id)
            if node is not None and _blank(node.get("description")):
                node["description"] = description
            return _Result(None)
        if "RETURN n.entity_id" in query:
            return _Result({"entity_id": entity_id} if entity_id in self.nodes else None)
        return _Result({"doc_id": 1, "block_id": 1, "node_id": 1, "relationship_id": "rel-1"})

    def session(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def execute_write(self, callback):
        return callback(self)

    # -- helpers -------------------------------------------------------------- #
    def queries_containing(self, needle: str) -> list[tuple[str, dict]]:
        return [(q, p) for q, p in self.calls if needle in q]


# --------------------------------------------------------------------------- #
# HITL plan building: IncomingNode.description must not be dropped
# --------------------------------------------------------------------------- #

def _mapping(decision: str, *, description, properties=None, node_type="TestCase", name="TC-101"):
    incoming = IncomingNode(
        temporary_id="temp-1", node_type=node_type, name=name,
        description=description, properties=properties or {},
    )
    return SimpleNamespace(decision=SimpleNamespace(value=decision), incoming=incoming)


def _gate(selected_entity_id=None):
    return SimpleNamespace(
        outcome="WRITE_READY", selected_entity_id=selected_entity_id,
        source_temporary_id="temp-1", context_resolutions=[],
    )


@pytest.mark.parametrize("node_type,name,text", [
    ("TestCase", "TC-101", "Verify login with expired password"),
    ("Defect", "DEF-7", "Checkout total is wrong after coupon"),
    ("Incident", "INC-9", "Payment gateway timeout in production"),
    ("Requirement", "REQ-1", "The system shall lock accounts after 5 failures"),
    ("UserStory", "US-4", "As a user I can reset my password"),
])
def test_execution_plan_create_carries_description_for_each_type(node_type, name, text):
    plan = build_execution_plan(
        mapping=_mapping("CREATE_NEW", description=text, node_type=node_type, name=name),
        gate=_gate(), plan_id="plan-1",
    )

    (operation,) = plan.entity_operations
    assert operation.operation == "CREATE"
    assert operation.properties["description"] == text


def test_execution_plan_create_keeps_existing_property_description():
    plan = build_execution_plan(
        mapping=_mapping("CREATE_NEW", description="from incoming",
                         properties={"description": "already set"}),
        gate=_gate(), plan_id="plan-1",
    )

    assert plan.entity_operations[0].properties["description"] == "already set"


def test_execution_plan_reuse_carries_description_to_fill_blank():
    plan = build_execution_plan(
        mapping=_mapping("REUSE_EXISTING", description="Verify login"),
        gate=_gate(selected_entity_id="node-9"), plan_id="plan-1",
    )

    (operation,) = plan.entity_operations
    assert operation.operation == "REUSE"
    assert operation.properties == {"description": "Verify login"}


@pytest.mark.parametrize("description", [None, "", "   "])
def test_execution_plan_without_description_adds_no_property(description):
    create = build_execution_plan(
        mapping=_mapping("CREATE_NEW", description=description, node_type="Process", name="Underwriting"),
        gate=_gate(), plan_id="plan-1",
    )
    reuse = build_execution_plan(
        mapping=_mapping("REUSE_EXISTING", description=description, node_type="Process", name="Underwriting"),
        gate=_gate(selected_entity_id="node-9"), plan_id="plan-2",
    )

    assert "description" not in create.entity_operations[0].properties
    assert "description" not in reuse.entity_operations[0].properties


def _review_item(incoming: dict, candidate_type: str = "TestCase") -> dict:
    plan = ExecutionPlan(
        plan_id="plan-1", action=ExecutionAction.QUEUE_FOR_REVIEW,
        mapping_decision="REQUIRES_REVIEW", justification="needs review",
        execution_metadata={"source_temporary_id": "temp-1"},
    )
    return {
        "queue_type": "NODE_ADMISSION",
        "execution_plan_json": plan.model_dump(mode="json"),
        "mapping_context_json": {
            "incoming_entity": incoming,
            "candidate_scores": [{
                "candidate": {"entity_id": "node-9", "name": "TC-101", "kg_node_type": candidate_type},
            }],
        },
        "ontology_context_json": {"customer_id": "c1"},
    }


def _decision(action: str, selected_entity_id=None):
    from kbfabric_ingest.ingest.hitl_api import HITLDecisionRequest, ReviewAction

    return HITLDecisionRequest(action=ReviewAction(action), selected_entity_id=selected_entity_id)


def test_reviewed_plan_approve_as_new_carries_description():
    from kbfabric_ingest.ingest.hitl_api import _build_reviewed_plan

    item = _review_item({"node_type": "TestCase", "name": "TC-101",
                         "description": "Verify login", "properties": {}})

    plan = _build_reviewed_plan(item, _decision("APPROVE_AS_NEW"))

    (operation,) = plan.entity_operations
    assert operation.operation == "CREATE"
    assert operation.properties["description"] == "Verify login"


def test_reviewed_plan_approve_reuse_carries_description_to_fill_blank():
    from kbfabric_ingest.ingest.hitl_api import _build_reviewed_plan

    item = _review_item({"node_type": "TestCase", "name": "TC-101", "description": "Verify login"})

    plan = _build_reviewed_plan(item, _decision("APPROVE_REUSE", "node-9"))

    (operation,) = plan.entity_operations
    assert operation.operation == "REUSE"
    assert operation.properties == {"description": "Verify login"}


def test_reviewed_plan_without_description_adds_nothing():
    from kbfabric_ingest.ingest.hitl_api import _build_reviewed_plan

    item = _review_item({"node_type": "TestCase", "name": "TC-101"})

    new_plan = _build_reviewed_plan(item, _decision("APPROVE_AS_NEW"))
    reuse_plan = _build_reviewed_plan(item, _decision("APPROVE_REUSE", "node-9"))

    assert "description" not in new_plan.entity_operations[0].properties
    assert "description" not in reuse_plan.entity_operations[0].properties


# --------------------------------------------------------------------------- #
# HITLPlanWriter: create / reuse Cypher
# --------------------------------------------------------------------------- #

@pytest.fixture
def hitl_item():
    return {
        "review_id": "review-1",
        "ingestion_batch_id": "batch-1",
        "source_context_json": {"block_id": "block-1", "source_block_ids": ["block-1"]},
        "document_context_json": {"document_id": "doc-1", "source_file": "tests.xlsx"},
        "ontology_context_json": {
            "customer_id": "customer-1", "tenant_id": "tenant-1",
            "domain_id": "consumer_retail", "product_line_id": "pl-cards",
            "customer_ontology_id": "ontology-1", "customer_ontology_version": 2,
            "canonical_ontology_version": "5.0.1",
        },
        "mapping_context_json": {
            "incoming_entity": {"node_type": "TestCase", "name": "TC-101"},
            "candidate_scores": [{"candidate": {"entity_id": "node-9", "kg_node_type": "TestCase"}}],
            "ontology_constraints": {"relationship_types": [], "allowed_relationship_triples": []},
        },
    }


def _plan(operation: EntityOperation) -> ExecutionPlan:
    return ExecutionPlan(
        plan_id="plan-1", action=ExecutionAction.WRITE_NOW,
        mapping_decision="CREATE_NEW", justification="approved",
        entity_operations=[operation],
    )


def _create(description=None, *, entity_type="TestCase", name="TC-101") -> EntityOperation:
    properties = {"description": description} if description is not None else {}
    return EntityOperation(
        operation="CREATE", entity_type=entity_type, temporary_id="temp-1",
        name=name, properties=properties,
    )


def test_hitl_create_persists_description_and_declares_fill_blank_on_match(hitl_item):
    graph = FakeGraph()

    HITLPlanWriter(driver=graph).execute(_plan(_create("Verify login")), hitl_item)

    (query, params), = graph.queries_containing("ON CREATE SET n.name")
    assert params["description"] == "Verify login"
    assert "n.description = CASE WHEN $description = '' THEN null ELSE $description END" in query
    assert "(n.description IS NULL OR trim(n.description) = '') AND $description <> ''" in query
    # Description is its own parameter, never smuggled in through the bulk props map.
    assert "description" not in params["base_props"]
    assert [n["description"] for n in graph.nodes.values()] == ["Verify login"]


def test_hitl_create_without_description_stores_null_not_empty_string(hitl_item):
    graph = FakeGraph()

    HITLPlanWriter(driver=graph).execute(_plan(_create(None)), hitl_item)

    (query, params), = graph.queries_containing("ON CREATE SET n.name")
    assert params["description"] == ""
    assert [n["description"] for n in graph.nodes.values()] == [None]


def test_hitl_create_replay_fills_blank_but_never_overwrites_valid(hitl_item):
    graph = FakeGraph()
    writer = HITLPlanWriter(driver=graph)

    writer.execute(_plan(_create(None)), hitl_item)             # first run: nothing extracted
    writer.execute(_plan(_create("Verify login")), hitl_item)   # re-run: description now found
    writer.execute(_plan(_create("A different sentence")), hitl_item)
    writer.execute(_plan(_create(None)), hitl_item)             # empty never erases

    assert len(graph.nodes) == 1, "same entity_id must MERGE into one node"
    assert next(iter(graph.nodes.values()))["description"] == "Verify login"


def test_hitl_reuse_fills_blank_description_only(hitl_item):
    graph = FakeGraph()
    graph.nodes["node-9"] = {"entity_id": "node-9", "description": None}
    reuse = EntityOperation(
        operation="REUSE", entity_type="TestCase", entity_id="node-9",
        name="TC-101", properties={"description": "Verify login"},
    )

    HITLPlanWriter(driver=graph).execute(_plan(reuse), hitl_item)

    (query, params), = graph.queries_containing("SET n.description = $description")
    assert "(n.description IS NULL OR trim(n.description) = '')" in query
    assert "n.customer_id = $customer_id" in query, "fill must stay inside the tenant scope"
    assert graph.nodes["node-9"]["description"] == "Verify login"


def test_hitl_reuse_never_overwrites_existing_description(hitl_item):
    graph = FakeGraph()
    graph.nodes["node-9"] = {"entity_id": "node-9", "description": "Curated by a reviewer"}
    reuse = EntityOperation(
        operation="REUSE", entity_type="TestCase", entity_id="node-9",
        name="TC-101", properties={"description": "Machine extracted"},
    )

    HITLPlanWriter(driver=graph).execute(_plan(reuse), hitl_item)

    assert graph.nodes["node-9"]["description"] == "Curated by a reviewer"


def test_hitl_reuse_without_description_issues_no_description_write(hitl_item):
    graph = FakeGraph()
    graph.nodes["node-9"] = {"entity_id": "node-9", "description": "Keep me"}
    reuse = EntityOperation(
        operation="REUSE", entity_type="TestCase", entity_id="node-9",
        name="TC-101", properties={},
    )

    HITLPlanWriter(driver=graph).execute(_plan(reuse), hitl_item)

    assert graph.queries_containing("SET n.description = $description") == []
    assert graph.nodes["node-9"]["description"] == "Keep me"


# --------------------------------------------------------------------------- #
# KGWriter.write_blocks: create / match Cypher driven through the real method
# --------------------------------------------------------------------------- #

_NON_SKIPPED_CATEGORY = next(
    c for c in BlockCategory if c.value not in {"Narrative", "Reference", "TechnicalOps"}
)
_NODE_TYPES = ["Requirement", "UserStory", "TestCase", "Defect", "Incident", "Process", "Rule"]


def _writer(graph: FakeGraph, *, lean_mode: bool = True) -> KGWriter:
    writer = KGWriter.__new__(KGWriter)
    writer.config = {"batch_size": 50}
    writer.llm_client = None
    writer.logger = MagicMock()
    writer.lean_mode = lean_mode
    writer.driver = graph
    writer.uri = "bolt://test:7687"
    writer._run_context = SimpleNamespace(
        tenant_context=SimpleNamespace(customer_id="customer-1", tenant_id="tenant-1"),
    )
    writer._runtime_ontology = lambda: {
        "node_types": [{"name": name} for name in _NODE_TYPES],
        "relationship_types": [],
    }
    writer._get_spine_entity_ids = lambda _domain: {}
    return writer


def _block(entities: list[dict], *, block_id: str = "block-1") -> EnrichedBlock:
    return EnrichedBlock(
        block=CanonicalBlock(
            block_id=block_id, source_file="tests.xlsx", file_type="xlsx",
            domain="consumer_retail", block_index=0, block_type="table_row",
            text="row", metadata={"customer_id": "customer-1", "tenant_id": "tenant-1"},
        ),
        block_category=_NON_SKIPPED_CATEGORY,
        candidate_entities=entities, candidate_relationships=[],
        embedding=[], pii_spans=[], original_text_redacted="row", masked_text="row",
    )


def _entity(entity_type: str, value: str, description=None) -> dict:
    entity = {"type": entity_type, "value": value, "confidence": 0.95}
    if description is not None:
        entity["description"] = description
    return entity


def _entity_queries(graph: FakeGraph) -> list[tuple[str, dict]]:
    return [(q, p) for q, p in graph.calls if "MERGE (e:" in q and "ON CREATE SET" in q]


@pytest.mark.parametrize("entity_type,value,text", [
    ("Requirement", "REQ-1", "The system shall lock accounts after 5 failures"),
    ("UserStory", "US-4", "As a user I can reset my password"),
    ("TestCase", "TC-101", "Verify login with expired password"),
    ("Defect", "DEF-7", "Checkout total is wrong after coupon"),
    ("Incident", "INC-9", "Payment gateway timeout in production"),
    ("Process", "Underwriting", "Assess applicant credit risk before approval"),
])
@pytest.mark.parametrize("lean_mode", [True, False])
def test_write_blocks_persists_description_for_every_entity_type(entity_type, value, text, lean_mode):
    graph = FakeGraph()
    writer = _writer(graph, lean_mode=lean_mode)

    writer.write_blocks([_block([_entity(entity_type, value, text)])], {})

    (query, params), = _entity_queries(graph)
    assert params["description"] == text
    assert params["entity_type"] == entity_type
    assert "e.description = CASE WHEN $description <> '' THEN $description ELSE null END" in query
    assert [n["description"] for n in graph.nodes.values()] == [text]


@pytest.mark.parametrize("lean_mode", [True, False])
def test_write_blocks_match_clause_is_fill_blank_only(lean_mode):
    graph = FakeGraph()

    _writer(graph, lean_mode=lean_mode).write_blocks(
        [_block([_entity("TestCase", "TC-101", "Verify login")])], {}
    )

    (query, _params), = _entity_queries(graph)
    on_match = query.split("ON MATCH SET", 1)[1]
    assert (
        "e.description = CASE WHEN (e.description IS NULL OR trim(e.description) = '') "
        "AND $description <> '' THEN $description ELSE e.description END"
    ) in on_match


@pytest.mark.parametrize("missing", [None, "", "   "])
def test_write_blocks_missing_description_stays_unset(missing):
    graph = FakeGraph()
    entity = _entity("Process", "Underwriting")
    if missing is not None:
        entity["description"] = missing

    _writer(graph).write_blocks([_block([entity])], {})

    (_query, params), = _entity_queries(graph)
    assert params["description"] == ""
    assert [n["description"] for n in graph.nodes.values()] == [None]


def test_write_blocks_multiple_entities_keep_their_own_descriptions():
    graph = FakeGraph()
    entities = [
        _entity("TestCase", "TC-101", "Verify login with expired password"),
        _entity("Requirement", "REQ-1"),            # cross-linked, no description of its own
        _entity("Process", "Underwriting"),         # source never describes it
    ]

    _writer(graph).write_blocks([_block(entities)], {})

    by_type = {p["entity_type"]: p["description"] for _q, p in _entity_queries(graph)}
    assert by_type == {
        "TestCase": "Verify login with expired password",
        "Requirement": "",
        "Process": "",
    }
    assert len(graph.nodes) == 3


def test_write_blocks_reingestion_updates_same_node_without_duplicates():
    graph = FakeGraph()
    writer = _writer(graph)

    # Run 1: legacy extraction produced the entity with no description.
    writer.write_blocks([_block([_entity("TestCase", "TC-101")])], {})
    (only_id,) = graph.nodes
    assert graph.nodes[only_id]["description"] is None

    # Run 2: fixed extraction now supplies it -> same node, description filled.
    writer.write_blocks([_block([_entity("TestCase", "TC-101", "Verify login")])], {})
    assert list(graph.nodes) == [only_id]
    assert graph.nodes[only_id]["description"] == "Verify login"

    # Run 3: a different/empty value must not change or erase it.
    writer.write_blocks([_block([_entity("TestCase", "TC-101", "Different wording")])], {})
    writer.write_blocks([_block([_entity("TestCase", "TC-101")])], {})
    assert list(graph.nodes) == [only_id]
    assert graph.nodes[only_id]["description"] == "Verify login"


def test_write_blocks_same_entity_in_two_blocks_dedups_and_keeps_description():
    graph = FakeGraph()
    blocks = [
        _block([_entity("TestCase", "TC-101", "Verify login")], block_id="block-1"),
        _block([_entity("TestCase", "TC-101")], block_id="block-2"),   # bare mention
    ]

    _writer(graph).write_blocks(blocks, {})

    assert len(graph.nodes) == 1
    assert next(iter(graph.nodes.values()))["description"] == "Verify login"


def test_write_blocks_bare_mention_first_then_described_still_fills():
    graph = FakeGraph()
    blocks = [
        _block([_entity("TestCase", "TC-101")], block_id="block-1"),
        _block([_entity("TestCase", "TC-101", "Verify login")], block_id="block-2"),
    ]

    _writer(graph).write_blocks(blocks, {})

    assert len(graph.nodes) == 1
    assert next(iter(graph.nodes.values()))["description"] == "Verify login"


def test_write_blocks_entity_id_ignores_description():
    """Node identity must not depend on description text (no new nodes on re-describe)."""
    graph = FakeGraph()
    writer = _writer(graph)

    writer.write_blocks([_block([_entity("Defect", "DEF-7", "first wording")])], {})
    writer.write_blocks([_block([_entity("Defect", "DEF-7", "second wording")])], {})

    ids = {p["entity_id"] for _q, p in _entity_queries(graph)}
    assert len(ids) == 1
