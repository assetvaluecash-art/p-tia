"""Copy ingestion inputs to Ray workers that cannot see the API's files (KF-V6.2-fixed, plan A4/A5).

KF-V6.2 added a copy step for an API on one machine and Ray on another. It copied a
client-named folder to the *same path* on the Ray machine, deleting same-named
subfolders there first, and sent everything in one upload that Ray refuses above 100 MiB.

This module replaces it:

* inputs go into a new per-job folder chosen by the API, never a path named by the client,
  and nothing on the worker is deleted or overwritten (a non-empty target is refused);
* files are sent in batches below Ray's upload limit, staged in ``<target>.partial-<token>``
  and renamed to the target only after every batch arrived;
* the first copy job also checks that the worker settings file exists on the Ray machine,
  so a missing ``worker.env`` fails the submission instead of every job at start.

Ray 2.9.3's job-submission web server refuses request bodies over 100 MiB
(``ray/dashboard/http_server_head.py``: ``client_max_size=100 * 1024**2``), and a job's
``working_dir`` is uploaded as one zip in one request, hence the batch sizes below.

Shared or not: ``KBFABRIC_RAY_SHARED_STORAGE=auto|true|false``. ``auto`` assumes shared
storage when the worker root exists as a folder on the API machine (KF-V6.2's rule). To make
that guess safe, the API writes a random id into ``<project>/.kf_root_id`` and passes it to
the job; the worker refuses to run if it does not see the same id (``check_shared_root``).
"""
from __future__ import annotations

import os
import shlex
import shutil
import tempfile
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

MIB = 1024 * 1024
MIRROR_BATCH_BYTES = 90 * MIB
MIRROR_MAX_FILE_BYTES = 99 * MIB
DEFAULT_MIRROR_MAX_TOTAL_BYTES = 2048 * MIB
DEFAULT_MIRROR_TIMEOUT_SEC = 180

SHARED_STORAGE_ENV = "KBFABRIC_RAY_SHARED_STORAGE"
MAX_TOTAL_ENV = "KBFABRIC_MIRROR_MAX_BYTES"
TIMEOUT_ENV = "KBFABRIC_MIRROR_TIMEOUT_SEC"
RETENTION_ENV = "KBFABRIC_MIRROR_RETENTION_HOURS"
DEFAULT_RETENTION_HOURS = 72
EXPECTED_ROOT_ID_ENV = "KBFABRIC_EXPECTED_ROOT_ID"
ROOT_ID_FILE = ".kf_root_id"
_ERROR_MARK = "KF_MIRROR_ERROR"

# Runs on the Ray worker with the staged batch as its working directory.
# argv: target folder, staging folder name, required file ("" = none), clean-up folder ("" = none), retention seconds.
# The clean-up removes earlier per-job copies (mirror_*) and unfinished copies (*.partial-*) older than the retention:
# a failed run keeps its copy for resume until then.
COPY_SCRIPT = """
import pathlib, shutil, sys, time
target = pathlib.Path(sys.argv[1])
staging = target.parent / sys.argv[2]
required = sys.argv[3]
if required and not pathlib.Path(required).is_file():
    sys.exit("KF_MIRROR_ERROR worker settings file missing on the Ray machine: %s" % required)
cleanup, retention = sys.argv[4], float(sys.argv[5])
if cleanup:
    cutoff = time.time() - retention
    for folder in {pathlib.Path(cleanup), target.parent}:
        for old in list(folder.glob("mirror_*")) + list(folder.glob("*.partial-*")):
            try:
                if old.is_dir() and not old.is_symlink() and old != target and old.stat().st_mtime < cutoff:
                    shutil.rmtree(old)
                    print("KF_MIRROR_REMOVED_OLD %s" % old)
            except OSError as exc:
                print("KF_MIRROR_CLEANUP_SKIPPED %s %s" % (old, exc))
if target.exists() and any(target.iterdir()):
    sys.exit("KF_MIRROR_ERROR target already has files, refusing to overwrite: %s" % target)
source = pathlib.Path(".").resolve()
count = 0
for path in sorted(source.rglob("*")):
    if path.is_file():
        destination = staging / path.relative_to(source)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)
        count += 1
print("KF_MIRROR_COPIED %d %s" % (count, staging))
"""

