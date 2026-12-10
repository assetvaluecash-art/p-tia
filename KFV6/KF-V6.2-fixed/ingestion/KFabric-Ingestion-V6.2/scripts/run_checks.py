#!/usr/bin/env python3
"""Run the ingestion test suite and compare its failures with the known list (KF-V6.2-fixed).

Usage, from the package folder (KFabric-Ingestion-V6.2/):

    KBF_ENV_FILE=/path/to/env.unittest python scripts/run_checks.py
    python scripts/run_checks.py --test-fixed "../../../Project 0/test-fixed"

Exit code 0 when every failure is a known one (tests/known_failures.txt), 1 when a test
fails that is not on that list, 2 when pytest itself could not run. Known failures that now
pass are reported too, so the list can be shortened.

The suite runs with KBFABRIC_CAPABILITY_RAG=off and --skip-service-checks, like the
verification runs recorded in CHANGES.md.
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
KNOWN = PACKAGE_ROOT / "tests" / "known_failures.txt"
_RESULT = re.compile(r"^(FAILED|ERROR) (\S+)")


def _known_failures() -> set[str]:
    lines = KNOWN.read_text(encoding="utf-8").splitlines()
    return {line.strip() for line in lines if line.strip() and not line.startswith("#")}


def _run(args: list[str], cwd: Path, env: dict[str, str]) -> tuple[int, str]:
    proc = subprocess.run(args, cwd=cwd, env=env, capture_output=True, text=True,
                          encoding="utf-8", errors="replace")
    return proc.returncode, proc.stdout + proc.stderr


def _junit_counts(path: Path) -> dict[str, int] | None:
    """Counts from pytest's JUnit XML report (some suites swallow the console summary line)."""
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError):
        return None
    suites = [root] if root.tag == "testsuite" else list(root.iter("testsuite"))
    counts = {key: sum(int(s.get(key, 0)) for s in suites) for key in ("tests", "failures", "errors", "skipped")}
    counts["passed"] = counts["tests"] - counts["failures"] - counts["errors"] - counts["skipped"]
    return counts


def _summary(counts: dict[str, int] | None, output: str) -> str:
    if counts:
        return (f"{counts['passed']} passed, {counts['failures']} failed, "
                f"{counts['errors']} errors, {counts['skipped']} skipped")
    lines = [line for line in output.splitlines() if re.search(r"\d+ (passed|failed)", line)]
    return lines[-1].strip("= ") if lines else "(no result)"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--test-fixed", help="also run Project 0/test-fixed against this tree")
    args = parser.parse_args()

    env = dict(os.environ)
    env.setdefault("KBFABRIC_CAPABILITY_RAG", "off")
    env.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    env["PYTHONPATH"] = str(PACKAGE_ROOT) + os.pathsep + env.get("PYTHONPATH", "")
    if not env.get("KBF_ENV_FILE") and not env.get("KBF_ENV"):
        print("WARNING: KBF_ENV_FILE is not set; the suite needs a settings file such as env.unittest.")

    reports = Path(tempfile.mkdtemp(prefix="kf-checks-"))
    code, output = _run(
        [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "-rfE",
         "--skip-service-checks", "--continue-on-collection-errors",
         f"--junitxml={reports / 'suite.xml'}", "tests"],
        PACKAGE_ROOT, env,
    )
    failed = {m.group(2) for line in output.splitlines() if (m := _RESULT.match(line))}
    if not failed and code not in (0, 1):
        print(output[-3000:])
        print(f"pytest could not run (exit code {code})")
        return 2
    known = _known_failures()
    new = sorted(failed - known)
    fixed = sorted(known - failed)
    print(f"Ingestion suite: {_summary(_junit_counts(reports / 'suite.xml'), output)}")
    print(f"Known failures still failing: {len(failed & known)} of {len(known)}")
    if fixed:
        print("Known failures that now pass (remove them from tests/known_failures.txt):")
        print("  " + "\n  ".join(fixed))
    status = 0
    if new:
        print("NEW FAILURES:")
        print("  " + "\n  ".join(new))
        status = 1

    if args.test_fixed:
        tree = PACKAGE_ROOT.parents[1]
        test_env = dict(env, KF_TEST_KF_ROOT=str(tree))
        code, output = _run(
            [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "-rfE",
             f"--junitxml={reports / 'test_fixed.xml'}", "."],
            Path(args.test_fixed).resolve(), test_env,
        )
        counts = _junit_counts(reports / "test_fixed.xml")
        print(f"test-fixed against {tree}: {_summary(counts, output)}")
        failures = [m.group(2) for line in output.splitlines() if (m := _RESULT.match(line))]
        broken = counts is None or counts["failures"] or counts["errors"]
        if failures or broken or code not in (0, 5):
            print("  " + "\n  ".join(failures or [output[-2000:]]))
            status = 1
    print("RESULT:", "OK" if status == 0 else "FAILED")
    for report in reports.glob("*.xml"):
        report.unlink(missing_ok=True)
    reports.rmdir()
    return status


if __name__ == "__main__":
    sys.exit(main())
