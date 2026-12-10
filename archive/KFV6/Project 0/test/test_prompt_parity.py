"""SYSTEM_PROMPTS in KF-V6 must match the bundle prompts_v6 contract body."""
from __future__ import annotations


def test_system_prompts_equal_bundle(bundle_root):
    import importlib.util
    import sys
    from pathlib import Path

    # Load bundle prompts_v6.py SYSTEM_PROMPTS without package imports.
    bundle_path = bundle_root / "1_replace_pulse_files" / "prompts_v6.py"
    ns: dict = {"Dict": dict, "Any": object}
    exec(bundle_path.read_text(encoding="utf-8"), ns)
    bundle_prompts = ns["SYSTEM_PROMPTS"]

    from kbfabric_ingest.llm.prompts import SYSTEM_PROMPTS as kf_prompts

    assert set(bundle_prompts) == set(kf_prompts)
    for key, text in bundle_prompts.items():
        assert text.strip() == kf_prompts[key].strip(), f"SYSTEM_PROMPTS[{key}] diverged"
