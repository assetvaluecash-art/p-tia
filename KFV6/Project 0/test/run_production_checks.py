#!/usr/bin/env python3
"""Run the KF-V6 production verification suite living under Project 0/test."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

TEST_ROOT = Path(__file__).resolve().parent


def main() -> int:
    cmd = [sys.executable, "-m", "pytest", str(TEST_ROOT), "-q", "--tb=short"]
    print(" ".join(cmd))
    return subprocess.call(cmd, cwd=str(TEST_ROOT))


if __name__ == "__main__":
    raise SystemExit(main())
