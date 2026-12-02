"""Exact identifiers of a change in a question: an issue key, a pull request, a commit.

The patterns are those of `anchors()` in tia/kfrouter.py (the reference router), copied so that this prototype runs with nothing but
HTTP access to TIA; tests/test_anchors.py checks the two agree whenever the tia package can be imported. As there, nothing is fuzzy:
TIA looks each identifier up exactly (POST /query/tia/resolve), and one that names no analysis stays unresolved.
"""
from __future__ import annotations

import re

ISSUE_KEY = re.compile(r"(?<![A-Za-z0-9-])([A-Z][A-Z0-9]{1,9}-[1-9][0-9]{0,6})(?![A-Za-z0-9])")        # tia/kfbridge.py
NOT_ISSUE_PREFIXES = {"UTF", "ISO", "SHA", "TLS", "SSL", "RFC", "HTTP", "IPV", "AES", "RSA", "MD", "TCP", "UDP", "PCI", "GDPR", "SOC", "CVE"}
PR = re.compile(r"\b(?:pull request|merge request|PR|MR)\s*#?\s*(\d{1,7})\b|(?<![\w/&])#(\d{1,7})\b", re.I)
COMMIT = re.compile(r"(?<![0-9A-Za-z])([0-9a-f]{7,40})(?![0-9A-Za-z])")
TEST_CASE = re.compile(r"\bTC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\b")
CHANGE_TYPES = ("issue_key", "pull_request", "commit")


def anchors(question: str) -> list:
    """-> [{"type", "value"}] in the order of tia/kfrouter.py (without its `known` repository names, which this caller does not pass)."""
    q = str(question or "")
    out: list = []

    def add(**a):
        if a not in out:
            out.append(a)
    for k in ISSUE_KEY.findall(q):
        if k.split("-")[0] in NOT_ISSUE_PREFIXES:
            continue
        add(type="issue_key", value=k)
        add(type="test_case", value=k)
    for m in PR.finditer(q):
        add(type="pull_request", value=m.group(1) or m.group(2))
    for m in COMMIT.finditer(q):
        v = m.group(1)
        if re.search(r"[0-9]", v) and re.search(r"[a-f]", v):
            add(type="commit", value=v)
    for m in re.finditer(r"\b(GET|POST|PUT|PATCH|DELETE)\s+(/[A-Za-z0-9_\-./{}:]*)", q):
        add(type="endpoint", value=f"{m.group(1)} {m.group(2)}")
    for m in TEST_CASE.finditer(q):
        add(type="test_case", value=m.group(0))
    return out


def change_anchors(question: str) -> list:
    """The anchors that name a change (not a component): what makes a question a question about a finished report."""
    return [a for a in anchors(question) if a["type"] in CHANGE_TYPES]


def spans(question: str) -> list:
    """The pieces of text the change anchors were read from, so they are not also read as component names."""
    q = str(question or "")
    out = [m.group(0) for m in PR.finditer(q)]
    out += [m.group(1) for m in COMMIT.finditer(q) if re.search(r"[0-9]", m.group(1)) and re.search(r"[a-f]", m.group(1))]
    out += [k for k in ISSUE_KEY.findall(q) if k.split("-")[0] not in NOT_ISSUE_PREFIXES]
    return out
