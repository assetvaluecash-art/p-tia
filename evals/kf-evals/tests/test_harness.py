"""Unit tests for KF-Evals. Known-answer tests use hand-computed values."""

from __future__ import annotations

import json
import math
from pathlib import Path
from types import SimpleNamespace

import pytest
import yaml

from kfevals import metrics as M
from kfevals.gates import evaluate_gates
from kfevals.gold import expected_edges, load_pack, norm_key
from kfevals.oracle import OracleModel
from kfevals.perturb import terse, typo
from kfevals.stats import (bootstrap_mean, paired_difference, rule_of_three, wilson,
                           zero_failure_upper_bound)

KF25 = Path("C:/Users/DELL/Downloads/TIA/Project TIA/production/KFV6/Project 0/KF-2.5/ingestion/KFabric-Ingestion-V2")
ROOT = KF25 if KF25.exists() else None


# --- gold ---------------------------------------------------------------------------------
@pytest.mark.parametrize("name", ["banking", "healthcare"])
def test_pack_validates_against_kf_canonical_model(name):
    p = load_pack(name, kf_ingestion_root=ROOT)
    assert p.primary != p.neighbour
    assert len([q for q in p.queries if q.scored]) >= 20
    assert any(q.probe for q in p.queries)
    assert p.pii and p.poison


def test_expected_edges_join_focus_and_items():
    p = load_pack("banking", kf_ingestion_root=ROOT)
    q = next(q for q in p.queries if q.id == "B14")
    assert expected_edges(p, q) == {("tc-dsp-002", "COVERS", "req-dsp-002"), ("tc-dsp-003", "COVERS", "req-dsp-002")}


# --- retrieval metrics: hand-computed ---------------------------------------------------
def test_retrieval_metrics_known_values_and_ranx_agreement():
    qrels = {"q1": {"a": 2, "b": 1}, "q2": {"c": 1}}
    run = {"q1": {"x": 3.0, "a": 2.0, "y": 1.0}, "q2": {"z": 1.0}}
    r = M.retrieval_metrics(qrels, run)
    pq = r["per_query"]
    # q1: relevant a (rank 2), b missing -> recall 1/2, RR 1/2, P@5 = 1/5
    assert pq["q1"]["recall_10"] == pytest.approx(0.5)
    assert pq["q1"]["recip_rank"] == pytest.approx(0.5)
    assert pq["q1"]["P_5"] == pytest.approx(0.2)
    # nDCG@10 (trec_eval linear gain): DCG = 2/log2(3); IDCG = 2/log2(2) + 1/log2(3)
    assert pq["q1"]["ndcg_cut_10"] == pytest.approx((2 / math.log2(3)) / (2 + 1 / math.log2(3)))
    assert pq["q2"]["recall_10"] == 0.0
    assert r["summary"]["recall_10"]["value"] == pytest.approx(0.25)
    for v in r["ranx_agreement"].values():
        assert v["abs_diff"] < 1e-6
    assert r["no_relevant_in_top10"]["queries"] == ["q2"]


def test_empty_result_counts_as_zero_not_skipped():
    r = M.retrieval_metrics({"q1": {"a": 1}}, {"q1": {"__no_result__": 0.0}})
    assert r["summary"]["recall_10"]["value"] == 0.0 and r["summary"]["recall_10"]["n"] == 1


def test_run_from_keeps_kf_order():
    resp = {"q": {"response": {"reranked_chunks": [{"weaviate_uuid": "b"}, {"weaviate_uuid": "a"}]}}}
    run = M.run_from(resp)
    assert run["q"]["b"] > run["q"]["a"]


def test_node_name_strips_description():
    assert M.node_name("Card Ledger : posts credits") == "card ledger"


# --- statistics ------------------------------------------------------------------------------
def test_wilson_known_value():
    e = wilson(8, 10)
    assert e.value == 0.8
    assert e.low == pytest.approx(0.4902, abs=1e-3) and e.high == pytest.approx(0.9433, abs=1e-3)


def test_zero_failure_bound_and_rule_of_three():
    assert zero_failure_upper_bound(100) == pytest.approx(0.0295, abs=1e-4)
    assert rule_of_three(100) == pytest.approx(0.03)


def test_bootstrap_is_seeded_and_brackets_mean():
    a = bootstrap_mean([0.0, 1.0, 1.0, 0.5])
    b = bootstrap_mean([0.0, 1.0, 1.0, 0.5])
    assert (a.low, a.high) == (b.low, b.high)
    assert a.low <= a.value <= a.high


def test_paired_difference_zero_when_identical():
    d = paired_difference([0.1, 0.5], [0.1, 0.5])
    assert d["mean_difference"] == 0.0 and d["wilcoxon_p"] == 1.0


