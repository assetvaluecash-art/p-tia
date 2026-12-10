"""Inputs and settings for a Ray worker on another machine (KF-V6.2-fixed, plan items A4 and A5).

KF-V6.2 copied a client-named folder onto the same path on the Ray machine, deleting
same-named subfolders there, in one upload that Ray refuses above 100 MiB; it used the raw
request path; it never checked the copy; workers on a remote machine looked for a
worker.env that nothing provided; and a worker on the same machine no longer received the
API's settings-file choice.

The copy scripts run for real here: LocalRay executes each submitted entrypoint in a
subprocess, in the staged working directory, the way a Ray worker would.
"""
import io
import shlex
import subprocess
import sys
from pathlib import Path
from unittest.mock import Mock

import pytest

pytest.importorskip("ray")
pytest.importorskip("fastapi")

from fastapi import HTTPException, UploadFile  # noqa: E402

from kbfabric_ingest.ingest.source_manifest import file_sha256, verify_inputs  # noqa: E402
from kbfabric_ingest.scheduler import api, worker_mirror  # noqa: E402
from kbfabric_ingest.scheduler.worker_mirror import (  # noqa: E402
    MIB,
    InputFile,
    MirrorError,
    check_shared_root,
    ensure_root_id,
    mirror_inputs,
    plan_batches,
)
from kbfabric_ingest.security.auth import AuthenticatedActor  # noqa: E402

ACTOR = AuthenticatedActor("operator-1", "kong_jwt")


class LocalRay:
    """Stands in for the Ray job client: runs each entrypoint locally, like a worker would."""

    def __init__(self):
        self.jobs: dict[str, tuple[str, str]] = {}
        self.submissions: list[tuple[str, dict | None]] = []

    def submit_job(self, entrypoint, submission_id, runtime_env=None):
        args = shlex.split(entrypoint)
        args[0] = sys.executable
        cwd = (runtime_env or {}).get("working_dir")
        proc = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
        status = "SUCCEEDED" if proc.returncode == 0 else "FAILED"
        self.jobs[submission_id] = (status, proc.stdout + proc.stderr)
        self.submissions.append((submission_id, runtime_env))
        return submission_id

    def get_job_status(self, submission_id):
        return self.jobs[submission_id][0]

    def get_job_logs(self, submission_id):
        return self.jobs[submission_id][1]


def _make_inputs(root: Path) -> Path:
    source = root / "api" / "drop_zone" / "batch1"
    (source / "cards").mkdir(parents=True)
    (source / "cards" / "brd.docx").write_bytes(b"docx-bytes")
    (source / "policy.pdf").write_bytes(b"%PDF-1.4 policy")
    return source


# --- the copy itself -----------------------------------------------------------------


def test_copy_goes_into_a_new_per_job_folder_and_keeps_the_layout(tmp_path):
    source = _make_inputs(tmp_path)
    target = tmp_path / "worker" / "uploads" / "mirror_job-1"
    ray = LocalRay()

    copied = mirror_inputs(ray, source, str(target), label="job-1", sleep=lambda _s: None)

    assert copied == 2
    assert (target / "cards" / "brd.docx").read_bytes() == b"docx-bytes"
    assert (target / "policy.pdf").read_bytes() == b"%PDF-1.4 policy"
    # The staging folder was renamed into place; nothing is left beside the target.
    assert sorted(p.name for p in target.parent.iterdir()) == ["mirror_job-1"]


def test_large_inputs_are_sent_in_several_uploads(tmp_path):
    source = tmp_path / "in"
    source.mkdir()
    for n in range(5):
        (source / f"f{n}.pdf").write_bytes(bytes(4000))
    target = tmp_path / "worker" / "uploads" / "mirror_job-2"
    ray = LocalRay()

    mirror_inputs(ray, source, str(target), label="job-2", batch_bytes=9000, sleep=lambda _s: None)

    uploads = [env for _sid, env in ray.submissions if env and env.get("working_dir")]
    assert len(uploads) == 3  # 2 + 2 + 1 files of 4000 bytes under a 9000-byte batch
    assert sorted(p.name for p in target.iterdir()) == [f"f{n}.pdf" for n in range(5)]


