"""Description extraction across every IE path (structured, rule-based, ID-signal, LLM Pass 2).

Objective: the same source-grounded description rules apply no matter which
extraction path produced the entity. Invariants protected here:

* the block's primary entity (and only it) takes the row/block description;
* cross-linked entities never inherit a neighbor's description;
* an existing description is never replaced, and absent source text leaves the
  description unset (nothing is invented);
* Requirement/UserStory behavior is unchanged.
"""

import importlib
import sys
from types import ModuleType
from unittest.mock import MagicMock

import pytest


def _make_ie_client_importable() -> None:
    """Stub only the heavy optional dependencies that are not installed here.

    Real modules are always preferred; stubs apply solely when an import fails
    (e.g. a unit-test environment without document parsers or OTel exporters).
    """
    try:
        importlib.import_module("kbfabric_ingest._common.telemetry")
    except Exception:  # noqa: BLE001 - any broken optional telemetry stack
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
            importlib.import_module("kbfabric_ingest.ingest.ie_client")
            return
        except ModuleNotFoundError as exc:
            missing = exc.name or ""
            if missing.startswith("kbfabric_ingest") or missing in stubbed or not missing:
                raise
            stubbed.add(missing)
            sys.modules[missing] = MagicMock()
    raise RuntimeError("could not make ie_client importable")


_make_ie_client_importable()

from kbfabric_ingest.ingest import ie_client as ie_client_module  # noqa: E402
from kbfabric_ingest.ingest.ie_client import IEClient, ImageIEResult  # noqa: E402
from kbfabric_ingest.ingest.lane2_two_pass import (  # noqa: E402
    CategoryExtractionPrompt,
    YamlOntologyProvider,
    _normalize_pass2_entity,
    build_lane2_ontology,
)
from kbfabric_ingest.ingest.models import CanonicalBlock  # noqa: E402
from kbfabric_ingest.ingest.requirement_entity_fields import (  # noqa: E402
    description_fields_from_ontology,
)


def _client(runtime_ontology=None) -> IEClient:
    client = object.__new__(IEClient)
    client._runtime_ontology = runtime_ontology
    client.logger = MagicMock()
    return client


def _block(text: str, block_type: str = "table_row", block_id: str = "block-1") -> CanonicalBlock:
    return CanonicalBlock(
        block_id=block_id, source_file="source.xlsx", file_type="xlsx",
        domain="banking", block_index=0, block_type=block_type,
        text=text, metadata={},
    )


def _entity(result: dict, entity_type: str, value: str | None = None) -> dict:
    matches = [
        e for e in result["entities"]
        if e["type"] == entity_type and (value is None or e["value"] == value)
    ]
    assert len(matches) == 1, f"expected one {entity_type} {value}, got {result['entities']}"
    return matches[0]


# ---------------------------------------------------------------------------
# Structured table rows (the Requirement-only restriction is removed)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "text,entity_type,value,expected",
    [
        ("Test Case ID: TC_001, Scenario: Validate successful loan booking., Priority: High",
         "TestCase", "TC_001", "Validate successful loan booking."),
        ("Defect ID: DEF-CL-001, Summary: Interest accrual not suspended, Severity: High",
         "Defect", "DEF-CL-001", "Interest accrual not suspended"),
        ("Incident ID: INC-LOAN-089, Incident Description: Bullet repayment not applied, Status: Open",
         "Incident", "INC-LOAN-089", "Bullet repayment not applied"),
        ("User Story ID: US-12, Story Description: As an RM I want schedules, Sprint: 4",
         "UserStory", "US-12", "As an RM I want schedules"),
        ("Requirement ID: FR-02, Requirement Description: The system shall apply bullet repayment.",
         "Requirement", "FR-02", "The system shall apply bullet repayment."),
    ],
)
def test_structured_row_populates_primary_entity_description(text, entity_type, value, expected):
    result = _client()._extract_structured_table_row(_block(text), text)

    assert result["kg_node_type"] == entity_type
    entity = _entity(result, entity_type, value)
    assert entity["value"] == value
    assert entity["description"] == expected
    assert entity["description"] != entity["value"]


def test_structured_row_without_description_leaves_property_unset():
    text = "Test Case ID: TC_009, Priority: High, Status: Ready"
    result = _client()._extract_structured_table_row(_block(text), text)

    assert "description" not in _entity(result, "TestCase", "TC_009")


