"""Ray worker path mapping for KF-V6 jobs hosted beside the v1 pipeline.

The production layout is reproduced under tmp_path:
    <tmp>/app/kbfabric-ingest                         (v1 root, RAY_WORKER_DIR)
    <tmp>/app/KF-V6/ingestion/KFabric-Ingestion-V6    (v2 root, BASE_DIR)
"""

import os
from pathlib import Path

import pytest

from kbfabric_ingest.scheduler.worker_paths import (
    WorkerPathError,
    is_hosted_beside_v1,
    resolve_worker_root,
    to_worker_path,
    validate_worker_input_dir,
    validate_worker_root,
)

JOB_DIR = "job_ingest-consumer_retail-20261027-061639-4df1"


@pytest.fixture
def layout(tmp_path, monkeypatch):
    v1_root = tmp_path / "app" / "kbfabric-ingest"
    v2_root = tmp_path / "app" / "KF-V2" / "ingestion" / "KFabric-Ingestion-V6"
    upload_dir = v2_root / "uploads" / "temp" / JOB_DIR
    upload_dir.mkdir(parents=True)
    (upload_dir / "policy.pdf").write_bytes(b"%PDF-1.4")
    (v1_root / "uploads" / "temp").mkdir(parents=True)
    monkeypatch.delenv("V3_RAY_WORKER_DIR", raising=False)
    monkeypatch.setenv("RAY_WORKER_DIR", str(v1_root))
    return v1_root, v2_root, upload_dir


def test_module_alias_identifies_hosted_copy():
    assert is_hosted_beside_v1("kbfabric_ingest_v3.scheduler.api") is True
    assert is_hosted_beside_v1("kbfabric_ingest.scheduler.api") is False


def test_v2_upload_maps_to_v2_worker_path_and_is_readable(layout, monkeypatch):
    _v1_root, v2_root, upload_dir = layout
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v2_root))

    root = resolve_worker_root(v2_root, str(v2_root), hosted=True)
    validate_worker_root(v2_root, root, hosted=True)
    worker_path = to_worker_path(upload_dir, v2_root, root)

    assert worker_path == f"{v2_root}/uploads/temp/{JOB_DIR}"
    assert validate_worker_input_dir(upload_dir, worker_path, root, client_supplied=False) is True
    assert (Path(worker_path) / "policy.pdf").is_file()


def test_production_misconfiguration_is_rejected_before_submission(layout, monkeypatch):
    """V3_RAY_WORKER_DIR pointing at the v1 root reproduced the FileNotFoundError."""
    v1_root, v2_root, upload_dir = layout
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v1_root))

    root = resolve_worker_root(v2_root, str(v2_root), hosted=True)
    worker_path = to_worker_path(upload_dir, v2_root, root)
    assert worker_path == f"{v1_root}/uploads/temp/{JOB_DIR}"

    with pytest.raises(WorkerPathError, match="is not the KF-V6 project root") as root_error:
        validate_worker_root(v2_root, root, hosted=True)
    assert root_error.value.client_error is False
    with pytest.raises(WorkerPathError, match="does not resolve to"):
        validate_worker_input_dir(upload_dir, worker_path, root, client_supplied=False)


def test_hosted_copy_never_falls_back_to_v1_worker_dir(layout):
    v1_root, v2_root, _upload_dir = layout
    assert resolve_worker_root(v2_root, str(v2_root), hosted=True) == str(v2_root)
    assert resolve_worker_root(v2_root, str(v2_root), hosted=True) != str(v1_root)


def test_explicit_v2_worker_dir_is_used_without_fallback(layout, monkeypatch):
    _v1_root, v2_root, _upload_dir = layout
    monkeypatch.setenv("V3_RAY_WORKER_DIR", "/mnt/ray/kf-v2")
    assert resolve_worker_root(v2_root, "/data/kbfabric", hosted=True) == "/mnt/ray/kf-v2"
    assert resolve_worker_root(v2_root, "/data/kbfabric", hosted=False) == "/mnt/ray/kf-v2"