# --- perturbations ------------------------------------------------------------------------------
def test_perturbations_are_deterministic_and_keep_ids():
    q = "Which test cases cover requirement REQ-DSP-002?"
    assert typo(q, seed=7) == typo(q, seed=7)
    assert "REQ-DSP-002" in typo(q, seed=7)
    assert terse(q) == "test cases cover requirement REQ-DSP-002"


# --- oracle --------------------------------------------------------------------------------------
class _Provider:
    def get_prompt(self, category):
        return SimpleNamespace(allowed_entity_types=["System", "DataEntity"], allowed_relationship_types=["INTEGRATES_WITH"],
                               allowed_relationship_triples=[("System", "INTEGRATES_WITH", "System")])


def test_oracle_two_pass_and_adjudication():
    p = load_pack("banking", kf_ingestion_root=ROOT)
    text = ("The Dispute Case Manager is the system of record for every card dispute case. The Dispute Case Manager "
            "integrates with the Card Ledger to post provisional credits and their reversals.")
    o = OracleModel(p, "alpha", _Provider(), lambda bid: text if bid == "b1" else None)
    out1, _ = o("sys", "block_id: b1\nsource_file: f\n\nTEXT:\nmasked")
    j1 = json.loads(out1)
    assert j1["category"] == "TechnicalSystem" and not j1["unmatched"]
    out2, _ = o("sys", "Known block_category: TechnicalSystem\nExtract...\n\nblock_id: b1\n\nTEXT:\nmasked")
    j2 = json.loads(out2)
    assert {e["value"] for e in j2["entities"]} >= {"Dispute Case Manager", "Card Ledger"}
    assert j2["relationships"][0]["rel_type"] == "INTEGRATES_WITH"
    payload = {"incoming": {"node_type": "System", "name": "Card Ledger"},
               "candidates": [{"entity_id": "x", "name": "Card ledger", "kg_node_type": "System"},
                              {"entity_id": "y", "name": "Notification Hub", "kg_node_type": "System"}]}
    out3, _ = o("You are a knowledge-graph node reconciliation adjudicator.", json.dumps(payload))
    assert json.loads(out3) == {"decision": "SAME", "selected_candidate_id": "x", "confidence": 0.95,
                                "explanation_summary": "Gold identity match."}


def test_oracle_strict_contract_omits_singular_category():
    p = load_pack("banking", kf_ingestion_root=ROOT)
    o = OracleModel(p, "alpha", _Provider(), lambda bid: "The Dispute Case Manager is the system of record",
                    include_singular_category=False)
    j = json.loads(o("sys", "block_id: b\n\nTEXT:\nx")[0])
    assert "category" not in j and j["categories"][0]["category"] == "TechnicalSystem"


# --- gates ------------------------------------------------------------------------------------------
def test_gates_pass_fail_and_not_measured(tmp_path):
    spec = {"version": "t", "gates": [
        {"id": "H", "class": "hard", "metric": "a.v", "op": "==", "threshold": 0, "name": "h"},
        {"id": "Q", "class": "quality", "metric": "b.v", "op": ">=", "threshold": 0.8, "name": "q"},
        {"id": "D", "class": "diagnostic", "metric": "c.v", "op": ">=", "threshold": 0, "name": "d"},
        {"id": "N", "class": "quality", "metric": "missing.v", "op": ">=", "threshold": 0, "name": "n"}]}
    f = tmp_path / "g.yaml"
    f.write_text(yaml.safe_dump(spec))
    g = evaluate_gates({"a": {"v": 0.0}, "b": {"v": 0.5}, "c": {"v": 1}}, f)
    st = {r["id"]: r["status"] for r in g["results"]}
    assert st == {"H": "PASS", "Q": "FAIL", "D": "PASS", "N": "NOT_MEASURED"}
    assert g["verdict"] == "FAIL" and g["blocking_failures"] == ["Q"]


# --- evidence store (needs the local PostgreSQL container) ----------------------------------------
def test_evidence_store_is_append_only_and_chained():
    psycopg = pytest.importorskip("psycopg")
    from kfevals.evidence import EvidenceConfig, EvidenceStore
    try:
        store = EvidenceStore(EvidenceConfig(dbname="kfevals_evidence_test"))
    except psycopg.OperationalError:
        pytest.skip("local PostgreSQL not running")
    store.append("unit-test", "probe", {"x": 1})
    assert store.verify_chain()["ok"] is True
    probe = store.immutability_probe()
    assert probe["UPDATE"].startswith("refused") and probe["DELETE"].startswith("refused")