def test_cross_linked_entities_get_no_description_from_the_row():
    """The row's Requirement Description column describes the requirement, not the test case."""
    text = (
        "Test Case ID: TC_001, Scenario: Validate booking, Linked Requirement: FR-04, "
        "Requirement Description: The system shall generate repayment schedules."
    )
    result = _client()._extract_structured_table_row(_block(text), text)

    assert _entity(result, "TestCase", "TC_001")["description"] == "Validate booking"
    assert "description" not in _entity(result, "Requirement", "FR-04")
    assert result["relationships"][0]["rel_type"] == "COVERS"


def test_each_row_in_a_document_keeps_its_own_description():
    rows = {
        "TC_001": "Test Case ID: TC_001, Scenario: Validate successful loan booking.",
        "TC_002": "Test Case ID: TC_002, Scenario: Reject booking without collateral.",
        "TC_003": "Test Case ID: TC_003, Priority: High",
    }
    client = _client()
    described = {}
    for index, (value, text) in enumerate(rows.items()):
        result = client._extract_structured_table_row(_block(text, block_id=f"b{index}"), text)
        described[value] = _entity(result, "TestCase", value).get("description")

    assert described == {
        "TC_001": "Validate successful loan booking.",
        "TC_002": "Reject booking without collateral.",
        "TC_003": None,
    }


def test_ontology_configured_description_fields_drive_structured_rows():
    ontology = build_lane2_ontology(
        customer_ontology={"domains": []},
        canonical_model={
            "block_categories": [], "relationship_types": [],
            "node_types": [{"name": "TestCase"}],
        },
        extraction_policy={"node_types": [
            {"name": "TestCase", "description_fields": ["Business Goal"]},
        ]},
    )
    client = _client(ontology)
    text = "Test Case ID: TC_001, Description: Generic text, Business Goal: Reduce booking errors"
    result = client._extract_structured_table_row(_block(text), text)

    assert client._description_fields_for("TestCase") == ["Business Goal"]
    assert _entity(result, "TestCase", "TC_001")["description"] == "Reduce booking errors"


def test_description_fields_lookup_tolerates_an_unconfigured_client():
    client = object.__new__(IEClient)  # no _runtime_ontology attribute at all
    assert client._description_fields_for("TestCase") is None
    assert description_fields_from_ontology({"node_types": []}, "TestCase") is None


# ---------------------------------------------------------------------------
# Rule-based extraction
# ---------------------------------------------------------------------------


def test_rule_based_test_case_block_takes_scenario_as_description():
    text = (
        "Test Case CLOS_DEL_SCN_004_TC_001 | Scenario: Delinquency processing for Long Term Loan | "
        "Priority: High | Requirement: DEL_CL_RTM_001 | Step 1: Login to LOS_Core"
    )
    result = _client()._rule_based_ie(_block(text, block_type="paragraph"))

    assert result["kg_node_type"] == "TestCase"
    entity = _entity(result, "TestCase", "CLOS_DEL_SCN_004_TC_001")
    assert entity["description"] == "Delinquency processing for Long Term Loan"


def test_rule_based_defect_block_description_and_unrelated_references_stay_bare():
    text = "SYN-CL-3015: Interest Accrual not suspended after NAB classification\nLinked: TC-LOAN-002"
    result = _client()._rule_based_ie(_block(text, block_type="paragraph"))

    assert result["kg_node_type"] == "Defect"
    assert _entity(result, "Defect", "SYN-CL-3015")["description"] == (
        "Interest Accrual not suspended after NAB classification"
    )
    assert "description" not in _entity(result, "TestCase", "TC-LOAN-002")


def test_rule_based_incident_block_describes_incident_but_not_related_process():
    text = (
        "INC-LOAN-089: Production incident - bullet repayment not applied to 12 new loans.\n"
        "Related Process: Loan Booking"
    )
    result = _client()._rule_based_ie(_block(text, block_type="paragraph"))

    assert result["kg_node_type"] == "Incident"
    assert _entity(result, "Incident", "INC-LOAN-089")["description"] == (
        "Production incident - bullet repayment not applied to 12 new loans."
    )
    process = _entity(result, "Process", "Loan Booking")
    assert "description" not in process  # a process name alone is not a description


def test_rule_based_blocks_without_source_description_stay_unset():
    result = _client()._rule_based_ie(_block("INC-LOAN-090", block_type="incident_row"))
    assert "description" not in _entity(result, "Incident", "INC-LOAN-090")

    result = _client()._rule_based_ie(_block("Test Case TC-LOAN-005", block_type="paragraph"))
    assert "description" not in _entity(result, "TestCase", "TC-LOAN-005")


