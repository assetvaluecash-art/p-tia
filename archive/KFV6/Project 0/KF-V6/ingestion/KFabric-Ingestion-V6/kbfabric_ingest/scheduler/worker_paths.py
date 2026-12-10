"""Map paths seen by this API process to the paths a Ray worker sees.

The worker root is the KF-V6 project root as mounted for the Ray worker. A
path under the API's ``BASE_DIR`` keeps its relative location under that
root; any other absolute path is passed through unchanged.

When this package is hosted beside the original pipeline (loaded through
``v3_bridge`` as ``kbfabric_ingest_v3``), ``RAY_WORKER_DIR`` belongs to that
pipeline and must not be used for KF-V6 jobs.

Standard library only, so it can be imported and tested without Ray or the
API's service dependencies.
"""

from __future__ import annotations

import os
from pathlib import Path

V3_WORKER_DIR_ENV = "V3_RAY_WORKER_DIR"
LEGACY_WORKER_DIR_ENV = "RAY_WORKER_DIR"


class WorkerPathError(RuntimeError):
    """The Ray worker would not see the expected KF-V6 files.

    ``client_error`` is true when the caller supplied the missing path and
    false when the deployment configuration is wrong.
    """

    def __init__(self, message: str, *, client_error: bool = False) -> None:
        super().__init__(message)
        self.client_error = client_error


def is_hosted_beside_v1(module_name: str) -> bool:
    """True when this copy was loaded under the ``v3_bridge`` alias."""
    return module_name.split(".", 1)[0] != "kbfabric_ingest"


def resolve_worker_root(base_dir: Path, persist_dir: str, *, hosted: bool) -> str:
    """Return the KF-V6 project root as seen by the Ray worker.

    A non-empty ``V3_RAY_WORKER_DIR`` is used as given, with no fallback.
    Hosted beside v1, an unset value means the worker shares this process's
    filesystem, so ``base_dir`` is used. Standalone runs keep the previous
    ``RAY_WORKER_DIR`` then ``persist_dir`` order.
    """
    explicit = (os.environ.get(V3_WORKER_DIR_ENV) or "").strip()
    if explicit:
        return explicit
    if hosted:
        return str(base_dir)
    return (os.environ.get(LEGACY_WORKER_DIR_ENV) or "").strip() or persist_dir


def to_worker_path(api_path: Path, base_dir: Path, worker_root: str) -> str:
    """Translate an API-visible path into the worker-visible path."""
    if api_path.is_relative_to(base_dir):
        relative = api_path.relative_to(base_dir).as_posix()
        root = worker_root.rstrip("/\\")
        return root if relative == "." else f"{root}/{relative}"
    return str(api_path)


def _same_directory(left: Path, right: Path) -> bool:
    try:
        return left.is_dir() and right.is_dir() and os.path.samefile(left, right)
    except OSError:
        return False


def validate_worker_root(base_dir: Path, worker_root: str, *, hosted: bool) -> None:
    """Reject a hosted worker root that is a different project tree.

    The worker root also becomes the worker's ``PYTHONPATH`` and persist
    directory, so pointing it at the v1 tree makes the job read inputs from,
    and write progress to, the wrong tree. Only checked when the root is
    visible from this process; a root on a separate worker filesystem
    cannot be inspected here.
    """
    if not hosted:
        return
    root = Path(worker_root)
    if root.is_dir() and not _same_directory(root, base_dir):
        raise WorkerPathError(
            f"{V3_WORKER_DIR_ENV}={worker_root} is not the KF-V6 project root "
            f"({base_dir}). Set {V3_WORKER_DIR_ENV} to the KF-V6 root as seen by "
            f"the Ray worker, or leave it empty when Ray runs in this container."
        )


def validate_worker_input_dir(
    api_path: Path, worker_path: str, worker_root: str, *, client_supplied: bool
) -> bool:
    """Fail early when the worker will not find the input directory.

    Returns True when the worker-visible directory was verified from this
    process, False when the worker root is not mounted here and the check
    had to be skipped.
    """
    root = Path(worker_root)
    if not root.is_dir():
        return False
    if not api_path.is_dir():
        raise WorkerPathError(
            f"Input directory not found: {api_path}", client_error=client_supplied
        )
    if not _same_directory(Path(worker_path), api_path):
        raise WorkerPathError(
            f"Ray worker input directory {worker_path} does not resolve to the "
            f"uploaded/input directory {api_path}. Check {V3_WORKER_DIR_ENV} "
            f"(currently {worker_root})."
        )
    return True
