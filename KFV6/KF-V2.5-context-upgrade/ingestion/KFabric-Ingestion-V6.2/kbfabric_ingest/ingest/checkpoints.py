"""Durable, integrity-checked JSON checkpoints for resumable ingestion stages.

Artifact format, schema_version 2 (KF-V6.2-fixed):

* bytes are stored as ``{"$bytes_b64": "<base64>"}`` and ``read_checkpoint_artifact()``
  gives them back as bytes, so a resumed run gets the original image bytes;
* a value that has no JSON form is refused when writing (``CheckpointValueError``)
  instead of being turned into a string that comes back as a different type.

Version 1 artifacts are still read. KF-V6.2 wrote image bytes into them as plain
base64 text; those are decoded when read. V6 and V6-fixed could not write image
bytes that were not valid UTF-8 (the write crashed), so their version 1 files hold
UTF-8 text, which is left as it is and turned back into bytes by the model.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import os
from datetime import date, datetime, time
from decimal import Decimal
from enum import Enum
from pathlib import Path, PurePath
from typing import Any
from uuid import UUID

SCHEMA_VERSION = 2
READABLE_SCHEMA_VERSIONS = (1, 2)
BYTES_TAG = "$bytes_b64"
_JSON_SCALARS = (str, int, float, bool, type(None))


class CheckpointValueError(TypeError):
    """A checkpoint payload holds a value that has no JSON form."""


def _jsonable_key(key: Any) -> Any:
    if isinstance(key, Enum):
        key = key.value
    if isinstance(key, (UUID, PurePath, Decimal)):
        return str(key)
    return key


def checkpoint_jsonable(value: Any) -> Any:
    """Turn models, bytes and common scalar types into JSON-safe structures.

    Bytes become ``{"$bytes_b64": ...}``: pydantic's JSON mode cannot write PNG or
    EMF bytes, which are not valid UTF-8. Applying it twice changes nothing.
    """
    if hasattr(value, "model_dump"):
        return checkpoint_jsonable(value.model_dump())
    if isinstance(value, dict):
        return {_jsonable_key(key): checkpoint_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [checkpoint_jsonable(item) for item in value]
    if isinstance(value, (set, frozenset)):
        items = [checkpoint_jsonable(item) for item in value]
        return sorted(items, key=lambda item: json.dumps(item, sort_keys=True, default=str))
    if isinstance(value, (bytes, bytearray, memoryview)):
        return {BYTES_TAG: base64.b64encode(bytes(value)).decode("ascii")}
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, Enum):
        return checkpoint_jsonable(value.value)
    if isinstance(value, (UUID, PurePath, Decimal)):
        return str(value)
    if type(value).__module__ == "numpy" and hasattr(value, "tolist"):
        return checkpoint_jsonable(value.tolist())
    return value


def checkpoint_restore(value: Any) -> Any:
    """Undo ``checkpoint_jsonable`` for bytes: ``{"$bytes_b64": ...}`` becomes bytes again."""
    if isinstance(value, dict):
        if len(value) == 1 and isinstance(value.get(BYTES_TAG), str):
            return base64.b64decode(value[BYTES_TAG], validate=True)
        return {key: checkpoint_restore(item) for key, item in value.items()}
    if isinstance(value, list):
        return [checkpoint_restore(item) for item in value]
    return value


def _decode_version1_bytes(text: str) -> bytes | str:
    try:
        return base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError):
        return text


def _restore_version1_image_bytes(value: Any) -> Any:
    """Version 1 files written by KF-V6.2 hold ``image_bytes`` as untagged base64 text."""
    if isinstance(value, dict):
        return {
            key: (
                _decode_version1_bytes(item)
                if key == "image_bytes" and isinstance(item, str)
                else _restore_version1_image_bytes(item)
            )
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [_restore_version1_image_bytes(item) for item in value]
    return value


def _first_unsupported(value: Any, where: str) -> tuple[str, str] | None:
    """Location and type of the first value that json cannot write."""
    if isinstance(value, dict):
        for key, item in value.items():
            if not isinstance(key, _JSON_SCALARS):
                return f"{where} (key {key!r})", f"{type(key).__module__}.{type(key).__qualname__}"
            found = _first_unsupported(item, f"{where}.{key}")
            if found:
                return found
        return None
    if isinstance(value, list):
        for index, item in enumerate(value):
            found = _first_unsupported(item, f"{where}[{index}]")
            if found:
                return found
        return None
    if isinstance(value, _JSON_SCALARS):
        return None
    return where, f"{type(value).__module__}.{type(value).__qualname__}"


def _refuse(value: Any) -> Any:
    raise CheckpointValueError(
        f"no JSON form for {type(value).__module__}.{type(value).__qualname__}"
    )


def stable_digest(value: Any) -> str:
    # Unchanged on purpose: run records store these digests, so a different
    # encoding would make every existing checkpoint look stale.
    payload = json.dumps(value, sort_keys=True, separators=(",", ":"), default=str).encode()
    return hashlib.sha256(payload).hexdigest()


def write_checkpoint_artifact(path: Path, *, stage_id: str, payload: dict[str, Any]) -> str:
    """Atomically write a JSON stage artifact and return its SHA-256 digest."""
    path.parent.mkdir(parents=True, exist_ok=True)
    body = {
        "schema_version": SCHEMA_VERSION,
        "stage_id": stage_id,
        "payload": checkpoint_jsonable(payload),
    }
    try:
        raw = json.dumps(body, sort_keys=True, separators=(",", ":"), default=_refuse).encode()
    except TypeError as exc:
        found = _first_unsupported(body["payload"], "payload")
        where = f" at {found[0]} ({found[1]})" if found else ""
        raise CheckpointValueError(
            f"checkpoint for stage {stage_id!r} cannot store a value{where}: {exc}"
        ) from None
    digest = hashlib.sha256(raw).hexdigest()
    temporary = path.with_suffix(path.suffix + ".tmp")
    with temporary.open("wb") as handle:
        handle.write(raw)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, path)
    return digest


def read_checkpoint_artifact(path: Path, expected_sha256: str) -> tuple[str, dict[str, Any]]:
    """Read and verify an artifact; bytes come back as bytes."""
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected_sha256:
        raise ValueError("Checkpoint artifact integrity check failed")
    envelope = json.loads(raw)
    version = envelope.get("schema_version")
    if version not in READABLE_SCHEMA_VERSIONS or not isinstance(envelope.get("payload"), dict):
        raise ValueError("Unsupported or malformed checkpoint artifact")
    payload = envelope["payload"]
    if version == 1:
        payload = _restore_version1_image_bytes(payload)
    else:
        payload = checkpoint_restore(payload)
    return str(envelope["stage_id"]), payload