# argv: target folder, staging folder name, expected file count.
FINALIZE_SCRIPT = """
import pathlib, sys
target = pathlib.Path(sys.argv[1])
staging = target.parent / sys.argv[2]
expected = int(sys.argv[3])
found = sum(1 for p in staging.rglob("*") if p.is_file()) if staging.is_dir() else 0
if found != expected:
    sys.exit("KF_MIRROR_ERROR expected %d files in %s, found %d" % (expected, staging, found))
if target.exists():
    if any(target.iterdir()):
        sys.exit("KF_MIRROR_ERROR target already has files, refusing to overwrite: %s" % target)
    target.rmdir()
staging.rename(target)
print("KF_MIRROR_READY %d %s" % (found, target))
"""


class MirrorError(Exception):
    """The inputs could not be copied to the Ray worker; ``status_code`` is the HTTP answer."""

    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class InputFile:
    path: Path
    relative: str
    size: int


def _env_int(name: str, default: int) -> int:
    raw = (os.environ.get(name) or "").strip()
    return int(raw) if raw else default


def _mib(size: int) -> str:
    return f"{size / MIB:.1f}"


def shared_storage_mode() -> str:
    """``auto``, ``true`` or ``false`` from KBFABRIC_RAY_SHARED_STORAGE (default ``auto``)."""
    raw = (os.environ.get(SHARED_STORAGE_ENV) or "auto").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return "true"
    if raw in ("0", "false", "no", "off"):
        return "false"
    if raw == "auto":
        return "auto"
    raise ValueError(f"{SHARED_STORAGE_ENV} must be auto, true or false (got {raw!r})")


def uses_shared_storage(worker_root: str) -> bool:
    """True when the API and the Ray workers are taken to see the same project folder."""
    mode = shared_storage_mode()
    if mode != "auto":
        return mode == "true"
    return Path(worker_root).is_dir()


def ensure_root_id(api_root: str | Path) -> str | None:
    """Random id stored in the API's project folder; created once, atomically."""
    marker = Path(api_root) / ROOT_ID_FILE
    try:
        with marker.open("x", encoding="utf-8") as handle:
            handle.write(uuid.uuid4().hex)
    except FileExistsError:
        pass
    except OSError:
        return None
    try:
        return marker.read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


def check_shared_root(persist_root: str | Path, expected_id: str | None) -> str | None:
    """Problem text when this worker does not see the folder the API wrote its id into."""
    expected_id = (expected_id or "").strip()
    if not expected_id:
        return None
    marker = Path(persist_root) / ROOT_ID_FILE
    try:
        actual = marker.read_text(encoding="utf-8").strip()
    except OSError:
        actual = ""
    if actual == expected_id:
        return None
    state = "is missing" if not actual else "holds another id"
    return (
        f"This Ray worker does not see the API's project folder: {marker} {state}. "
        f"The API assumed shared storage; set {SHARED_STORAGE_ENV}=false on the API so the "
        "inputs are copied to the worker, or mount the same folder on both machines."
    )


def list_input_files(local_dir: Path) -> list[InputFile]:
    """Regular files under ``local_dir`` (symbolic links are not followed)."""
    root = Path(local_dir).resolve()
    files = []
    for path in sorted(root.rglob("*")):
        if path.is_symlink() or not path.is_file():
            continue
        files.append(InputFile(path, path.relative_to(root).as_posix(), path.stat().st_size))
    return files


def plan_batches(
    files: list[InputFile],
    *,
    batch_bytes: int = MIRROR_BATCH_BYTES,
    max_file_bytes: int = MIRROR_MAX_FILE_BYTES,
    max_total_bytes: int = DEFAULT_MIRROR_MAX_TOTAL_BYTES,
) -> list[list[InputFile]]:
    """Group files into uploads Ray accepts; refuse what cannot be copied this way."""
    total = sum(f.size for f in files)
    if total > max_total_bytes:
        raise MirrorError(
            f"The inputs total {_mib(total)} MiB, above the copy limit of {_mib(max_total_bytes)} MiB "
            f"({MAX_TOTAL_ENV}). Use storage shared by the API and Ray (docs/DEPLOY-REMOTE-RAY.md).",
            413,
        )
    batches: list[list[InputFile]] = []
    current: list[InputFile] = []
    size = 0
    for item in files:
        if item.size > max_file_bytes:
            raise MirrorError(
                f"{item.relative} is {_mib(item.size)} MiB; Ray accepts at most "
                f"{_mib(max_file_bytes)} MiB per upload. Use storage shared by the API and Ray.",
                413,
            )
        if current and size + item.size > batch_bytes:
            batches.append(current)
            current, size = [], 0
        current.append(item)
        size += item.size
    if current:
        batches.append(current)
    return batches