def test_standalone_resolution_is_unchanged(layout, monkeypatch):
    v1_root, v2_root, _upload_dir = layout
    assert resolve_worker_root(v2_root, "/data/kbfabric", hosted=False) == str(v1_root)
    monkeypatch.delenv("RAY_WORKER_DIR")
    assert resolve_worker_root(v2_root, "/data/kbfabric", hosted=False) == "/data/kbfabric"
    validate_worker_root(v2_root, str(v1_root), hosted=False)


def test_missing_directory_input_is_a_client_error(layout, monkeypatch):
    _v1_root, v2_root, _upload_dir = layout
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v2_root))
    missing = v2_root / "drop_zone" / "does_not_exist"
    worker_path = to_worker_path(missing, v2_root, str(v2_root))

    with pytest.raises(WorkerPathError, match="Input directory not found") as error:
        validate_worker_input_dir(missing, worker_path, str(v2_root), client_supplied=True)
    assert error.value.client_error is True
    assert str(missing) in str(error.value)


def test_missing_upload_directory_is_a_server_error(layout):
    _v1_root, v2_root, upload_dir = layout
    gone = upload_dir.parent / "job_never_saved"
    with pytest.raises(WorkerPathError) as error:
        validate_worker_input_dir(gone, to_worker_path(gone, v2_root, str(v2_root)), str(v2_root),
                                  client_supplied=False)
    assert error.value.client_error is False


def test_separate_worker_filesystem_maps_paths_without_local_check(layout):
    """The worker mounts the KF-V6 tree at a path this process does not have."""
    _v1_root, v2_root, upload_dir = layout
    worker_root = "/ray-volume/kf-v2"
    worker_path = to_worker_path(upload_dir, v2_root, worker_root)

    assert worker_path == f"/ray-volume/kf-v2/uploads/temp/{JOB_DIR}"
    validate_worker_root(v2_root, worker_root, hosted=True)
    assert validate_worker_input_dir(upload_dir, worker_path, worker_root, client_supplied=False) is False


def test_shared_volume_alias_of_v2_root_is_accepted(layout, tmp_path):
    """A second mount point (symlink here) of the same KF-V6 tree is valid."""
    _v1_root, v2_root, upload_dir = layout
    alias = tmp_path / "mnt" / "kf-v2"
    alias.parent.mkdir()
    try:
        os.symlink(v2_root, alias, target_is_directory=True)
    except (OSError, NotImplementedError):
        pytest.skip("symlinks are not available on this host")

    validate_worker_root(v2_root, str(alias), hosted=True)
    worker_path = to_worker_path(upload_dir, v2_root, str(alias))
    assert worker_path == f"{alias}/uploads/temp/{JOB_DIR}"
    assert validate_worker_input_dir(upload_dir, worker_path, str(alias), client_supplied=False) is True


def test_absolute_input_outside_project_root_is_passed_through(layout, tmp_path):
    _v1_root, v2_root, _upload_dir = layout
    external = tmp_path / "shared" / "drop"
    external.mkdir(parents=True)
    worker_path = to_worker_path(external, v2_root, str(v2_root))
    assert worker_path == str(external)
    assert validate_worker_input_dir(external, worker_path, str(v2_root), client_supplied=True) is True


def test_recorded_v1_worker_path_is_remapped_for_resume(layout, monkeypatch):
    """Resume maps the manifest's API-side input_dir again instead of replaying the stored path."""
    v1_root, v2_root, upload_dir = layout
    manifest = {
        "kind": "upload", "input_dir": str(upload_dir),
        "worker_input_dir": f"{v1_root}/uploads/temp/{JOB_DIR}",
    }
    monkeypatch.setenv("V3_RAY_WORKER_DIR", str(v2_root))
    root = resolve_worker_root(v2_root, str(v2_root), hosted=True)
    remapped = to_worker_path(Path(manifest["input_dir"]), v2_root, root)

    assert remapped != manifest["worker_input_dir"]
    assert remapped == f"{v2_root}/uploads/temp/{JOB_DIR}"
    assert validate_worker_input_dir(Path(manifest["input_dir"]), remapped, root, client_supplied=False)
