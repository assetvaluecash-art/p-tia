"""Schema + intent classify from structure blocks → KF entity drafts.

Deterministic. Family handlers for DataSet-proven shapes.
"""
from __future__ import annotations

import re
from typing import Any

from kf_ingest.structure_extract import (
    DocumentBlock,
    _OBLIGATION,
    _PROCESS_HEAD,
    cell,
    extract_structure,
    is_api_table,
    is_quarantine_table,
    is_qe_table,
    is_requirements_table,
    is_step_table,
    looks_like_id,
    map_headers,
)

_TABLE_HEADER_JUNK = frozenset(
    {
        "req id",
        "fr id",
        "requirement",
        "priority",
        "notes",
        "process",
        "id",
        "step",
        "actor",
        "description",
    }
)

_HEADING_RULE_ID = re.compile(
    r"(?i)^((?:BR|CTRL|RULE|RN)[-_][A-Z0-9]+(?:[-_][\w]+)*|(?:BR|CTRL)[-_]?\d+[\w.-]*)\b"
)

# Labeled / governed ID shapes that may promote to Requirement (else Candidate)
_GOVERNED_REQ_ID = re.compile(
    r"(?i)^(FR|REQ|NFR|US|BR|CTRL|RULE|RN|R)[-_]?\d"
)


def _promote_requirement(rid: str) -> bool:
    """True only when ID looks labeled/governed — never invent FR from prose."""
    v = (rid or "").strip()
    if not v or not looks_like_id(v):
        return False
    return bool(_GOVERNED_REQ_ID.match(v.replace(" ", "-")))


def _ent(
    etype: str,
    name: str,
    quote: str,
    section: str,
    *,
    conf: float = 0.7,
    props: dict[str, Any] | None = None,
    intent: dict[str, Any] | None = None,
) -> dict[str, Any]:
    properties = dict(props or {})
    if intent:
        properties["intent"] = intent
    return {
        "type": etype,
        "name": name.strip()[:200],
        "properties": properties,
        "ieMethod": "structure",
        "ieConfidence": conf,
        "sectionPath": section,
        "interestBlockText": (quote or name)[:2000],
    }


def _chunk(text: str, section: str, entity_name: str) -> dict[str, Any]:
    return {
        "text": text[:8000],
        "section_path": section,
        "entity_name": entity_name,
        "chunk_kind": "entity_evidence",
        "chunk_id": f"entity-{entity_name}"[:180],
    }


def _intent_from_text(text: str) -> dict[str, Any]:
    t = text or ""
    action = None
    for a in ("hold", "alert", "block", "warn", "approve", "reject", "decline"):
        if re.search(rf"(?i)\b{a}\b", t):
            action = a
            break
    obl = bool(_OBLIGATION.search(t)) or bool(action)
    # crude subject: "The system shall X"
    m = re.search(
        r"(?i)(?:the\s+)?(system|application|platform|bank|customer|officer|analyst)\s+"
        r"(?:shall|must|should|will)\s+(.+?)(?:\.|$)",
        t,
    )
    frame = {}
    if m:
        frame = {"subject": m.group(1).lower(), "verb": "shall", "object": m.group(2).strip()[:120]}
    return {"obligation": obl, "control_action": action, **frame}


def _normalize_id(raw: str) -> str:
    return re.sub(r"\s+", "-", (raw or "").strip().upper())