def test_existing_files_on_the_worker_are_never_overwritten_or_deleted(tmp_path):
    source = _make_inputs(tmp_path)
    target = tmp_path / "worker" / "uploads" / "mirror_job-3"
    (target / "cards").mkdir(parents=True)
    (target / "cards" / "keep.txt").write_text("already here", encoding="utf-8")

    with pytest.raises(MirrorError, match="refusing to overwrite") as excinfo:
        mirror_inputs(LocalRay(), source, str(target), label="job-3", sleep=lambda _s: None)

    assert excinfo.value.status_code == 503
    assert (target / "cards" / "keep.txt").read_text(encoding="utf-8") == "already here"
    assert not (target / "policy.pdf").exists()


def test_missing_worker_settings_file_fails_the_copy(tmp_path):
    source = _make_inputs(tmp_path)
    target = tmp_path / "worker" / "uploads" / "mirror_job-4"
    settings = tmp_path / "worker" / "worker.env"

    with pytest.raises(MirrorError, match="worker settings file missing"):
        mirror_inputs(LocalRay(), source, str(target), label="job-4",
                      required_file=str(settings), sleep=lambda _s: None)

    settings.parent.mkdir(parents=True, exist_ok=True)
    settings.write_text("NEO4J_URI=bolt://x\n", encoding="utf-8")
    assert mirror_inputs(LocalRay(), source, str(target), label="job-4",
                         required_file=str(settings), sleep=lambda _s: None) == 2


def test_empty_input_folder_is_a_client_error(tmp_path):
    (tmp_path / "empty").mkdir()
    with pytest.raises(MirrorError) as excinfo:
        mirror_inputs(LocalRay(), tmp_path / "empty", str(tmp_path / "t"), label="j", sleep=lambda _s: None)
    assert excinfo.value.status_code == 400


def test_batches_respect_rays_upload_limit():
    def item(name, mib):
        return InputFile(Path(name), name, int(mib * MIB))

    batches = plan_batches([item("a", 40), item("b", 40), item("c", 40), item("big", 95)])
    assert [[f.relative for f in batch] for batch in batches] == [["a", "b"], ["c"], ["big"]]

    with pytest.raises(MirrorError) as too_big:
        plan_batches([item("huge", 120)])
    assert too_big.value.status_code == 413

    with pytest.raises(MirrorError) as too_much:
        plan_batches([item(f"f{n}", 80) for n in range(30)])
    assert too_much.value.status_code == 413 and "shared" in str(too_much.value)


def test_symbolic_links_are_not_followed(tmp_path):
    source = _make_inputs(tmp_path)
    outside = tmp_path / "secret.txt"
    outside.write_text("do not copy", encoding="utf-8")
    try:
        (source / "link.txt").symlink_to(outside)
    except (OSError, NotImplementedError):
        pytest.skip("cannot create symbolic links here")

    files = worker_mirror.list_input_files(source)

    assert "link.txt" not in {f.relative for f in files}


# --- the shared-storage check ----------------------------------------------------------


def test_worker_refuses_a_folder_it_does_not_share(tmp_path):
    api_root, worker_root, other = tmp_path / "api", tmp_path / "worker", tmp_path / "other"
    for root in (api_root, worker_root, other):
        root.mkdir()
    root_id = ensure_root_id(api_root)

    assert root_id and ensure_root_id(api_root) == root_id  # created once
    assert check_shared_root(api_root, root_id) is None
    assert check_shared_root(worker_root, root_id) and "is missing" in check_shared_root(worker_root, root_id)
    (other / ".kf_root_id").write_text("another", encoding="utf-8")
    assert "another id" in check_shared_root(other, root_id)
    assert check_shared_root(worker_root, None) is None  # no expectation, no check


