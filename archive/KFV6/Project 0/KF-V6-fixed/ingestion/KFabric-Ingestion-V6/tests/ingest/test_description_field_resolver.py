"""Tests for the generic, ontology-aware entity description resolver.

Objective: every ontology entity type gets a description only from the source
text that belongs to it. These tests protect the invariants that matter for the
graph: the right column wins (explicit description > scenario/summary > title),
an entity never takes a neighbor's text or its own name/ID, and absent or
placeholder content leaves the description unset instead of inventing one.
"""

import pytest

from kbfabric_ingest.ingest.requirement_entity_fields import (
    clean_description,
    description_field_tiers,
    description_fields_from_ontology,
    description_from_kv_pairs,
    entity_with_optional_fields,
    extract_entity_description_from_text,
    extract_requirement_description_from_text,
    fill_missing_description,
    normalize_description_fields,
    parse_labeled_fields,
    resolve_description_from_kv,
)


# ---------------------------------------------------------------------------
# Per-entity-type column mappings
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "entity_type,value,kv,expected",
    [
        ("Requirement", "FR-01",
         {"Requirement ID": "FR-01", "Requirement Description": "The system shall validate repayment type."},
         "The system shall validate repayment type."),
        ("Requirement", "FR-01",
         {"Requirement ID": "FR-01", "Description": "The system shall validate repayment type."},
         "The system shall validate repayment type."),
        ("TestCase", "TC_001",
         {"Test Case ID": "TC_001", "Scenario": "Validate successful loan booking."},
         "Validate successful loan booking."),
        ("TestCase", "TC_001",
         {"Test Case ID": "TC_001", "Test Scenario": "Validate successful loan booking."},
         "Validate successful loan booking."),
        ("TestCase", "TC_001",
         {"Test Case ID": "TC_001", "Test Case Description": "Booking with valid collateral succeeds."},
         "Booking with valid collateral succeeds."),
        ("TestCase", "TC_001",
         {"Test Case ID": "TC_001", "Test Case Title": "Loan booking happy path"},
         "Loan booking happy path"),
        ("Defect", "DEF-CL-001",
         {"Defect ID": "DEF-CL-001", "Defect Description": "Interest accrual not suspended."},
         "Interest accrual not suspended."),
        ("Defect", "DEF-CL-001",
         {"Defect ID": "DEF-CL-001", "Summary": "Interest accrual not suspended."},
         "Interest accrual not suspended."),
        ("Defect", "DEF-CL-001",
         {"Defect ID": "DEF-CL-001", "Title": "Interest accrual not suspended."},
         "Interest accrual not suspended."),
        ("Incident", "INC-LOAN-089",
         {"Incident ID": "INC-LOAN-089", "Incident Description": "Bullet repayment not applied."},
         "Bullet repayment not applied."),
        ("Incident", "INC-LOAN-089",
         {"Incident ID": "INC-LOAN-089", "Summary": "Bullet repayment not applied."},
         "Bullet repayment not applied."),
        ("Incident", "INC-LOAN-089",
         {"Incident ID": "INC-LOAN-089", "Title": "Bullet repayment not applied."},
         "Bullet repayment not applied."),
        ("Process", "Loan Booking",
         {"Process Name": "Loan Booking", "Process Description": "Validates and books approved loans."},
         "Validates and books approved loans."),
        ("Process", "Loan Booking",
         {"Process Name": "Loan Booking", "Process Details": "Validates and books approved loans."},
         "Validates and books approved loans."),
        ("Process", "Loan Booking",
         {"Process Name": "Loan Booking", "Description": "Validates and books approved loans."},
         "Validates and books approved loans."),
        ("UserStory", "US-12",
         {"Story ID": "US-12", "Story Description": "As an RM I want schedules."},
         "As an RM I want schedules."),
        ("UserStory", "US-12",
         {"Story ID": "US-12", "User Story": "As an RM I want schedules."},
         "As an RM I want schedules."),
        ("UserStory", "US-12",
         {"Story ID": "US-12", "Summary": "RM schedules"},
         "RM schedules"),
    ],
)
def test_entity_specific_columns_resolve_to_their_description(entity_type, value, kv, expected):
    assert description_from_kv_pairs(kv, entity_type, value=value) == expected