def classify_blocks(blocks: list[DocumentBlock] | list[dict[str, Any]], *, prefix: str = "doc") -> dict[str, Any]:
    """Produce entities + chunks from structure blocks."""
    objs: list[DocumentBlock] = []
    for b in blocks:
        if isinstance(b, DocumentBlock):
            objs.append(b)
        else:
            objs.append(
                DocumentBlock(
                    kind=b.get("kind") or "paragraph",
                    text=b.get("text") or "",
                    level=int(b.get("level") or 0),
                    section_path=b.get("section_path") or prefix,
                    headers=list(b.get("headers") or []),
                    rows=list(b.get("rows") or []),
                    header_map=dict(b.get("header_map") or {}),
                    meta=dict(b.get("meta") or {}),
                )
            )

    entities: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    current_process: str | None = None
    process_section = prefix

    def add(e: dict[str, Any]) -> None:
        key = (e["type"], e["name"].lower())
        if key in seen:
            return
        # reject junk process/req names
        if e["type"] == "BusinessProcess" and e["name"].lower().strip() in _TABLE_HEADER_JUNK:
            return
        if e["type"] == "Requirement" and e["name"].lower().strip() in _TABLE_HEADER_JUNK:
            return
        # ban date-scrub junk ids FOR-2001-12-07
        if re.match(r"(?i)^FOR-\d{4}-\d{2}-\d{2}$", e["name"]):
            return
        seen.add(key)
        entities.append(e)
        chunks.append(_chunk(e["interestBlockText"], e["sectionPath"], e["name"]))

    for b in objs:
        section = b.section_path or prefix
        if b.kind == "heading":
            title = b.text.strip()
            # Heading rules: BR-OBF-17-01 — Title
            rm = _HEADING_RULE_ID.match(title.replace("—", "-").replace("–", "-"))
            if rm or re.search(r"(?i)\bBR-OBF-", title):
                rid_m = re.search(
                    r"(?i)\b((?:BR|CTRL)[-_][A-Z0-9]+(?:[-_][\w]+)*)\b",
                    title,
                )
                rid = _normalize_id(rid_m.group(1) if rid_m else title.split()[0])
                rest = title
                if "—" in title:
                    rest = title.split("—", 1)[-1].strip()
                elif " - " in title:
                    rest = title.split(" - ", 1)[-1].strip()
                add(
                    _ent(
                        "Rule",
                        rid,
                        rest or title,
                        section,
                        conf=0.82,
                        intent=_intent_from_text(title),
                        props={"source": "heading_rule"},
                    )
                )
            elif _PROCESS_HEAD.search(title) and len(title) >= 8:
                # strip leading numbers
                pname = re.sub(r"^\d+(?:\.\d+)*[.)]?\s*", "", title).strip()
                pname = re.sub(
                    r"(?i)^(functional requirements?\s*[—\-–:]?\s*|business\s+process\s*[—\-–:]\s*)",
                    "",
                    pname,
                ).strip()
                if pname and pname.lower() not in _TABLE_HEADER_JUNK and len(pname) < 100:
                    current_process = pname[:80]
                    process_section = section
                    add(
                        _ent(
                            "BusinessProcess",
                            current_process,
                            title,
                            section,
                            conf=0.65,
                            props={"fromHeading": True},
                        )
                    )
            continue

        if b.kind == "paragraph":
            text = b.text.strip()
            if len(text) < 20:
                continue
            # user story cue
            if re.match(r"(?i)^as an?\b", text) or re.match(r"(?i)^as a\b", text):
                add(
                    _ent(
                        "RequirementCandidate",
                        f"US-{abs(hash(text)) % 10**6:06d}",
                        text,
                        section,
                        conf=0.45,
                        intent=_intent_from_text(text),
                        props={"userStory": True},
                    )
                )
            continue

        if b.kind != "table":
            continue

        hm = b.header_map or map_headers(b.headers, sample_rows=b.rows)
        headers = b.headers

        # Quarantine: Factsheet / GraphDB Inputs — candidates only, never ApiEndpoint
        if is_quarantine_table(hm, headers, filename=str((b.meta or {}).get("filename") or "")):
            for row in b.rows[:50]:
                blob = " | ".join(c for c in row if c)
                if len(blob) < 8:
                    continue
                name = (row[0] if row else blob)[:80] or f"Q-{abs(hash(blob)) % 10**6:06d}"
                add(
                    _ent(
                        "ExtractCandidate",
                        _normalize_id(str(name))[:80],
                        blob,
                        section,
                        conf=0.35,
                        props={"kind": "quarantine", "hitl_required": True, "family": "quarantine"},
                    )
                )
            continue

        # User story table: header cell is US-01 Title
        if headers and re.match(r"(?i)^US[-_]?\d+", headers[0].strip()):
            us_name = headers[0].strip()
            # collect As a / I want rows
            parts = []
            actor = ""
            for row in b.rows:
                if not row:
                    continue
                label = (row[0] or "").strip().lower()
                val = (row[1] if len(row) > 1 else "").strip()
                if "as a" in label:
                    actor = val
                    parts.append(f"As a {val}")
                elif "want" in label or "so that" in label or "accept" in label:
                    parts.append(f"{row[0]}: {val}" if val else row[0])
                elif val:
                    parts.append(val)
            quote = " | ".join(parts) if parts else us_name
            add(
                _ent(
                    "Requirement" if _promote_requirement(us_name.split()[0]) else "RequirementCandidate",
                    _normalize_id(us_name.split()[0]),
                    quote,
                    section,
                    conf=0.72 if _promote_requirement(us_name.split()[0]) else 0.5,
                    intent=_intent_from_text(quote),
                    props={"userStory": True, "primaryActor": actor} if actor else {"userStory": True},
                )
            )
            if actor and len(actor) < 60:
                add(_ent("Actor", actor, actor, section, conf=0.55))
            continue

        # Feature overview F-01
        if any(re.match(r"(?i)^feature$", h.strip()) for h in headers):
            fi = next(i for i, h in enumerate(headers) if re.match(r"(?i)^feature$", h.strip()))
            for row in b.rows:
                if fi >= len(row):
                    continue
                feat = row[fi].strip()
                m = re.match(r"(?i)^(F[-_]?\d+)\s*[:\-]?\s*(.*)$", feat)
                if m:
                    add(
                        _ent(
                            "BusinessProcess",
                            m.group(2).strip() or m.group(1).upper(),
                            feat,
                            section,
                            conf=0.6,
                            props={"featureId": m.group(1).upper()},
                        )
                    )
            continue

        # QE / defects (before requirements — sheets often have Requirement ID column)
        if is_qe_table(hm):
            for row in b.rows:
                tid = cell(row, hm, "test_id")
                did = cell(row, hm, "defect_id")
                stmt = cell(row, hm, "statement") or cell(row, hm, "priority")
                if not stmt and len(row) > 1:
                    stmt = row[1] if len(row) > 1 else row[0]
                if tid:
                    add(
                        _ent(
                            "TestCase",
                            _normalize_id(tid),
                            stmt or tid,
                            section,
                            conf=0.8,
                            props={"requirementRef": cell(row, hm, "req_id")},
                        )
                    )
                if did:
                    add(
                        _ent(
                            "Defect",
                            _normalize_id(did),
                            stmt or did,
                            section,
                            conf=0.8,
                        )
                    )
            continue

        # Requirements table
        if is_requirements_table(hm, headers):
            for row in b.rows:
                rid = cell(row, hm, "req_id") or (row[0] if row else "")
                stmt = cell(row, hm, "statement")
                if not stmt and len(row) > 1:
                    stmt = row[1]
                if not rid and not stmt:
                    continue
                if _norm_junk(rid) or (not looks_like_id(rid) and not stmt):
                    # if first cell is not id but statement has shall, skip weak
                    if looks_like_id(rid):
                        pass
                    elif stmt and _OBLIGATION.search(stmt) and looks_like_id(row[0] if row else ""):
                        rid = row[0]
                    else:
                        if not looks_like_id(rid):
                            continue
                rid_n = _normalize_id(rid)
                if rid_n.lower() in _TABLE_HEADER_JUNK:
                    continue
                prio = cell(row, hm, "priority")
                quote = stmt or " | ".join(c for c in row if c)
                intent = _intent_from_text(quote)
                if prio:
                    intent["priority"] = prio
                props: dict[str, Any] = {
                    "requirementKind": "non_functional" if rid_n.startswith("NFR") else "functional"
                }
                if current_process:
                    props["primaryProcess"] = current_process
                sys_ = cell(row, hm, "system")
                if sys_:
                    props["owningSystem"] = sys_
                # Candidate-first: promote only labeled/governed IDs
                etype = "Requirement" if _promote_requirement(rid_n) else "RequirementCandidate"
                if etype == "RequirementCandidate":
                    props["hitl_required"] = True
                    conf = 0.5
                else:
                    conf = 0.85
                add(
                    _ent(
                        etype,
                        rid_n,
                        quote,
                        section or process_section,
                        conf=conf,
                        intent=intent,
                        props=props,
                    )
                )
            continue

        # API ops (before step tables — SI.NO + Method overlaps step synonym)
        if is_api_table(hm):
            for row in b.rows:
                method = cell(row, hm, "method")
                op = cell(row, hm, "op_id") or cell(row, hm, "req_id")
                desc = cell(row, hm, "statement")
                url = cell(row, hm, "path") or cell(row, hm, "system")
                if not url:
                    for i, h in enumerate(headers):
                        if re.search(r"(?i)api\s*url|end\s*point|url|path", h) and i < len(row):
                            url = row[i].strip()
                if not op and not method:
                    continue
                name = op or f"{method}-{abs(hash(desc)) % 10000}"
                quote = " | ".join(x for x in (method, op, desc, url) if x)
                # Promote ApiEndpoint when Method+op/path present; else candidate
                etype = "ApiEndpoint" if method and (op or url) else "ExtractCandidate"
                props: dict[str, Any] = {"httpMethod": method, "path": url, "operationId": op}
                if etype == "ExtractCandidate":
                    props["hitl_required"] = True
                    props["kind"] = "api_candidate"
                add(
                    _ent(
                        etype,
                        name[:120],
                        quote,
                        section,
                        conf=0.8 if etype == "ApiEndpoint" else 0.45,
                        intent={"api_method": method, "obligation": False},
                        props=props,
                    )
                )
            continue

        # Step / control tables (SOP, Equity)
        if is_step_table(hm):
            if current_process is None:
                # invent process from section path tail
                tail = section.rstrip("/").split("/")[-1]
                if tail and tail.lower() not in _TABLE_HEADER_JUNK:
                    current_process = re.sub(r"^\d+(?:\.\d+)*\s*", "", tail)[:80]
                    if current_process:
                        add(
                            _ent(
                                "BusinessProcess",
                                current_process,
                                current_process,
                                section,
                                conf=0.55,
                            )
                        )
            for row in b.rows:
                activity = cell(row, hm, "statement") or cell(row, hm, "step")
                ctrl = cell(row, hm, "control")
                sys_ = cell(row, hm, "system")
                actor = cell(row, hm, "actor")
                rule = cell(row, hm, "statement") if "rule" in " ".join(headers).lower() else ""
                # Equity: Rule # column
                rule_id = ""
                for i, h in enumerate(headers):
                    if re.search(r"(?i)rule\s*#", h) and i < len(row):
                        rule_id = row[i].strip()
                        if i + 2 < len(row) and not rule:
                            # Rule column often index 2
                            for j, hh in enumerate(headers):
                                if _norm_header_local(hh) == "rule" and j < len(row):
                                    rule = row[j]
                if ctrl and len(ctrl) > 3:
                    cname = ctrl if looks_like_id(ctrl) else f"CTRL-{abs(hash(ctrl)) % 10000:04d}"
                    if not looks_like_id(ctrl):
                        cname = f"Control: {ctrl[:80]}"
                    add(
                        _ent(
                            "Control",
                            cname[:120],
                            ctrl,
                            section,
                            conf=0.62,
                            intent=_intent_from_text(ctrl),
                        )
                    )
                if rule_id or (rule and re.search(r"(?i)\brule\b", " ".join(headers))):
                    rid = _normalize_id(rule_id) if rule_id else f"BR-{abs(hash(rule)) % 10000:04d}"
                    body = rule or activity or " | ".join(row)
                    add(
                        _ent(
                            "Rule",
                            rid if looks_like_id(rid) or rule_id else f"Rule: {body[:60]}",
                            body,
                            section,
                            conf=0.68,
                            intent=_intent_from_text(body),
                        )
                    )
                if sys_ and len(sys_) > 2 and sys_.lower() not in {"system", "n/a"}:
                    add(_ent("System", sys_[:80], sys_, section, conf=0.55))
                if actor and len(actor) > 1 and actor.lower() not in {"actor", "rm"}:
                    # allow RM abbreviation
                    aname = "Relationship Manager" if actor.upper() == "RM" else actor
                    add(_ent("Actor", aname[:60], actor, section, conf=0.5))
            continue

        # Actor-only table
        if "actor" in hm and "statement" not in hm and "req_id" not in hm:
            for row in b.rows:
                aname = cell(row, hm, "actor") or (row[0] if row else "")
                role = cell(row, hm, "statement") or (row[1] if len(row) > 1 else "")
                if aname and aname.lower() not in _TABLE_HEADER_JUNK and len(aname) > 2:
                    add(_ent("Actor", aname[:80], role or aname, section, conf=0.6))
            continue

        # System landscape (not API catalogs)
        if (
            "system" in hm
            and ("statement" in hm or len(headers) >= 2)
            and not is_api_table(hm)
            and not is_requirements_table(hm, headers)
            and not is_step_table(hm)
        ):
            for row in b.rows:
                sname = cell(row, hm, "system") or (row[0] if row else "")
                role = cell(row, hm, "statement") or (row[1] if len(row) > 1 else "")
                if sname and len(sname) > 2 and sname.lower() not in _TABLE_HEADER_JUNK:
                    add(_ent("System", sname[:100], role or sname, section, conf=0.65))
            continue

        # Glossary
        if "term" in hm and "definition" in hm:
            for row in b.rows:
                term = cell(row, hm, "term")
                defn = cell(row, hm, "definition")
                if term and defn and term.lower() not in _TABLE_HEADER_JUNK:
                    add(_ent("BankConcept", term[:80], defn, section, conf=0.7))
            continue

        # Unknown table shape → ExtractCandidate (never silent empty)
        if headers and b.rows:
            for row in b.rows[:30]:
                blob = " | ".join(c for c in row if c)
                if len(blob) < 12:
                    continue
                # shall-like cells without req id → RequirementCandidate
                if _OBLIGATION.search(blob) and not looks_like_id(row[0] if row else ""):
                    add(
                        _ent(
                            "RequirementCandidate",
                            f"CAND-{abs(hash(blob)) % 10**6:06d}",
                            blob,
                            section,
                            conf=0.4,
                            intent=_intent_from_text(blob),
                            props={"hitl_required": True, "unsupported_shape": False},
                        )
                    )
                else:
                    add(
                        _ent(
                            "ExtractCandidate",
                            f"TAB-{abs(hash(blob)) % 10**6:06d}",
                            blob,
                            section,
                            conf=0.3,
                            props={
                                "hitl_required": True,
                                "unsupported_shape": True,
                                "headers": headers[:12],
                            },
                        )
                    )

    return {
        "entities": entities,
        "chunks": chunks,
        "rels": [],
        "plugin_id": "structure_schema_intent",
        "source": "structure",
        "quality": {"structure_first": True, "entity_count": len(entities)},
    }