def _submit(client: Any, entrypoint: str, submission_id: str, runtime_env: dict | None) -> str:
    kwargs: dict[str, Any] = {"entrypoint": entrypoint, "submission_id": submission_id}
    if runtime_env:
        kwargs["runtime_env"] = runtime_env
    try:
        return client.submit_job(**kwargs)
    except Exception as exc:
        raise MirrorError(f"Could not submit the input copy job {submission_id} to Ray: {exc}") from exc


def wait_for_job(
    client: Any,
    submission_id: str,
    timeout_sec: float,
    *,
    poll_sec: float = 1.0,
    sleep: Callable[[float], None] = time.sleep,
    clock: Callable[[], float] = time.monotonic,
) -> None:
    """Wait for a copy job; raise MirrorError with its own error line when it fails."""
    deadline = clock() + timeout_sec
    while clock() < deadline:
        status = str(client.get_job_status(submission_id))
        if status == "SUCCEEDED":
            return
        if status in ("FAILED", "STOPPED"):
            logs = ""
            try:
                logs = client.get_job_logs(submission_id) or ""
            except Exception:
                pass
            reason = next(
                (line.split(_ERROR_MARK, 1)[1].strip() for line in logs.splitlines() if _ERROR_MARK in line),
                logs.strip()[-500:],
            )
            raise MirrorError(f"Input copy job {submission_id} {status}: {reason}")
        sleep(poll_sec)
    raise MirrorError(f"Timed out after {timeout_sec:.0f}s copying inputs to the Ray worker ({submission_id})")


def mirror_inputs(
    client: Any,
    local_dir: Path,
    worker_dir: str,
    *,
    label: str,
    required_file: str | None = None,
    cleanup_dir: str | None = None,
    retention_hours: float | None = None,
    python: str = "python",
    batch_bytes: int = MIRROR_BATCH_BYTES,
    max_total_bytes: int | None = None,
    timeout_sec: float | None = None,
    poll_sec: float = 1.0,
    sleep: Callable[[float], None] = time.sleep,
    clock: Callable[[], float] = time.monotonic,
) -> int:
    """Copy every file under ``local_dir`` into ``worker_dir`` on the Ray worker; return the count."""
    files = list_input_files(local_dir)
    if not files:
        raise MirrorError(f"No files to copy in {local_dir}", 400)
    batches = plan_batches(
        files,
        batch_bytes=batch_bytes,
        max_total_bytes=max_total_bytes or _env_int(MAX_TOTAL_ENV, DEFAULT_MIRROR_MAX_TOTAL_BYTES),
    )
    timeout = timeout_sec or _env_int(TIMEOUT_ENV, DEFAULT_MIRROR_TIMEOUT_SEC)
    hours = retention_hours if retention_hours is not None else _env_int(RETENTION_ENV, DEFAULT_RETENTION_HOURS)
    retention_seconds = str(max(float(hours), 0.0) * 3600)
    token = uuid.uuid4().hex[:8]
    staging_name = f"{Path(worker_dir).name}.partial-{token}"
    for number, batch in enumerate(batches, 1):
        stage = Path(tempfile.mkdtemp(prefix="kf-mirror-"))
        try:
            for item in batch:
                destination = stage / item.relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                try:
                    os.link(item.path, destination)
                except OSError:
                    shutil.copy2(item.path, destination)
            first = number == 1
            entrypoint = " ".join([
                python, "-c", shlex.quote(COPY_SCRIPT), shlex.quote(worker_dir),
                shlex.quote(staging_name), shlex.quote(required_file if first and required_file else ""),
                shlex.quote(cleanup_dir if first and cleanup_dir else ""), retention_seconds,
            ])
            submission_id = _submit(client, entrypoint, f"mirror-{label}-{token}-{number}", {"working_dir": str(stage)})
            wait_for_job(client, submission_id, timeout, poll_sec=poll_sec, sleep=sleep, clock=clock)
        finally:
            shutil.rmtree(stage, ignore_errors=True)
    entrypoint = " ".join([
        python, "-c", shlex.quote(FINALIZE_SCRIPT), shlex.quote(worker_dir),
        shlex.quote(staging_name), str(len(files)),
    ])
    submission_id = _submit(client, entrypoint, f"mirror-{label}-{token}-ready", None)
    wait_for_job(client, submission_id, timeout, poll_sec=poll_sec, sleep=sleep, clock=clock)
    return len(files)
