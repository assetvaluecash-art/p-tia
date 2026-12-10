"""Prove every ingestion_bundle artifact is installed in KF-V6."""
from __future__ import annotations

import hashlib
from pathlib import Path

import pytest
import yaml

# Bundle source -> KF destination (must exist; content rules vary).
INSTALL_MAP = {
    "1_replace_pulse_files/ontology_v6_proposed.yaml": "config/industries/banking/ontology.yaml",
    "1_replace_pulse_files/extraction_policy_v6.yaml": "config/industries/banking/extraction_policy.yaml",
    "1_replace_pulse_files/model_v6_proposed.yaml": "config/canonical/model.yaml",
    "2_spine_preload/spine_preload.tsv": "config/industries/banking/spine_v6/spine_preload.tsv",
    "2_spine_preload/spine_v5_productlines.jsonl": "config/industries/banking/spine_v6/spine_v5_productlines.jsonl",
    "2_spine_preload/spine_v5_functions.jsonl": "config/industries/banking/spine_v6/spine_v5_functions.jsonl",
    "2_spine_preload/spine_v5_subfunctions.jsonl": "config/industries/banking/spine_v6/spine_v5_subfunctions.jsonl",
    "3_context_hook/capability_context_v6.jsonl": "kbfabric_ingest/ingest/v6_context/capability_context_v6.jsonl",
    "3_context_hook/ontology_context_hook.py": "kbfabric_ingest/ingest/v6_context/ontology_context_hook.py",
    "4_post_step/derive_anchored_to.py": "kbfabric_ingest/ingest/v6_anchoring.py",
}

# Byte-identical installs (path-edited derive helper is intentionally different).
# KF-V6-fixed: the banking extraction policy differs from the bundle only in the
# ANCHORED_TO description (two-level anchoring); see test_policy_matches_bundle_except_anchor_rule.
BYTE_IDENTICAL = {
    "2_spine_preload/spine_preload.tsv",
    "2_spine_preload/spine_v5_productlines.jsonl",
    "2_spine_preload/spine_v5_functions.jsonl",
    "2_spine_preload/spine_v5_subfunctions.jsonl",
    "3_context_hook/capability_context_v6.jsonl",
}


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


@pytest.mark.parametrize("bundle_rel,kf_rel", sorted(INSTALL_MAP.items()))
def test_bundle_destination_exists(bundle_root, kf_root, bundle_rel, kf_rel):
    src = bundle_root / bundle_rel
    dst = kf_root / kf_rel
    assert src.is_file(), f"bundle missing {bundle_rel}"
    assert dst.is_file(), f"KF-V6 missing install of {bundle_rel} at {kf_rel}"


@pytest.mark.parametrize("bundle_rel", sorted(BYTE_IDENTICAL))
def test_byte_identical_installs(bundle_root, kf_root, bundle_rel):
    src = bundle_root / bundle_rel
    dst = kf_root / INSTALL_MAP[bundle_rel]
    assert _sha(src) == _sha(dst), f"{bundle_rel} diverged from KF install"


def test_ontology_spine_counts_match_bundle(bundle_root, kf_root):
    src = yaml.safe_load(
        (bundle_root / "1_replace_pulse_files/ontology_v6_proposed.yaml").read_text(
            encoding="utf-8"
        )
    )
    dst = yaml.safe_load(
        (kf_root / "config/industries/banking/ontology.yaml").read_text(encoding="utf-8")
    )

    def counts(doc):
        n_pl = n_fn = n_sf = 0
        for domain in doc.get("domains") or []:
            for pl in domain.get("spine") or []:
                n_pl += 1
                for fn in pl.get("functions") or []:
                    n_fn += 1
                    n_sf += len(fn.get("subfunctions") or [])
        return n_pl, n_fn, n_sf

    assert counts(dst) == counts(src) == (26, 108, 1031)
    # Production KF stamps a release version; bundle source may still say draft.
    assert dst["version"] == "6.0.0"
    assert src["domains"] == dst["domains"]


def test_model_has_anchored_to_and_matches_bundle_triples(bundle_root, kf_root):
    src = yaml.safe_load(
        (bundle_root / "1_replace_pulse_files/model_v6_proposed.yaml").read_text(
            encoding="utf-8"
        )
    )
    dst = yaml.safe_load(
        (kf_root / "config/canonical/model.yaml").read_text(encoding="utf-8")
    )
    src_rels = {r["name"]: r for r in src["relationship_types"]}
    dst_rels = {r["name"]: r for r in dst["relationship_types"]}
    assert set(src_rels) == set(dst_rels)
    assert "ANCHORED_TO" in dst_rels
    # KF-V6-fixed: two-level anchoring keeps every bundle triple (-> SubFunction)
    # and adds the same seven types -> Function.
    src_triples = src_rels["ANCHORED_TO"]["allowed_triples"]
    dst_triples = dst_rels["ANCHORED_TO"]["allowed_triples"]
    assert all(t in dst_triples for t in src_triples)
    added = [t for t in dst_triples if t not in src_triples]
    assert sorted(t["from"] for t in added) == sorted(t["from"] for t in src_triples)
    assert {t["to"] for t in added} == {"Function"}


def test_policy_matches_bundle_except_anchor_rule(bundle_root, kf_root):
    src = yaml.safe_load(
        (bundle_root / "1_replace_pulse_files/extraction_policy_v6.yaml").read_text(encoding="utf-8")
    )
    dst = yaml.safe_load(
        (kf_root / "config/industries/banking/extraction_policy.yaml").read_text(encoding="utf-8")
    )
    anchor = next(r for r in dst["relationship_types"] if r["name"] == "ANCHORED_TO")
    assert "or to Function when no SubFunction fits" in anchor["description"]

    def without_anchor_description(policy):
        for rel in policy.get("relationship_types", []):
            if rel.get("name") == "ANCHORED_TO":
                rel["description"] = "<two-level anchoring wording>"
        return policy
    assert without_anchor_description(src) == without_anchor_description(dst)


def test_prompts_system_keys_include_bundle_contract(bundle_root, kf_root):
    bundle_prompts = (
        bundle_root / "1_replace_pulse_files/prompts_v6.py"
    ).read_text(encoding="utf-8")
    kf_prompts = (kf_root / "kbfabric_ingest/llm/prompts.py").read_text(encoding="utf-8")
    for key in ("ie_text", "ie_vision"):
        assert f"'{key}'" in bundle_prompts or f'"{key}"' in bundle_prompts
        assert f"'{key}'" in kf_prompts or f'"{key}"' in kf_prompts
    for marker in ("ANCHORED_TO", "Q2", "0.95", "spine_node"):
        assert marker in kf_prompts


def test_derive_helper_api_and_tsv_path(kf_root):
    from kbfabric_ingest.ingest import v6_anchoring as va

    assert callable(va.derive)
    assert va._TSV.is_file()
    assert "spine_v6/spine_preload.tsv" in str(va._TSV).replace("\\", "/")
    assert sum(len(s) for s in va._SF.values()) == 1031


def test_context_hook_package_present(kf_root):
    assert (kf_root / "kbfabric_ingest/ingest/v6_context/__init__.py").is_file()
    from kbfabric_ingest.ingest.v6_context.ontology_context_hook import (
        build_ontology_context,
    )

    text, top = build_ontology_context(
        "Corporate Accounts and Cash Management",
        "payment screening outbound transfer limits",
        top_k=3,
        provenance=True,
    )
    assert "PRODUCT LINE:" in text
    assert isinstance(top, list) and len(top) <= 3
