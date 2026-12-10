"""Checkpoints keep real image bytes across a worker restart (KF-V6.2-fixed, plan item A1).

KF-V6.2 stored bytes as plain base64 text and the resume path rebuilt blocks with
model_validate, which turned the text itself into bytes: every resumed picture came
back as its base64 text. V6 and V6-fixed could not write such pictures at all.
"""
import base64
import hashlib
import json
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from pathlib import Path
from unittest.mock import Mock
from uuid import UUID

import pytest

from kbfabric_ingest.ingest.checkpoints import (
    BYTES_TAG,
    CheckpointValueError,
    checkpoint_jsonable,
    read_checkpoint_artifact,
    stable_digest,
    write_checkpoint_artifact,
)
from kbfabric_ingest.ingest.models import BlockCategory, CanonicalBlock, EnrichedBlock
from scripts.run_ingestion_job import JobProgressTracker

# A real PNG header: 0x89 is not valid UTF-8, which is what broke pydantic's JSON mode.
PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x10\xff\xfe\x80\x01"


def _image_block(image: bytes = PNG) -> CanonicalBlock:
    return CanonicalBlock(
        block_id="block-img", source_file="brd.docx", file_type="docx", domain="cards",
        page_number=2, block_index=7, block_type="image", text="process diagram",
        image_bytes=image, metadata={"source": "test"},
    )


def _enriched(block: CanonicalBlock) -> EnrichedBlock:
    return EnrichedBlock(
        block=block, block_category=list(BlockCategory)[0], kg_node_type=None,
        candidate_entities=[], candidate_relationships=[], embedding=[0.1, 0.2],
        pii_spans=[], original_text_redacted="process diagram", masked_text="process diagram",
    )


def test_png_bytes_cannot_be_written_the_old_way():
    """Why the fix exists: pydantic JSON mode refuses bytes that are not UTF-8."""
    with pytest.raises(Exception, match="utf-8"):
        _image_block().model_dump_json()


def test_canonical_and_enriched_blocks_keep_png_bytes(tmp_path):
    canonical = _image_block()
    enriched = _enriched(_image_block())
    artifact = tmp_path / "run-1" / "lane2.pass2.json"

    digest = write_checkpoint_artifact(
        artifact, stage_id="lane2.pass2",
        payload={"block_kind": "enriched", "blocks": [checkpoint_jsonable(enriched)],
                 "canonical": [checkpoint_jsonable(canonical)]},
    )
    stage, payload = read_checkpoint_artifact(artifact, digest)

    assert stage == "lane2.pass2"
    assert EnrichedBlock.model_validate(payload["blocks"][0]).block.image_bytes == PNG
    assert CanonicalBlock.model_validate(payload["canonical"][0]).image_bytes == PNG
    # Stored as a tagged object, never as bare text that a model would misread.
    stored = json.loads(artifact.read_bytes())
    assert stored["schema_version"] == 2
    assert stored["payload"]["canonical"][0]["image_bytes"] == {BYTES_TAG: base64.b64encode(PNG).decode()}


def test_worker_commit_then_restore_keeps_png_bytes(tmp_path):
    """The real worker path: commit_blocks_checkpoint, then restore_latest_blocks_checkpoint."""
    source_manifest = {"inventory_complete": True, "files": [{"name": "brd.docx", "sha256": "abc"}]}
    context = {"customer_id": "customer-1", "domain_id": "cards", "version": 3}
    committed = {}

    repository = Mock()
    repository.get_resume_record.return_value = {
        "source_manifest_json": source_manifest, "run_context_json": context,
    }

    def commit_checkpoint(run_id, stage_id, **kwargs):
        committed.update(stage_id=stage_id, **kwargs)

    repository.commit_checkpoint.side_effect = commit_checkpoint
    repository.get_latest_checkpoint.side_effect = lambda run_id: {
        "stage_id": committed["stage_id"], "artifact_uri": committed["artifact_uri"],
        "artifact_sha256": committed["artifact_sha256"],
        "source_manifest_sha256": committed["source_manifest_sha256"],
        "context_sha256": committed["context_sha256"],
    }
    tracker = JobProgressTracker.__new__(JobProgressTracker)
    tracker.job_id = "job-1"
    tracker.progress_dir = tmp_path / "progress"
    tracker.state = {"run_id": "run-1", "audit_context": {"execution_attempt": 1}}
    tracker._run_repository = repository

    tracker.commit_blocks_checkpoint("lane2.pass2", [_enriched(_image_block())], block_kind="enriched")
    restored = tracker.restore_latest_blocks_checkpoint()

    block = restored["enriched_blocks"][0].block
    assert block.image_bytes == PNG
    assert hashlib.sha256(block.image_bytes).hexdigest() == hashlib.sha256(PNG).hexdigest()