def test_rule_based_user_story_and_requirement_behavior_is_unchanged():
    story = "As a relationship manager, I want bullet schedules so that SME loans are flexible."
    result = _client()._rule_based_ie(_block(story, block_type="paragraph"))
    assert result["kg_node_type"] == "UserStory"
    assert result["entities"][0]["description"] == story

    result = _client()._rule_based_ie(
        _block("FR-01: The system shall allow bullet repayment.", block_type="paragraph")
    )
    assert result["kg_node_type"] == "Requirement"
    assert _entity(result, "Requirement", "FR-01")["description"] == "The system shall allow bullet repayment."


# ---------------------------------------------------------------------------
# ID-signal extraction and merging
# ---------------------------------------------------------------------------


def test_id_signal_merges_description_into_existing_entity_without_duplicating():
    client = _client()
    entities = [{"type": "TestCase", "value": "TC-LOAN-001", "confidence": 0.9}]
    text = "Test Case TC-LOAN-001 | Scenario: Booking happy path | Requirement: FR-04"

    merged = client._augment_entities_with_id_signals(entities, text, primary_type="TestCase")

    test_cases = [e for e in merged if e["type"] == "TestCase"]
    assert len(test_cases) == 1
    assert test_cases[0]["description"] == "Booking happy path"
    requirement = next(e for e in merged if e["type"] == "Requirement")
    assert "description" not in requirement  # referenced, not described, by this block


def test_id_signal_never_overwrites_an_existing_description():
    client = _client()
    entities = [{
        "type": "TestCase", "value": "TC-LOAN-001", "confidence": 0.9,
        "description": "LLM provided description",
    }]
    client._augment_entities_with_id_signals(
        entities, "Test Case TC-LOAN-001 | Scenario: Something else", primary_type="TestCase"
    )
    assert entities[0]["description"] == "LLM provided description"


def test_id_signals_for_several_ids_do_not_share_the_block_description():
    client = _client()
    text = "TC-LOAN-001 and TC-LOAN-002 were both run\nDescription: shared prose"
    signals = client._extract_id_signals(text, primary_type="TestCase")

    assert {s["value"] for s in signals} == {"TC-LOAN-001", "TC-LOAN-002"}
    assert all("description" not in s for s in signals)


def test_id_signal_description_for_a_single_primary_id():
    signals = _client()._extract_id_signals(
        "Defect: DEF-CL-001\nSummary: Accrual not suspended", primary_type="Defect"
    )
    assert signals[0]["description"] == "Accrual not suspended"


# ---------------------------------------------------------------------------
# Merge / dedup of strip results
# ---------------------------------------------------------------------------


def _strip_result(entities):
    return ImageIEResult(
        description="diagram", block_category="ProcessDiagram", kg_node_type="Process",
        entities=entities, relationships=[],
    )


def test_tiled_merge_keeps_first_description_and_fills_a_missing_one():
    blocks = [_block("strip", block_type="image", block_id=f"s{i}") for i in range(2)]
    results = [
        _strip_result([
            {"type": "Process", "value": "Loan Booking", "confidence": 0.9},
            {"type": "Process", "value": "Loan Approval", "confidence": 0.9, "description": "First text"},
        ]),
        _strip_result([
            {"type": "Process", "value": "loan booking", "confidence": 0.9, "description": "Books approved loans."},
            {"type": "Process", "value": "Loan Approval", "confidence": 0.9, "description": "Second text"},
        ]),
    ]

    _merged_block, merged = ie_client_module._merge_tiled_image_results(blocks, results)

    by_name = {e["value"].lower(): e for e in merged.entities}
    assert len(by_name) == 2  # still deduplicated
    assert by_name["loan booking"]["description"] == "Books approved loans."
    assert by_name["loan approval"]["description"] == "First text"


# ---------------------------------------------------------------------------
# LLM Pass 2 normalization
# ---------------------------------------------------------------------------


def _pack(primary: str, guidance=None, allowed=None) -> CategoryExtractionPrompt:
    return CategoryExtractionPrompt(
        category=primary, prompt_id="test", prompt_version="v1", system_prompt="",
        allowed_entity_types=allowed or [primary], allowed_relationship_types=[],
        entity_type_guidance=guidance or {}, primary_node=primary,
    )