def _norm_junk(s: str) -> bool:
    return (s or "").strip().lower() in _TABLE_HEADER_JUNK


def _norm_header_local(h: str) -> str:
    return re.sub(r"\s+", " ", (h or "").strip().lower())


def draft_from_structure(
    file_path: str | None = None,
    raw_text: str | None = None,
    *,
    prefix: str = "doc",
) -> dict[str, Any]:
    """End-to-end structure → schema/intent draft."""
    struct = extract_structure(file_path, raw_text)
    classified = classify_blocks(struct.get("block_objs") or struct.get("blocks") or [], prefix=prefix)
    # Image OCR paragraphs → RequirementCandidate / ExtractCandidate
    meta = struct.get("meta") or {}
    if meta.get("source") == "image_ocr":
        for b in struct.get("block_objs") or []:
            if getattr(b, "kind", None) != "paragraph":
                continue
            text = (getattr(b, "text", None) or "").strip()
            if len(text) < 20:
                continue
            # Prefer candidate for OCR; promote never from image alone
            etype = "RequirementCandidate" if _OBLIGATION.search(text) else "ExtractCandidate"
            classified.setdefault("entities", []).append(
                _ent(
                    etype,
                    f"IMG-{abs(hash(text)) % 10**6:06d}",
                    text,
                    getattr(b, "section_path", "") or "image",
                    conf=0.35,
                    intent=_intent_from_text(text) if etype == "RequirementCandidate" else None,
                    props={
                        "hitl_required": True,
                        "image_ocr": True,
                        "ocr_provider": meta.get("ocr_provider"),
                        "kind": "candidate",
                    },
                )
            )
        if meta.get("skip_reason"):
            classified.setdefault("quality", {})["skip_reason"] = meta["skip_reason"]
    classified["quality"] = {
        **(classified.get("quality") or {}),
        "families": struct.get("families") or [],
        "structure_stats": struct.get("stats") or {},
        "structure_meta": struct.get("meta") or {},
    }
    classified["_structure"] = {
        "families": struct.get("families"),
        "stats": struct.get("stats"),
        "meta": struct.get("meta"),
        "block_count": len(struct.get("blocks") or []),
    }
    try:
        from kf_ingest.document_corpus import attach_document_corpus

        attach_document_corpus(classified, struct.get("block_objs") or [])
    except Exception:
        pass
    try:
        from kf_ingest.layer_b_extract import maybe_attach_layer_b

        fname = None
        if file_path:
            from pathlib import Path

            fname = Path(file_path).name
        maybe_attach_layer_b(classified, raw_text=raw_text, filename=fname)
    except Exception:
        pass
    return classified
