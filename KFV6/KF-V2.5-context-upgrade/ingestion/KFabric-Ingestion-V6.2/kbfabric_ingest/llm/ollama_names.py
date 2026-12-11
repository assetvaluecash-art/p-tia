"""Ollama model names as Ollama itself reads them (KF-V6.2-fixed, plan A3).

Ollama treats a name without a tag as ``:latest`` (``llama3.1`` is ``llama3.1:latest``), and ``/api/tags`` lists
models with their tag. Comparing raw text therefore refuses names Ollama would serve; compare normalised names.
"""
from __future__ import annotations


def normalise_ollama_model_name(name: str) -> str:
    """No tag means ``:latest``. The tag is after the last ``:`` of the last path part, so a registry port
    (``registry:5000/llama3``) is not mistaken for a tag."""
    name = (name or "").strip()
    if not name:
        return ""
    return name if ":" in name.rsplit("/", 1)[-1] else f"{name}:latest"


def ollama_tag_names(tags_payload: dict) -> set[str]:
    """Normalised model names listed by ``/api/tags`` (both ``name`` and ``model`` fields)."""
    names: set[str] = set()
    for item in (tags_payload or {}).get("models") or []:
        for key in ("name", "model"):
            value = normalise_ollama_model_name(str(item.get(key) or ""))
            if value:
                names.add(value)
    return names