def test_pass2_falls_back_to_source_description_for_primary_entity():
    block = _block("Test Case TC_001 | Scenario: Validate booking | Priority: High", block_type="paragraph")
    entity = _normalize_pass2_entity(
        {"value": "TC_001", "confidence": 0.9}, entity_type="TestCase",
        category="TestCase", pack=_pack("TestCase"), block=block,
    )
    assert entity["description"] == "Validate booking"


def test_pass2_related_entities_do_not_inherit_the_primary_description():
    block = _block("Test Case TC_001 | Scenario: Validate booking | Requirement: FR-04", block_type="paragraph")
    pack = _pack("TestCase", allowed=["TestCase", "Requirement", "Process"])
    for entity_type, value in (("Requirement", "FR-04"), ("Process", "Loan Booking")):
        entity = _normalize_pass2_entity(
            {"value": value, "confidence": 0.9}, entity_type=entity_type,
            category="TestCase", pack=pack, block=block,
        )
        assert "description" not in entity


def test_pass2_model_description_wins_and_name_only_descriptions_are_replaced():
    block = _block("Test Case TC_001 | Scenario: Validate booking", block_type="paragraph")
    kept = _normalize_pass2_entity(
        {"value": "TC_001", "description": "  Model summary.  ", "confidence": 0.9},
        entity_type="TestCase", category="TestCase", pack=_pack("TestCase"), block=block,
    )
    assert kept["description"] == "Model summary."

    replaced = _normalize_pass2_entity(
        {"value": "TC_001", "description": "tc_001", "confidence": 0.9},
        entity_type="TestCase", category="TestCase", pack=_pack("TestCase"), block=block,
    )
    assert replaced["description"] == "Validate booking"


def test_pass2_process_description_requires_explicit_source_content():
    pack = _pack("Process")
    explained = _normalize_pass2_entity(
        {"value": "Loan Booking", "confidence": 0.9}, entity_type="Process", category="Process", pack=pack,
        block=_block("Process: Loan Booking\nProcess Description: Validates and books approved loans.",
                     block_type="paragraph"),
    )
    assert explained["description"] == "Validates and books approved loans."

    unexplained = _normalize_pass2_entity(
        {"value": "Loan Booking", "confidence": 0.9}, entity_type="Process", category="Process", pack=pack,
        block=_block("Loan Booking\nStep 1: Open screen\nStep 2: Enter amount", block_type="paragraph"),
    )
    assert "description" not in unexplained


def test_pass2_uses_ontology_configured_description_fields():
    guidance = {"TestCase": {"name": "TestCase", "description_fields": ["Business Goal"]}}
    entity = _normalize_pass2_entity(
        {"value": "TC_001", "confidence": 0.9}, entity_type="TestCase", category="TestCase",
        pack=_pack("TestCase", guidance=guidance),
        block=_block("TC_001 | Business Goal: Reduce booking errors | Scenario: ignored", block_type="paragraph"),
    )
    assert entity["description"] == "Reduce booking errors"


def test_pass2_requirement_and_regulation_behavior_is_unchanged():
    entity = _normalize_pass2_entity(
        {"value": "REG-42", "confidence": 0.9}, entity_type="Regulation", category="Regulation",
        pack=_pack("Regulation"),
        block=_block("REG-42: Requires retention of records for seven years.", block_type="paragraph"),
    )
    assert entity["description"] == "Requires retention of records for seven years."

    id_only = _normalize_pass2_entity(
        {"value": "REG-99", "confidence": 0.9}, entity_type="Regulation", category="Regulation",
        pack=_pack("Regulation"), block=_block("REG-99", block_type="paragraph"),
    )
    assert "description" not in id_only


def test_pass2_prompt_contract_covers_every_entity_type_and_configured_fields():
    ontology = {
        "block_categories": [{"name": "TestCase", "maps_to_node": "TestCase"}],
        "node_types": [
            {"name": "TestCase", "description": "A test.", "description_fields": ["Business Goal"]},
            {"name": "Process", "description": "A process."},
        ],
        "relationship_types": [],
    }
    prompt = YamlOntologyProvider(ontology).get_prompt("TestCase")
    text = prompt.system_prompt

    assert prompt.primary_node == "TestCase"
    for fragment in (
        "TestCase: the scenario/objective or title",
        "Defect: the summary/title of the problem",
        "Incident: the summary/title of the event",
        "Process: one source-stated sentence",
        "never reuse another entity's text",
        "Description source fields (use in this order): business goal",
    ):
        assert fragment in text, fragment
