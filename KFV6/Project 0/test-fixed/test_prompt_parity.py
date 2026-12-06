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
    # Fixed (#9): ie_vision intentionally gains the spine_node instruction (the
    # bundle's vision prompt had no way to anchor images). Everything else must
    # still match the bundle contract word for word.
    vision_addition = (
        "- spine_node: the exact SubFunction (or Function) name from the CAPABILITY CONTEXT in the user\n"
        "  message that the image is about, or \"\" when none clearly fits (a wrong anchor is worse than none;\n"
        "  never invent or rename a spine name; do not emit ANCHORED_TO)\n"
    )
    for key, text in bundle_prompts.items():
        ours = kf_prompts[key]
        if key == "ie_vision":
            assert vision_addition in ours
            ours = ours.replace(vision_addition, "", 1)
        assert text.strip() == ours.strip(), f"SYSTEM_PROMPTS[{key}] diverged"