def test_shared_storage_setting(monkeypatch, tmp_path):
    monkeypatch.delenv("KBFABRIC_RAY_SHARED_STORAGE", raising=False)
    assert worker_mirror.uses_shared_storage(str(tmp_path)) is True
    assert worker_mirror.uses_shared_storage(str(tmp_path / "not-here")) is False
    monkeypatch.setenv("KBFABRIC_RAY_SHARED_STORAGE", "false")
    assert worker_mirror.uses_shared_storage(str(tmp_path)) is False
    monkeypatch.setenv("KBFABRIC_RAY_SHARED_STORAGE", "true")
    assert worker_mirror.uses_shared_storage(str(tmp_path / "not-here")) is True
    monkeypatch.setenv("KBFABRIC_RAY_SHARED_STORAGE", "sometimes")
    with pytest.raises(ValueError):
        worker_mirror.uses_shared_storage(str(tmp_path))


# --- the worker compares its files with the submission record --------------------------


def test_worker_input_check_against_the_source_manifest(tmp_path):
    source = _make_inputs(tmp_path)
    manifest = {"inventory_complete": True, "files": [
        {"name": "cards/brd.docx", "size_bytes": 10, "sha256": file_sha256(source / "cards" / "brd.docx")},
        {"name": "policy.pdf", "size_bytes": 15, "sha256": file_sha256(source / "policy.pdf")},
    ]}
    assert verify_inputs(manifest, source) == []

    (source / "policy.pdf").write_bytes(b"%PDF-1.4 POLICY")  # same size, other content
    assert verify_inputs(manifest, source) == ["policy.pdf: content differs from the submitted file"]
    (source / "cards" / "brd.docx").unlink()
    assert "cards/brd.docx: missing" in verify_inputs(manifest, source)
    escape = {"inventory_complete": True, "files": [{"name": "../secret.txt"}]}
    assert verify_inputs(escape, source) == ["../secret.txt: outside the input folder"]
    assert verify_inputs({"inventory_complete": False, "files": []}, source) == []


def test_worker_removes_only_its_own_input_copy(tmp_path):
    from scripts.run_ingestion_job import _remove_input_copy

    persist = tmp_path / "persist"
    copy = persist / "uploads" / "mirror_job-9"
    upload = persist / "uploads" / "temp" / "job_job-9"
    drop = persist / "drop_zone" / "mirror_like"
    for folder in (copy, upload, drop):
        folder.mkdir(parents=True)
        (folder / "a.pdf").write_bytes(b"x")

    for folder in (upload, drop, copy):
        _remove_input_copy(folder, persist)

    assert not copy.exists() and upload.exists() and drop.exists()


def test_worker_input_check_uses_the_run_record(tmp_path):
    from scripts.run_ingestion_job import _input_copy_problems

    source = _make_inputs(tmp_path)
    tracker = Mock()
    tracker.state = {"run_id": "run-1"}
    tracker.job_id = "job-1"
    tracker._repository.return_value.get_resume_record.return_value = {
        "source_manifest_json": {"inventory_complete": True, "files": [{"name": "missing.pdf"}]},
    }

    assert _input_copy_problems(tracker, source) == ["missing.pdf: missing"]
    tracker.state = {}
    assert _input_copy_problems(tracker, source) == []


# --- the API endpoints -------------------------------------------------------------------


def _input_dir_arg(entrypoint: str) -> str:
    parts = shlex.split(entrypoint)
    return parts[parts.index("--input-dir") + 1]