def test_future_entity_types_work_from_the_type_name_without_code_changes():
    """Types with no alias table derive ``<type> description`` from their name."""
    kv = {"Control ID": "CTRL-7", "Control Description": "Dual approval on payouts."}
    assert description_from_kv_pairs(kv, "Control", value="CTRL-7") == "Dual approval on payouts."

    kv = {"Id": "SYS-1", "Data Product Description": "Curated customer data."}
    assert description_from_kv_pairs(kv, "DataProduct", value="SYS-1") == "Curated customer data."

    # Generic "Description" still applies to a type the code has never heard of.
    assert description_from_kv_pairs({"Description": "Anything."}, "BrandNewType") == "Anything."


# ---------------------------------------------------------------------------
# Column-name tolerance
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "column",
    ["Test Scenario", "test scenario", "TEST SCENARIO", "Test_Scenario", "test-scenario",
     "Test  Scenario ", "test_scenario:"],
)
def test_column_matching_ignores_case_spaces_underscores_and_hyphens(column):
    kv = {"TC ID": "TC_001", column: "Validate successful loan booking."}
    assert description_from_kv_pairs(kv, "TestCase", value="TC_001") == "Validate successful loan booking."


# ---------------------------------------------------------------------------
# Priority, exclusions, quality
# ---------------------------------------------------------------------------


def test_explicit_description_beats_scenario_summary_and_title():
    kv = {
        "Title": "Title text", "Summary": "Summary text",
        "Scenario": "Scenario text", "Description": "Explicit description",
    }
    assert description_from_kv_pairs(kv, "TestCase", value="TC_1") == "Explicit description"


def test_scenario_or_summary_beats_title():
    assert description_from_kv_pairs(
        {"Title": "Title text", "Scenario": "Scenario text"}, "TestCase", value="TC_1"
    ) == "Scenario text"
    assert description_from_kv_pairs(
        {"Title": "Title text", "Summary": "Summary text"}, "Defect", value="D-1"
    ) == "Summary text"


def test_id_columns_never_become_descriptions():
    kv = {"Test Case ID": "TC_001", "Scenario ID": "SC-9", "Defect Number": "12"}
    assert description_from_kv_pairs(kv, "TestCase", value="TC_001") is None


def test_description_equal_to_entity_name_or_id_is_dropped():
    kv = {"Description": "TC_001"}
    assert description_from_kv_pairs(kv, "TestCase", value="tc_001") is None
    assert description_from_kv_pairs({"Description": "Loan Booking"}, "Process", value="Loan Booking") is None


def test_repeated_id_prefix_is_stripped_from_description():
    assert clean_description("TC_001 : Validate booking", "TC_001") == "Validate booking"
    assert clean_description("TC_001 - Validate booking", "TC_001") == "Validate booking"


@pytest.mark.parametrize("placeholder", ["", "   ", "N/A", "na", "None", "null", "TBD", "-", "--", "Not Applicable"])
def test_blank_and_placeholder_descriptions_stay_unset(placeholder):
    assert description_from_kv_pairs({"Description": placeholder}, "TestCase", value="TC_1") is None


def test_title_is_never_used_as_a_process_or_requirement_description():
    """A name/title column for these types is an identity, not an explanation."""
    assert description_from_kv_pairs({"Title": "Loan Booking Process"}, "Process", value="Loan Booking") is None
    assert description_from_kv_pairs({"Title": "Loan limits"}, "Requirement", value="FR-1") is None


def test_other_entities_descriptions_are_not_borrowed():
    """A 'Requirement Description' column in a TestCase row is the requirement's text."""
    kv = {
        "Test Case ID": "TC_001",
        "Linked Requirement": "FR-04",
        "Requirement Description": "The system shall generate repayment schedules.",
    }
    assert description_from_kv_pairs(kv, "TestCase", value="TC_001") is None


def test_description_is_truncated_to_2000_chars():
    resolved = description_from_kv_pairs({"Description": "x" * 5000}, "TestCase", value="TC_1")
    assert len(resolved) == 2000


# ---------------------------------------------------------------------------
# Ontology-configured fields (``description_fields``)
# ---------------------------------------------------------------------------


def test_configured_list_has_highest_priority_even_over_explicit_description():
    kv = {"Description": "Generic", "Business Objective": "Configured objective"}
    assert description_from_kv_pairs(
        kv, "TestCase", value="TC_1", configured_fields=["Business Objective"]
    ) == "Configured objective"


def test_configured_tiers_and_use_defaults_false():
    configured = {"summary": ["Business Objective"], "use_defaults": False}
    assert description_from_kv_pairs(
        {"Description": "Generic", "Business Objective": "Configured"}, "TestCase",
        value="TC_1", configured_fields=configured,
    ) == "Configured"
    # defaults are off: a generic Description is no longer used
    assert description_from_kv_pairs(
        {"Description": "Generic"}, "TestCase", value="TC_1", configured_fields=configured
    ) is None


