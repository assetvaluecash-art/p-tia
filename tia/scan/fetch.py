"""Bringing a remote repository's commits into a scan workspace with as little code as possible (CARDS-AND-PR-TESTING-PLAN 2.2-2.4).

* The commits and their file lists come first (a partial fetch: `--filter=blob:none`, shallow). No file contents yet.
* The file contents a scan needs are then fetched in ONE request for exactly those blobs (`prefetch`): a push that changes three files
  downloads three files. A server without partial-clone support sends everything (the filter is ignored); nothing breaks, it is slower.
* A pull request's base is the merge-base of the target branch and the pull request: the history is deepened step by step until git can
  name it (5000 commits at most, then the whole history).
Git is only ever used to read; TIA never pushes. Tokens travel in environment variables (see repos._git).
"""
from __future__ import annotations

import os
import re
import subprocess
from typing import Optional

from .. import airgap, gitutil
from ..gitutil import LONGPATHS

HEX40 = re.compile(r"[0-9a-f]{40}")
DEEPEN = (50, 400, 2000, 5000)


class Remote:
    """A remote repository seen from one workspace."""

    def __init__(self, ws_path: str, url: str, provider: str = "git", token: Optional[str] = None):
        self.path, self.url, self.provider, self.token = str(ws_path), url, provider, token
        self.downloaded = 0                          # blobs requested from the remote by prefetch

    def _git(self, args: list, cwd: Optional[str] = "ws", stdin: Optional[bytes] = None, timeout: int = 900) -> str:
        from ..repos import IngestError, _git as rgit
        if stdin is None:
            return rgit(args, cwd=(cwd if cwd != "ws" else self.path) or None, provider=self.provider, token=self.token, timeout=timeout)
        from ..repos import _auth_env, _friendly, _redact
        env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never", **_auth_env(self.provider, self.token)}
        try:
            r = subprocess.run(["git", *LONGPATHS, *args], cwd=self.path, env=env, input=stdin, capture_output=True, timeout=timeout)
        except subprocess.TimeoutExpired:
            raise IngestError(f"git {args[0]} timed out after {timeout}s")
        if r.returncode != 0:
            raise IngestError(_friendly(_redact(r.stderr.decode("utf-8", "replace").strip(), self.token), bool(self.token), args[0]))
        return r.stdout.decode("utf-8", "replace")

    def init(self) -> "Remote":
        airgap.guard(self.url, "git fetch")
        gitutil._git(self.path, "init", "--bare", "-q")
        # hardening (2.8): no hooks, no submodules, nothing from the repository is ever executed
        gitutil._git(self.path, "config", "core.hooksPath", os.path.join(self.path, "no-hooks"))
        gitutil._git(self.path, "config", "submodule.recurse", "false")
        gitutil._git(self.path, "config", "fetch.recurseSubmodules", "false")
        gitutil._git(self.path, "remote", "add", "origin", self.url)
        return self

    # ---- what the remote has (nothing is downloaded) -----------------------------------------------------------------------
    def ls_remote(self, *patterns: str) -> dict:
        """ref -> sha, plus "HEAD->" -> the default branch name when HEAD was asked for."""
        airgap.guard(self.url, "git ls-remote")
        out = self._git(["ls-remote", "--symref", self.url, *patterns], cwd=None)
        refs = {}
        for line in out.splitlines():
            if line.startswith("ref: ") and "\t" in line:
                target, name = line[5:].split("\t", 1)
                if name.strip() == "HEAD" and target.startswith("refs/heads/"):
                    refs["HEAD->"] = target[len("refs/heads/"):]
                continue
            sha, _, name = line.partition("\t")
            if HEX40.fullmatch(sha.strip()):
                refs[name.strip()] = sha.strip()
        return refs

    # ---- commits without their files -----------------------------------------------------------------------------------------
    def fetch(self, wants: list, depth: Optional[int] = 1, refs: Optional[list] = None) -> None:
        """Fetch commits (shas) or refs, their trees only. A server that will not hand out a commit by its sha (old servers without
        protocol v2) is asked for the refs instead."""
        base = ["fetch", "-q", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none"]
        base += [f"--depth={int(depth)}"] if depth else (["--unshallow"] if self.is_shallow() else [])
        try:
            self._git(base + ["origin", *wants])
        except Exception:
            if not refs:
                raise
            self._git(base + ["origin", *[f"+{r}:refs/tia/{i}" for i, r in enumerate(refs)]])

    def is_shallow(self) -> bool:
        return os.path.exists(os.path.join(self.path, "shallow"))

    def has_commit(self, sha: str) -> bool:
        try:
            gitutil._git(self.path, "cat-file", "-e", f"{sha}^{{commit}}")
            return True
        except gitutil.GitError:
            return False

    def merge_base(self, a: str, b: str, branch_ref: Optional[str] = None, other_ref: Optional[str] = None) -> Optional[str]:
        """The merge-base of two commits, deepening the history until git can tell (None: unrelated histories)."""
        def mb():
            try:
                return gitutil._git(self.path, "merge-base", a, b).strip() or None
            except gitutil.GitError:
                return None
        m = mb()
        for d in DEEPEN:
            if m:
                return m
            self.fetch([a, b], depth=d, refs=[r for r in (branch_ref, other_ref) if r])
            m = mb()
        if not m and self.is_shallow():
            self.fetch([a, b], depth=None, refs=[r for r in (branch_ref, other_ref) if r])
            m = mb()
        return m

    # ---- file contents: exactly the blobs a scan reads, in one request -------------------------------------------------------
    def prefetch(self, blobs: list) -> None:
        missing = self.missing(blobs)
        if not missing:
            return
        self.downloaded += len(missing)
        try:
            self._git(["-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head",
                       "--recurse-submodules=no", "--filter=blob:none", "--stdin"], stdin="".join(f"{b}\n" for b in missing).encode())
        except Exception:                       # noqa: BLE001 - git reads a missing blob on demand anyway (slower, one by one)
            pass

    def missing(self, blobs: list) -> list:
        if not blobs:
            return []
        env = {**os.environ, "GIT_NO_LAZY_FETCH": "1"}
        r = subprocess.run(["git", *LONGPATHS, "-C", self.path, "cat-file", "--batch-check"], input="".join(f"{b}\n" for b in blobs).encode(),
                           capture_output=True, env=env, check=False)
        return [ln.split()[0] for ln in r.stdout.decode("utf-8", "replace").splitlines() if ln.endswith(" missing")]