@pytest.fixture
def remote_layout(tmp_path, monkeypatch):
    """API project on this machine; Ray sees the project at /srv/kf, which does not exist here."""
    base = tmp_path / "api" / "KFabric-Ingestion-V6.2"
    (base / "uploads" / "temp").mkdir(parents=True)
    monkeypatch.setattr(api, "BASE_DIR", base)
    monkeypatch.setattr(api, "UPLOADS_DIR", base / "uploads" / "temp")
    monkeypatch.setattr(api, "_HOSTED_BESIDE_V1", True)
    monkeypatch.setenv("V3_RAY_WORKER_DIR", "/srv/kf")
    monkeypatch.delenv("KBFABRIC_INGEST_PERSIST_DIR", raising=False)
    monkeypatch.delenv("KBFABRIC_RAY_SHARED_STORAGE", raising=False)
    monkeypatch.delenv("KBFABRIC_INPUT_ROOTS", raising=False)
    monkeypatch.delenv("KBF_WORKER_ENV_FILE", raising=False)
    return base


@pytest.fixture
def mocks(monkeypatch):
    client = Mock()
    client.list_jobs.return_value = []
    repository = Mock()
    repository.create.return_value = {}
    copies = []

    def fake_mirror(_client, local_dir, worker_dir, *, label, required_file=None, **_kwargs):
        copies.append({"local_dir": Path(local_dir), "worker_dir": worker_dir,
                       "label": label, "required_file": required_file})
        return 1

    async def no_sleep(_seconds):
        return None

    monkeypatch.setattr(api, "_ensure_venv_ray_ready", lambda: None)
    monkeypatch.setattr(api, "_validate_ingestion_selection", lambda *_a: {"customer_ontology_version": 1})
    monkeypatch.setattr(api, "get_app_config", lambda: {
        "scheduler": {"max_concurrent_jobs": 10}, "artifacts": {"mute_ray_deletion": True},
    })
    monkeypatch.setattr(api, "check_domain_lock", lambda *_a: (False, None))
    monkeypatch.setattr(api, "get_stored_fingerprint", lambda: None)
    monkeypatch.setattr(api, "compute_fingerprint", lambda: "fp")
    monkeypatch.setattr(api, "IngestionRunRepository", lambda: repository)
    monkeypatch.setattr(api, "get_job_client", lambda: client)
    monkeypatch.setattr(api, "_get_ray_python_path", lambda _p: "python")
    monkeypatch.setattr(api, "_get_ray_runtime_env", lambda *_a, **_kw: {"env_vars": {}})
    monkeypatch.setattr(api, "record_ray_job_submitted", lambda _d: None)
    monkeypatch.setattr(api.asyncio, "sleep", no_sleep)
    monkeypatch.setattr(api.worker_mirror, "mirror_inputs", fake_mirror)
    return client, repository, copies


def _request(input_dir: str) -> "api.ScheduleJobRequest":
    return api.ScheduleJobRequest(
        customer_id="customer-1", input_dir=input_dir, domain="consumer_retail",
        product_line_id="cards", document_nature="qe_assets",
    )


@pytest.mark.asyncio
async def test_directory_job_on_a_remote_worker_reads_a_per_job_copy(remote_layout, mocks, monkeypatch, tmp_path):
    client, repository, copies = mocks
    drop = remote_layout / "drop_zone" / "batch1"
    drop.mkdir(parents=True)
    (drop / "a.pdf").write_bytes(b"%PDF")
    monkeypatch.chdir(tmp_path)  # a relative path must resolve against the project, not the cwd

    result = await api.schedule_job(_request("drop_zone/batch1"), actor=ACTOR)

    expected = f"/srv/kf/uploads/mirror_{result.job_id}"
    assert _input_dir_arg(client.submit_job.call_args.kwargs["entrypoint"]) == expected
    assert copies == [{"local_dir": drop.resolve(), "worker_dir": expected,
                       "label": result.job_id, "required_file": "/srv/kf/worker.env"}]
    manifest = repository.create.call_args.args[0]["source_manifest"]
    assert manifest["worker_input_dir"] == expected
    assert [f["name"] for f in manifest["files"]] == ["a.pdf"]


