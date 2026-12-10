"""KF-V6 production tree must not keep draft/backup/evidence noise from the bundle."""
from __future__ import annotations

import re
from pathlib import Path

import yaml

FORBIDDEN_PATH_GLOBS = (
    "**/*.v5.bak",
    "**/docs/v6_evidence/**",
    "**/RESEED_V6.md",
    "**/SIM_REPORT_V6.md",
    "**/POLICY_V6_NOTES.md",
    "**/KEY_RENAME_NOTES.md",
)

FORBIDDEN_SNIPPETS = (
    "DRAFT: not wired",
    "Pulse loader was never supplied",
    "PROPOSED model.yaml for policy v6",
    "baseline_frozen",
    "haiku agents",
    "6.0.0-draft",
    "or \"domain_root\"",
    "or 'domain_root'",
    "SINGLE SOURCE OF TRUTH",
)


def test_no_forbidden_artifacts(kf_root: Path):
    offenders = []
    for pattern in FORBIDDEN_PATH_GLOBS:
        offenders.extend(str(p.relative_to(kf_root)) for p in kf_root.glob(pattern))
    assert offenders == [], f"production artifacts must be removed: {offenders}"


def test_ontology_version_not_draft(kf_root: Path):
    doc = yaml.safe_load(
        (kf_root / "config/industries/banking/ontology.yaml").read_text(encoding="utf-8")
    )
    assert doc["version"] == "6.0.0"


def test_model_header_is_production_clean(kf_root: Path):
    head = (
        kf_root / "config/canonical/model.yaml"
    ).read_text(encoding="utf-8").splitlines()[:5]
    joined = "\n".join(head)
    assert "PROPOSED" not in joined
    assert "baseline_frozen" not in joined


def test_context_hook_has_no_draft_wording(kf_root: Path):
    src = (
        kf_root / "kbfabric_ingest/ingest/v6_context/ontology_context_hook.py"
    ).read_text(encoding="utf-8")
    assert "DRAFT" not in src
    assert "Pulse loader" not in src
    assert "if __name__" not in src


def test_no_forbidden_snippets_in_runtime_surfaces(kf_root: Path):
    roots = [
        kf_root / "kbfabric_ingest" / "ingest",
        kf_root / "kbfabric_ingest" / "llm",
        kf_root / "kbfabric_ingest" / "reports",
        kf_root / "kbfabric_ingest" / "retrieval",
        kf_root / "kbfabric_ingest" / "_common",
        kf_root / "config" / "canonical",
        kf_root / "config" / "industries" / "banking",
        kf_root / "config" / "enterprise_banking_ontology.yaml",
    ]
    hits = []
    files: list[Path] = []
    for root in roots:
        if root.is_file():
            files.append(root)
        elif root.is_dir():
            files.extend(p for p in root.rglob("*") if p.is_file())
    for path in files:
        if path.suffix not in {".py", ".yaml", ".yml", ".md"}:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for snippet in FORBIDDEN_SNIPPETS:
            if snippet in text:
                hits.append(f"{path.relative_to(kf_root)} :: {snippet}")
    assert hits == [], "forbidden draft wording remains:\n" + "\n".join(hits)


def test_ie_client_spine_default_is_empty(kf_root: Path):
    src = (kf_root / "kbfabric_ingest/ingest/ie_client.py").read_text(encoding="utf-8")
    assert re.search(r'spine_node:\s*str\s*=\s*""', src)
    assert "domain_root" not in src