def test_configured_fields_outrank_legacy_requirement_matching():
    kv = {"Requirement ID": "FR-1", "Statement": "Legacy statement", "Intent": "Configured intent"}
    assert description_from_kv_pairs(
        kv, "Requirement", value="FR-1", configured_fields=["Intent"]
    ) == "Configured intent"


def test_description_fields_are_read_from_the_composed_ontology():
    ontology = {"node_types": [
        {"name": "TestCase", "description_fields": ["Scenario Goal"]},
        {"name": "Process"},
    ]}
    assert description_fields_from_ontology(ontology, "testcase") == ["Scenario Goal"]
    assert description_fields_from_ontology(ontology, "Process") is None
    assert description_fields_from_ontology(ontology, "Unknown") is None
    assert description_fields_from_ontology(None, "TestCase") is None
    # A bare node-type/guidance dict is accepted as well
    assert description_fields_from_ontology({"description_fields": ["A"]}, "X") == ["A"]


def test_normalize_description_fields_accepts_list_dict_and_garbage():
    assert normalize_description_fields(["A b", "a_b"])["configured"] == ["a b"]
    cfg = normalize_description_fields({"explicit": ["X"], "title": "T", "use_defaults": False})
    assert cfg["tiers"]["explicit"] == ["x"] and cfg["tiers"]["title"] == ["t"]
    assert cfg["use_defaults"] is False
    assert normalize_description_fields(None) == {"configured": [], "tiers": {}, "use_defaults": True}
    assert normalize_description_fields(42)["configured"] == []


def test_tier_order_is_explicit_then_summary_then_title():
    tiers = description_field_tiers("TestCase")
    assert tiers[0][0] == "test case description"
    assert "scenario" in tiers[1]
    assert tiers[-1][-1] == "title"


# ---------------------------------------------------------------------------
# Unstructured text
# ---------------------------------------------------------------------------


def test_pipe_delimited_test_case_block_uses_scenario_for_the_test_case():
    text = (
        "Test Case CLOS_DEL_SCN_004_TC_001 | Scenario: Delinquency processing for Long Term Loan | "
        "Priority: High | Requirement: DEL_CL_RTM_001 | Step 1: Login"
    )
    assert extract_entity_description_from_text(
        text, "TestCase", "CLOS_DEL_SCN_004_TC_001"
    ) == "Delinquency processing for Long Term Loan"


def test_multiline_labeled_defect_block():
    text = "Defect: SYN-CL-3015\nSummary: Interest Accrual not suspended after NAB classification\nSeverity: High"
    assert extract_entity_description_from_text(
        text, "Defect", "SYN-CL-3015"
    ) == "Interest Accrual not suspended after NAB classification"


def test_id_prefix_description_still_works_for_every_type():
    for entity_type in ("TestCase", "Defect", "Incident", "Control", "Regulation"):
        assert extract_entity_description_from_text(
            f"ID-9: Something explicit for {entity_type}.", entity_type, "ID-9"
        ) == f"Something explicit for {entity_type}."


def test_cross_referenced_entity_does_not_inherit_the_primary_description():
    """A Requirement ID mentioned inside a Defect block is a reference, not the subject."""
    text = "SYN-CL-3015: Interest accrual not suspended\nDescription: Accrual continues after NAB.\nLinked: USR-365"
    assert extract_entity_description_from_text(text, "Requirement", "USR-365", primary=False) is None
    assert extract_entity_description_from_text(text, "Defect", "SYN-CL-3015") == "Interest accrual not suspended"


def test_non_primary_entity_keeps_text_bound_to_its_own_id():
    text = "TC-LOAN-1 | Scenario: Booking\nREQ-LOAN-7: The system shall accrue interest daily."
    assert extract_entity_description_from_text(
        text, "Requirement", "REQ-LOAN-7", primary=False
    ) == "The system shall accrue interest daily."


def test_unstructured_id_only_and_empty_text_leave_description_unset():
    assert extract_entity_description_from_text("TC_001", "TestCase", "TC_001") is None
    assert extract_entity_description_from_text("", "TestCase", "TC_001") is None
    assert extract_entity_description_from_text("Some prose.", "Process", "") is None