@pytest.mark.asyncio
async def test_folders_outside_the_allowed_roots_are_refused(remote_layout, mocks, monkeypatch, tmp_path):
    client, repository, copies = mocks
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    (elsewhere / "a.pdf").write_bytes(b"%PDF")

    for raw in (str(elsewhere), "drop_zone/../../../elsewhere"):
        with pytest.raises(HTTPException) as error:
            await api.schedule_job(_request(raw), actor=ACTOR)
        assert error.value.status_code == 400 and "KBFABRIC_INPUT_ROOTS" in error.value.detail
    repository.create.assert_not_called()
    client.submit_job.assert_not_called()
    assert copies == []

    monkeypatch.setenv("KBFABRIC_INPUT_ROOTS", str(elsewhere))
    await api.schedule_job(_request(str(elsewhere)), actor=ACTOR)
    assert copies and copies[-1]["local_dir"] == elsewhere.resolve()


@pytest.mark.asyncio
async def test_failed_copy_marks_the_run_failed_and_submits_nothing(remote_layout, mocks, monkeypatch):
    client, repository, _copies = mocks
    drop = remote_layout / "drop_zone" / "batch1"
    drop.mkdir(parents=True)
    (drop / "a.pdf").write_bytes(b"%PDF")

    def failing_mirror(*_a, **_kw):
        raise MirrorError("worker settings file missing on the Ray machine: /srv/kf/worker.env")

    monkeypatch.setattr(api.worker_mirror, "mirror_inputs", failing_mirror)

    with pytest.raises(HTTPException) as error:
        await api.schedule_job(_request("drop_zone/batch1"), actor=ACTOR)

    assert error.value.status_code == 503 and "worker.env" in error.value.detail
    status_call = repository.update_status.call_args
    assert status_call.args[1] == "FAILED" and "Input copy" in status_call.kwargs["error_message"]
    client.submit_job.assert_not_called()


@pytest.mark.asyncio
async def test_upload_on_a_remote_worker_copies_the_uploads(remote_layout, mocks):
    client, _repository, copies = mocks

    result = await api.schedule_job_with_files(
        customer_id="customer-1", domain="consumer_retail", product_line_id="cards",
        document_nature="qe_assets", force_rewrite=False, hitl_mode=None,
        project_ids=[], context_tags=[], actor=ACTOR,
        files=[UploadFile(file=io.BytesIO(b"%PDF"), filename="../../evil name.pdf", size=4)],
    )

    job_dir = remote_layout / "uploads" / "temp" / f"job_{result.job_id}"
    expected = f"/srv/kf/uploads/temp/job_{result.job_id}"
    assert _input_dir_arg(client.submit_job.call_args.kwargs["entrypoint"]) == expected
    assert copies[0]["local_dir"] == job_dir and copies[0]["worker_dir"] == expected
    # The client-sent path parts are dropped: the file stays inside this job's folder.
    assert [p.name for p in job_dir.iterdir()] == ["evil_name.pdf"]


@pytest.mark.asyncio
async def test_upload_with_an_unusable_file_name_is_refused(remote_layout, mocks):
    client, repository, _copies = mocks

    with pytest.raises(HTTPException) as error:
        await api.schedule_job_with_files(
            customer_id="customer-1", domain="consumer_retail", product_line_id="cards",
            document_nature="qe_assets", force_rewrite=False, hitl_mode=None,
            project_ids=[], context_tags=[], actor=ACTOR,
            files=[UploadFile(file=io.BytesIO(b"x"), filename="docs/..", size=1)],
        )
    assert error.value.status_code == 400
    repository.create.assert_not_called()
    client.submit_job.assert_not_called()


# --- which settings file the worker loads (A5) ---------------------------------------------