def _write_version1(path: Path, payload: dict) -> str:
    raw = json.dumps({"schema_version": 1, "stage_id": "blocks.prepared", "payload": payload},
                     sort_keys=True, separators=(",", ":")).encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return hashlib.sha256(raw).hexdigest()


def test_version1_file_written_by_v62_gives_back_the_picture(tmp_path):
    """Runs started on KF-V6.2 must still resume with the right image bytes."""
    block = json.loads(_image_block(b"\x00").model_dump_json())
    block["image_bytes"] = base64.b64encode(PNG).decode("ascii")  # exactly what V6.2 wrote
    artifact = tmp_path / "v1.json"
    digest = _write_version1(artifact, {"block_kind": "canonical", "blocks": [block]})

    _, payload = read_checkpoint_artifact(artifact, digest)

    assert CanonicalBlock.model_validate(payload["blocks"][0]).image_bytes == PNG


def test_version1_utf8_text_from_v6_is_left_alone(tmp_path):
    """V6 / V6-fixed stored UTF-8-valid bytes as text; the model turns that text back into bytes."""
    block = json.loads(_image_block(b"\x00\x01image").model_dump_json())
    artifact = tmp_path / "v1-old.json"
    digest = _write_version1(artifact, {"block_kind": "canonical", "blocks": [block]})

    _, payload = read_checkpoint_artifact(artifact, digest)

    assert CanonicalBlock.model_validate(payload["blocks"][0]).image_bytes == b"\x00\x01image"


class _Colour(Enum):
    RED = "red"


def test_common_value_types_are_stored_as_json(tmp_path):
    when = datetime(2026, 12, 10, 9, 30, tzinfo=timezone.utc)
    ident = UUID("12345678-1234-5678-1234-567812345678")
    payload = {
        "when": when, "id": ident, "colour": _Colour.RED, "path": Path("a") / "b.docx",
        "tags": {"b", "a"}, "amount": Decimal("1.50"), _Colour.RED: "enum key",
    }
    artifact = tmp_path / "types.json"

    _, restored = read_checkpoint_artifact(
        artifact, write_checkpoint_artifact(artifact, stage_id="s", payload=payload)
    )

    assert restored == {
        "when": when.isoformat(), "id": str(ident), "colour": "red",
        "path": str(Path("a") / "b.docx"), "tags": ["a", "b"], "amount": "1.50",
        "red": "enum key",
    }


def test_numpy_values_are_stored_as_plain_numbers(tmp_path):
    numpy = pytest.importorskip("numpy")
    payload = {"score": numpy.float32(0.5), "vector": numpy.array([1, 2, 3])}
    artifact = tmp_path / "np.json"

    _, restored = read_checkpoint_artifact(
        artifact, write_checkpoint_artifact(artifact, stage_id="s", payload=payload)
    )

    assert restored == {"score": 0.5, "vector": [1, 2, 3]}


def test_unknown_value_is_refused_with_its_location(tmp_path):
    """V6.2 turned unknown values into strings (default=str); now the write fails loudly."""
    payload = {"blocks": [{"block_id": "b-1", "extra": object()}]}

    with pytest.raises(CheckpointValueError, match=r"payload\.blocks\[0\]\.extra"):
        write_checkpoint_artifact(tmp_path / "bad.json", stage_id="lane2.pass2", payload=payload)
    assert not (tmp_path / "bad.json").exists()


def test_same_payload_gives_same_digest(tmp_path):
    payload = {"block_kind": "canonical", "blocks": [checkpoint_jsonable(_image_block())]}

    first = write_checkpoint_artifact(tmp_path / "a.json", stage_id="s", payload=payload)
    second = write_checkpoint_artifact(tmp_path / "b.json", stage_id="s", payload=payload)

    assert first == second


def test_checkpoint_jsonable_is_idempotent():
    once = checkpoint_jsonable(_enriched(_image_block()))

    assert checkpoint_jsonable(once) == once


def test_stable_digest_is_unchanged_for_existing_records():
    """Run records store these digests; the encoding must not change."""
    manifest = {"inventory_complete": True, "files": [{"name": "spec.pdf", "sha256": "abc"}]}

    assert stable_digest(manifest) == hashlib.sha256(
        json.dumps(manifest, sort_keys=True, separators=(",", ":"), default=str).encode()
    ).hexdigest()