def test_process_gets_a_description_only_from_explicit_source_content():
    text = "Process: Loan Booking\nProcess Description: Validates and books approved loans."
    assert extract_entity_description_from_text(
        text, "Process", "Loan Booking"
    ) == "Validates and books approved loans."
    # A procedure with no explanatory field stays description-less.
    steps = "Loan Booking\nStep 1: Open booking screen\nStep 2: Enter amount"
    assert extract_entity_description_from_text(steps, "Process", "Loan Booking") is None


def test_parse_labeled_fields_ignores_sentences_masquerading_as_labels():
    fields = parse_labeled_fields(
        "The system shall do something very long here for sure: yes\nScenario: Real scenario"
    )
    assert fields == {"Scenario": "Real scenario"}


# ---------------------------------------------------------------------------
# Multiple entities, different descriptions
# ---------------------------------------------------------------------------


def test_rows_resolve_independently_with_their_own_descriptions():
    rows = [
        ("TC_001", {"Test Case ID": "TC_001", "Scenario": "Validate successful loan booking."}),
        ("TC_002", {"Test Case ID": "TC_002", "Scenario": "Reject booking without collateral."}),
        ("TC_003", {"Test Case ID": "TC_003", "Scenario": ""}),
    ]
    resolved = {value: description_from_kv_pairs(kv, "TestCase", value=value) for value, kv in rows}
    assert resolved == {
        "TC_001": "Validate successful loan booking.",
        "TC_002": "Reject booking without collateral.",
        "TC_003": None,
    }


def test_two_ids_of_the_same_type_in_one_unstructured_text_are_not_given_the_block_description():
    text = "TC_001 and TC_002\nDescription: Shared prose that belongs to neither id."
    # Callers pass primary=False when the block is not about exactly one entity.
    assert extract_entity_description_from_text(text, "TestCase", "TC_001", primary=False) is None


# ---------------------------------------------------------------------------
# Merge helper and entity builder
# ---------------------------------------------------------------------------


def test_fill_missing_description_never_overwrites_an_existing_description():
    entity = {"type": "TestCase", "value": "TC_1", "description": "Existing"}
    assert fill_missing_description(entity, "New") is False
    assert entity["description"] == "Existing"


@pytest.mark.parametrize("existing", [None, "", "   "])
def test_fill_missing_description_fills_blank_values(existing):
    entity = {"type": "TestCase", "value": "TC_1"}
    if existing is not None:
        entity["description"] = existing
    assert fill_missing_description(entity, "Scenario text") is True
    assert entity["description"] == "Scenario text"


def test_fill_missing_description_rejects_blank_placeholder_and_identity():
    entity = {"type": "TestCase", "value": "TC_1"}
    for bad in (None, "", "N/A", "tc_1"):
        assert fill_missing_description(entity, bad) is False
    assert "description" not in entity


def test_entity_builder_omits_description_when_absent():
    assert "description" not in entity_with_optional_fields("Process", "Loan Booking", 0.9, description=None)
    assert entity_with_optional_fields("Process", "Loan Booking", 0.9, description="  Books loans. ")[
        "description"
    ] == "Books loans."


# ---------------------------------------------------------------------------
# Requirement regression (existing behavior must not change)
# ---------------------------------------------------------------------------


def test_one_argument_description_from_kv_pairs_is_unchanged():
    kv = {"Requirement ID": "FR-01", "Requirement Description": "The system shall validate."}
    assert description_from_kv_pairs(kv) == "The system shall validate."
    assert description_from_kv_pairs({"Requirement ID": "FR-01"}) is None
    # Legacy broad matching (statement/detail/summary substring columns)
    assert description_from_kv_pairs({"Key Statement": "Legacy text"}) == "Legacy text"


def test_requirement_keeps_legacy_column_matching_when_type_is_given():
    kv = {"Requirement ID": "FR-02", "Business Statement Text": "The system shall apply bullet repayment."}
    assert description_from_kv_pairs(kv, "Requirement", value="FR-02") == (
        "The system shall apply bullet repayment."
    )


def test_requirement_text_extraction_paths_are_unchanged():
    statement = "The system shall allow bullet repayment configuration."
    assert extract_requirement_description_from_text(f"FR-01: {statement}", "FR-01") == statement
    assert extract_entity_description_from_text(f"FR-01: {statement}", "Requirement", "FR-01") == statement
    assert extract_entity_description_from_text("FR-03", "Requirement", "FR-03") is None
    assert extract_entity_description_from_text(
        f"Requirement Description: {statement}", "Requirement", "FR-01"
    ) == statement


def test_resolve_returns_none_for_empty_input():
    assert resolve_description_from_kv({}, "TestCase") is None
    assert resolve_description_from_kv(None, "TestCase") is None