@pytest.fixture
def runtime_env_inputs(monkeypatch):
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel:4317")
    monkeypatch.setenv("OTEL_ENABLED", "false")
    for name in ("KBF_ENV_FILE", "KBF_ENV", "KBF_WORKER_ENV_FILE", "KBFABRIC_RAY_SHARED_STORAGE",
                 "V3_RAY_WORKER_DIR", "RAY_WORKER_DIR", "PII_ALLOW_PATTERN_ONLY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(api, "_HOSTED_BESIDE_V1", False)
    return {
        "weaviate": {"url": "http://weaviate:8080"},
        "neo4j": {"uri": "bolt://neo4j:7687", "password": "pw"},
        "ollama": {"base_url": "http://ollama:11434"},
        "embeddings": {"local_model_path": "/models/arctic"},
    }


def test_same_machine_worker_gets_the_apis_settings_file_and_root_id(runtime_env_inputs, monkeypatch, tmp_path):
    monkeypatch.setenv("KBF_ENV_FILE", "env.test")
    monkeypatch.setenv("PII_ALLOW_PATTERN_ONLY", "false")

    env = api._get_ray_runtime_env(str(tmp_path), runtime_env_inputs)["env_vars"]

    assert env["KBF_ENV_FILE"] == "env.test"
    assert env["PII_ALLOW_PATTERN_ONLY"] == "false"
    assert env["KBFABRIC_EXPECTED_ROOT_ID"] == (tmp_path / ".kf_root_id").read_text(encoding="utf-8")


def test_same_machine_worker_env_file_wins_when_present(runtime_env_inputs, monkeypatch, tmp_path):
    monkeypatch.setenv("KBF_ENV_FILE", "env.test")
    (tmp_path / "worker.env").write_text("X=1\n", encoding="utf-8")

    env = api._get_ray_runtime_env(str(tmp_path), runtime_env_inputs)["env_vars"]

    assert env["KBF_ENV_FILE"] == f"{str(tmp_path).rstrip('/')}/worker.env"


def test_remote_worker_loads_worker_env_and_gets_no_root_id(runtime_env_inputs, monkeypatch, tmp_path):
    monkeypatch.setenv("KBF_ENV_FILE", "env.test")
    monkeypatch.setenv("KBFABRIC_RAY_SHARED_STORAGE", "false")

    env = api._get_ray_runtime_env(str(tmp_path), runtime_env_inputs)["env_vars"]

    assert env["KBF_ENV_FILE"] == f"{str(tmp_path).rstrip('/')}/worker.env"
    assert "KBFABRIC_EXPECTED_ROOT_ID" not in env


def test_explicit_worker_settings_file_is_used(runtime_env_inputs, monkeypatch, tmp_path):
    monkeypatch.setenv("KBF_WORKER_ENV_FILE", "/etc/kf/worker.env")

    env = api._get_ray_runtime_env(str(tmp_path), runtime_env_inputs)["env_vars"]

    assert env["KBF_ENV_FILE"] == "/etc/kf/worker.env"


def test_old_copies_on_the_worker_are_removed_after_the_retention(tmp_path):
    """Failed runs keep their copy for resume, but not for ever (plan A4, KBFABRIC_MIRROR_RETENTION_HOURS)."""
    import os
    import time

    source = _make_inputs(tmp_path)
    uploads = tmp_path / "worker" / "uploads"
    old_copy, fresh_copy = uploads / "mirror_job-old", uploads / "mirror_job-recent"
    old_partial = uploads / "mirror_job-x.partial-dead0000"
    keep_other = uploads / "temp"
    for folder in (old_copy, fresh_copy, old_partial, keep_other):
        folder.mkdir(parents=True)
        (folder / "a.pdf").write_bytes(b"x")
    two_days_ago = time.time() - 48 * 3600
    for folder in (old_copy, old_partial, keep_other):
        os.utime(folder, (two_days_ago, two_days_ago))

    mirror_inputs(LocalRay(), source, str(uploads / "mirror_job-new"), label="job-new",
                  cleanup_dir=str(uploads), retention_hours=24, sleep=lambda _s: None)

    assert sorted(p.name for p in uploads.iterdir()) == ["mirror_job-new", "mirror_job-recent", "temp"]
