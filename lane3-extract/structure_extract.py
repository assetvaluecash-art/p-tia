"""Structure-first document extract — ordered blocks + header synonym bind.

Bank-agnostic: tables bind by header roles (req_id, statement, …), not FR-/CO- vocab.
Synonyms load from config/extract/roles.yaml (pack SoR); HEADER_ROLES is fallback.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

# --- Fallback header synonyms (used when YAML pack missing) ---
_FALLBACK_HEADER_ROLES: dict[str, frozenset[str]] = {
    "req_id": frozenset(
        {
            "fr id",
            "req id",
            "requirement id",
            "id",
            "req",
            "rule #",
            "rule#",
            "rule id",
            "br id",
        }
    ),
    "statement": frozenset(
        {
            "requirement",
            "detailed description",
            "description",
            "activity",
            "rule",
            "notes",
            "scenario description",
            "title",
            "operation description",
            "process flow",
        }
    ),
    "priority": frozenset({"priority", "test priority", "test priority "}),
    "system": frozenset(
        {
            "system / swift",
            "system / data source",
            "system",
            "owning system",
            "end point",
            "api url",
            "platform",
            "product",
        }
    ),
    "path": frozenset({"path", "url", "endpoint", "end point", "api url"}),
    "actor": frozenset(
        {
            "actor",
            "as a…",
            "as a...",
            "as a",
            "role",
            "department",
            "primary actor",
        }
    ),
    "control": frozenset(
        {
            "controls",
            "control",
            "control type",
            "control/rule ids",
            "control ids",
        }
    ),
    "step": frozenset({"step", "#", "i/o", "process flow", "si.no", "s.no", "s.no."}),
    "method": frozenset({"method", "metho d", "http method"}),
    "op_id": frozenset({"operation id", "operation", "op id"}),
    "test_id": frozenset({"test case id", "testcase id", "tc id", "test id", "scenario id"}),
    "defect_id": frozenset({"defect id", "defect  id", "bug id", "incident id", "inc id"}),
    "function": frozenset({"function", "sub function", "sub-function", "module / feature", "module"}),
    "process_name": frozenset({"process", "primary process", "business process", "use case name"}),
    "action": frozenset({"action", "status"}),
    "term": frozenset({"term", "glossary"}),
    "definition": frozenset({"definition", "business context"}),
}


def _header_roles() -> dict[str, frozenset[str]]:
    try:
        from kf_ingest.extract_packs import role_synonym_index

        packed = role_synonym_index()
        if packed:
            # Merge pack over fallback so new synonyms win, old roles remain
            out = {k: set(v) for k, v in _FALLBACK_HEADER_ROLES.items()}
            for role, syns in packed.items():
                out.setdefault(role, set()).update(syns)
            return {k: frozenset(v) for k, v in out.items()}
    except Exception:
        pass
    return _FALLBACK_HEADER_ROLES


# Public alias — tests and callers may still import HEADER_ROLES
HEADER_ROLES = _FALLBACK_HEADER_ROLES

_ALM_ID = re.compile(r"^[A-Z][A-Z0-9]{0,10}[-_ ]?\d+[\w.-]*$", re.I)
_HEADING_RULE = re.compile(
    r"(?i)^(BR|CTRL|RULE|RN)[-_][A-Z0-9]+(?:[-_]\d+)+|^BR[-_]?\d+"
)
_OBLIGATION = re.compile(r"(?i)\b(shall|must|should|required to|is required)\b")
_PROCESS_HEAD = re.compile(
    r"(?i)\b(process|workflow|onboarding|issuance|presentation|dispute|"
    r"payments?|transactions?|underwriting|activation)\b"
)


@dataclass
class DocumentBlock:
    kind: str  # heading | paragraph | table | list
    text: str = ""
    level: int = 0
    section_path: str = ""
    headers: list[str] = field(default_factory=list)
    rows: list[list[str]] = field(default_factory=list)
    header_map: dict[str, int] = field(default_factory=dict)
    meta: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "text": self.text,
            "level": self.level,
            "section_path": self.section_path,
            "headers": self.headers,
            "rows": self.rows,
            "header_map": self.header_map,
            "meta": self.meta,
        }


def _norm_header(h: str) -> str:
    return re.sub(r"\s+", " ", (h or "").strip().lower())


def map_headers(
    headers: list[str],
    *,
    sample_rows: list[list[str]] | None = None,
    induce: bool = True,
) -> dict[str, int]:
    """Map synonym headers → column index (first wins per role). Uses YAML pack + induction."""
    roles = _header_roles()
    out: dict[str, int] = {}
    for i, raw in enumerate(headers):
        h = _norm_header(raw)
        if not h:
            continue
        for role, syns in roles.items():
            if role in out:
                continue
            # Don't bind "requirement id" as statement (startswith "requirement ")
            if role == "statement" and (h in roles.get("req_id", frozenset()) or h.endswith(" id")):
                continue
            if h in syns or any(h == s or h.startswith(s + " ") for s in syns):
                out[role] = i
    # Disambiguate: FR ID | Requirement | Detailed Description
    if "statement" not in out and "req_id" in out:
        for i, raw in enumerate(headers):
            if i == out["req_id"]:
                continue
            h = _norm_header(raw)
            if h in {"requirement", "detailed description", "description", "notes"}:
                out["statement"] = i
                if _norm_header(headers[out["req_id"]]) in {"requirement"} and out["req_id"] != 0:
                    if _norm_header(headers[0]) in roles.get("req_id", frozenset()) or "id" in _norm_header(
                        headers[0]
                    ):
                        out["req_id"] = 0
                break
    for i, raw in enumerate(headers):
        h = _norm_header(raw)
        if h in {"fr id", "req id", "requirement id"} and "req_id" not in out:
            out["req_id"] = i
        if h == "requirement" and "statement" not in out and out.get("req_id") != i:
            out["statement"] = i
    # path ↔ system alias for API Url / End Point columns
    if "path" in out and "system" not in out:
        out["system"] = out["path"]
    if induce and sample_rows:
        try:
            from kf_ingest.extract_packs import induce_header_roles

            out = induce_header_roles(headers, sample_rows=sample_rows, base_map=out)
        except Exception:
            pass
    return out


def is_requirements_table(header_map: dict[str, int], headers: list[str] | None = None) -> bool:
    if "req_id" in header_map and ("statement" in header_map or len(header_map) >= 2):
        return True
    joined = " ".join(_norm_header(h) for h in (headers or []))
    return "req id" in joined or "fr id" in joined or (
        "requirement" in joined and "id" in joined
    )


def is_step_table(header_map: dict[str, int]) -> bool:
    if "method" in header_map and ("op_id" in header_map or "path" in header_map):
        return False  # API catalog, not SOP steps
    return "step" in header_map and (
        "statement" in header_map or "control" in header_map or "system" in header_map
    )


def is_api_table(header_map: dict[str, int]) -> bool:
    return "method" in header_map and (
        "op_id" in header_map or "statement" in header_map or "path" in header_map or "system" in header_map
    )


def is_qe_table(header_map: dict[str, int]) -> bool:
    return "test_id" in header_map or "defect_id" in header_map


def is_quarantine_table(header_map: dict[str, int], headers: list[str] | None = None, *, filename: str = "") -> bool:
    """Factsheet / legacy mapping sheets — candidates only, never api_catalog."""
    try:
        from kf_ingest.extract_packs import is_quarantine_document

        q, _ = is_quarantine_document(filename=filename, headers=headers or [])
        if q:
            return True
    except Exception:
        pass
    joined = " ".join(_norm_header(h) for h in (headers or []))
    if "covered y/n" in joined or "status - ui" in joined or "expected no.of api" in joined:
        return True
    if "sub function" in joined and "relationship" in joined:
        return True
    return False


def cell(row: list[str], header_map: dict[str, int], role: str) -> str:
    i = header_map.get(role)
    if i is None or i >= len(row):
        return ""
    return (row[i] or "").strip()


def looks_like_id(value: str) -> bool:
    v = (value or "").strip()
    if not v or len(v) > 64:
        return False
    return bool(_ALM_ID.match(v.replace(" ", "-")))


def detect_families(blocks: list[DocumentBlock], *, filename: str = "") -> list[str]:
    """Return family tags present in the document (A–N style)."""
    found: set[str] = set()
    try:
        from kf_ingest.extract_packs import is_quarantine_document

        q, fam = is_quarantine_document(
            filename=filename,
            headers=[h for b in blocks for h in (b.headers or [])],
            sheet_names=[str((b.meta or {}).get("sheet") or "") for b in blocks],
        )
        if q:
            found.add(fam or "quarantine")
            found.add("quarantine")
    except Exception:
        pass
    for b in blocks:
        if b.kind == "heading" and _HEADING_RULE.search(b.text.strip().split("—")[0].split("-", 1)[0] + "-" + b.text):
            if re.search(r"(?i)\bBR[-_][A-Z0-9]+", b.text) or re.search(r"(?i)^BR[-_]?\d+", b.text):
                found.add("heading_rules")
        if b.kind == "heading" and re.search(r"(?i)\bBR-OBF-|\bBR[-_][A-Z]{2,}", b.text):
            found.add("heading_rules")
        if b.kind != "table":
            continue
        hm = b.header_map or map_headers(b.headers, sample_rows=b.rows)
        if is_quarantine_table(hm, b.headers, filename=filename):
            found.add("quarantine")
            continue
        if is_api_table(hm):
            found.add("api_operation_catalog")
        if is_qe_table(hm):
            if "defect_id" in hm:
                found.add("defect_tabular")
            if "test_id" in hm:
                found.add("qe_tabular")
        if is_step_table(hm):
            found.add("step_control_tables")
        if is_requirements_table(hm, b.headers) and not is_qe_table(hm):
            # peek first data row for FR vs local prefix
            sample = ""
            for row in b.rows[:5]:
                sample = cell(row, hm, "req_id") or (row[0] if row else "")
                if sample:
                    break
            if re.match(r"(?i)^(FR|REQ|NFR)[-_]?\d", sample):
                found.add("brd_fr_table")
            else:
                found.add("brd_local_prefix_table")
        if any(_norm_header(h) in {"as a…", "as a...", "as a"} for h in b.headers):
            found.add("user_story_tables")
        if "term" in hm and "definition" in hm:
            found.add("glossary")
        # GraphDB Inputs mapping pack sheets
        joined = " ".join(_norm_header(h) for h in b.headers)
        sheet = str((b.meta or {}).get("sheet") or b.text or "").lower()
        if "relationship" in joined and "function" in joined:
            found.add("graphdb_mapping_pack")
            found.add("quarantine")
        if "mapping" in sheet and ("tc" in sheet or "defect" in sheet or "inc" in sheet):
            found.add("graphdb_mapping_pack")
            found.add("quarantine")
    # user story from US- heading tables (title in header cell)
    for b in blocks:
        if b.kind == "table" and b.headers:
            h0 = b.headers[0]
            if re.match(r"(?i)^US[-_]?\d+", h0.strip()):
                found.add("user_story_tables")
    if not found and any(b.kind == "paragraph" and len(b.text) > 400 for b in blocks):
        found.add("prose_process")
    return sorted(found)


_NUM_HEAD = re.compile(r"^((?:\d{1,2}(?:\.\d{1,3})*\.?)|(?:[A-Z]\.)|(?:[IVXLC]{1,5}\.))\s+(\S.{1,110})$")
_MINOR_WORDS = frozenset(
    "a an and as at by for from in into of on or the to via vs with without per over under not is are".split()
)


_PATHLIKE = re.compile(r"(?:^|\s)[\w.~-]*[/\\][\w./\\-]+|\.\w{2,5}$|^\S+_\S+$")


def not_heading_text(s: str) -> bool:
    """Paths, file names and ``Key: v  Key: v`` metadata lines are never headings."""
    return bool(_PATHLIKE.search(s)) or s.count(":") >= 2


def heading_level_for_line(line: str, next_line: str = "") -> int:
    """Layout-only heading guess for one plain-text line. 0 means body text.

    Uses numbering, capitalisation, length and the following line — no vocabulary,
    so it behaves the same for any industry's documents.
    """
    s = (line or "").strip()
    if len(s) < 3 or len(s) > 120 or "|" in s or "\t" in s or not_heading_text(s):
        return 0
    words = s.split()
    if len(words) > 14:
        return 0
    letters = [c for c in s if c.isalpha()]
    if len(letters) < 3 or len(letters) < 0.5 * len(s.replace(" ", "")):
        return 0
    m = _NUM_HEAD.match(s)
    if m:
        body = m.group(2).strip()
        if body.endswith((".", ";", ",")) or not body[0].isupper():
            return 0
        lead = m.group(1).rstrip(".")
        return lead.count(".") + 1 if lead[0].isdigit() else 1
    if s.endswith((".", ",", ";", "!")) or s[0].islower() or re.search(r"[=<>{}\[\]@#$%^*]", s):
        return 0
    if s.endswith(":") and len(words) <= 6:
        return 3
    upper = sum(1 for c in letters if c.isupper())
    nxt = (next_line or "").strip()
    if upper / len(letters) > 0.85 and len(words) <= 10 and len(letters) >= 4:
        return 2
    if s.endswith("?"):
        return 3 if len(words) <= 10 and len(nxt) >= 40 else 0
    significant = [w for w in words if w[0].isalpha() and w.lower() not in _MINOR_WORDS]
    if (
        significant
        and len(words) <= 10
        and all(w[0].isupper() for w in significant)
        and len(nxt) >= max(40, int(1.5 * len(s)))
    ):
        return 3
    return 0


class _SectionTrail:
    """Heading stack → ``source/H1 > H2`` section paths."""

    def __init__(self, source: str) -> None:
        self.source = source
        self.stack: list[tuple[int, str]] = []

    def push(self, level: int, title: str) -> str:
        level = max(1, int(level or 1))
        while self.stack and self.stack[-1][0] >= level:
            self.stack.pop()
        self.stack.append((level, " ".join(title.split())[:80]))
        return self.path

    @property
    def path(self) -> str:
        if not self.stack:
            return self.source
        return f"{self.source}/{' > '.join(t for _, t in self.stack)}"[:300]


def blocks_from_plain_text(text: str, *, source: str = "plain") -> list[DocumentBlock]:
    """Parse markdown-ish / pipe-table plain text into ordered blocks."""
    blocks: list[DocumentBlock] = []
    trail = _SectionTrail(source)
    section = source
    lines = (text or "").splitlines()

    def next_text(j: int) -> str:
        for k in range(j + 1, min(j + 4, len(lines))):
            if lines[k].strip():
                return lines[k]
        return ""

    i = 0
    while i < len(lines):
        ln = lines[i].rstrip()
        stripped = ln.strip()
        if not stripped:
            i += 1
            continue
        # markdown heading
        hm = re.match(r"^(#{1,6})\s+(.+)$", stripped)
        if hm:
            level = len(hm.group(1))
            title = hm.group(2).strip()
            section = trail.push(level, title)
            blocks.append(DocumentBlock(kind="heading", text=title, level=level, section_path=section))
            i += 1
            continue
        level = heading_level_for_line(stripped, next_text(i))
        if level:
            title = stripped.rstrip(":").strip()
            section = trail.push(level, title)
            blocks.append(DocumentBlock(kind="heading", text=title, level=level, section_path=section))
            i += 1
            continue
        # pipe table cluster (allow optional leading # on header row)
        if "|" in stripped:
            table_lines = []
            while i < len(lines) and "|" in lines[i]:
                raw = lines[i].strip()
                if raw.startswith("#"):
                    raw = raw.lstrip("#").strip()
                table_lines.append(raw)
                i += 1
            headers, rows = _parse_pipe_table(table_lines)
            if headers:
                hm = map_headers(headers)
                blocks.append(
                    DocumentBlock(
                        kind="table",
                        text="",
                        section_path=section,
                        headers=headers,
                        rows=rows,
                        header_map=hm,
                    )
                )
            continue
        # heading-rule line without #
        if re.match(r"(?i)^(BR|CTRL)[-_][\w.-]+\s*[—\-–:]", stripped):
            blocks.append(DocumentBlock(kind="heading", text=stripped, level=3, section_path=section))
            i += 1
            continue
        blocks.append(DocumentBlock(kind="paragraph", text=stripped, section_path=section))
        i += 1
    return blocks


def _parse_pipe_table(lines: list[str]) -> tuple[list[str], list[list[str]]]:
    if not lines:
        return [], []
    def split_row(s: str) -> list[str]:
        parts = [c.strip() for c in s.strip().strip("|").split("|")]
        return parts

    headers = split_row(lines[0])
    rows: list[list[str]] = []
    for ln in lines[1:]:
        if re.match(r"^[\s|:-]+$", ln):
            continue
        row = split_row(ln)
        if any(c for c in row):
            # pad
            while len(row) < len(headers):
                row.append("")
            rows.append(row[: max(len(headers), len(row))])
    return headers, rows


def _docx_heading_level(para: Any, text: str, next_text: str) -> int:
    """Heading level from style name, outline level, all-bold short runs, then layout."""
    style = (para.style.name if para.style is not None else "") or ""
    if style.startswith(("Heading", "Title", "Subtitle")) or style.lower().startswith(("heading", "title")):
        m = re.search(r"(\d+)", style)
        return int(m.group(1)) if m else 1
    try:
        ppr = para._p.pPr
        outline = ppr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}outlineLvl") if ppr is not None else None
        if outline is not None:
            val = outline.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val")
            if val is not None and str(val).isdigit() and int(val) < 9:
                return int(val) + 1
    except Exception:
        pass
    if (
        len(text) <= 120
        and len(text.split()) <= 14
        and not text.endswith((".", ",", ";"))
        and not not_heading_text(text)
    ):
        runs = [r for r in para.runs if (r.text or "").strip()]
        if runs and all(bool(r.bold) for r in runs):
            return 2
    return heading_level_for_line(text, next_text)


def blocks_from_docx(path: Path | str) -> list[DocumentBlock]:
    """Ordered DOCX body: walk document XML order (paragraphs and tables interleaved)."""
    path = Path(path)
    try:
        import docx  # type: ignore
        from docx.document import Document as DocClass
        from docx.oxml.ns import qn
        from docx.table import Table
        from docx.text.paragraph import Paragraph
    except ImportError:
        return blocks_from_plain_text(path.read_text(encoding="utf-8", errors="replace"))

    document = docx.Document(str(path))
    blocks: list[DocumentBlock] = []
    trail = _SectionTrail(path.stem)
    section = path.stem
    body = document.element.body
    children = list(body.iterchildren())
    para_texts: dict[int, str] = {}
    for idx, child in enumerate(children):
        if child.tag == qn("w:p"):
            para_texts[idx] = (Paragraph(child, document).text or "").strip()

    def following_text(idx: int) -> str:
        for k in range(idx + 1, min(idx + 4, len(children))):
            t = para_texts.get(k, "")
            if t:
                return t
        return ""

    for idx, child in enumerate(children):
        if child.tag == qn("w:p"):
            para = Paragraph(child, document)
            text = para_texts.get(idx, "")
            if not text:
                continue
            level = _docx_heading_level(para, text, following_text(idx))
            if level:
                section = trail.push(level, text)
                blocks.append(DocumentBlock(kind="heading", text=text, level=level, section_path=section))
            else:
                blocks.append(DocumentBlock(kind="paragraph", text=text, section_path=section))
        elif child.tag == qn("w:tbl"):
            table = Table(child, document)
            headers: list[str] = []
            rows: list[list[str]] = []
            for ri, row in enumerate(table.rows):
                cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                # dedupe merged-cell repeats
                deduped: list[str] = []
                for c in cells:
                    if deduped and deduped[-1] == c:
                        continue
                    deduped.append(c)
                cells = deduped
                if ri == 0:
                    headers = cells
                else:
                    if any(cells):
                        rows.append(cells)
            if not headers and rows:
                headers = rows[0]
                rows = rows[1:]
            hm = map_headers(headers)
            blocks.append(
                DocumentBlock(
                    kind="table",
                    section_path=section,
                    headers=headers,
                    rows=rows,
                    header_map=hm,
                )
            )
    return blocks


def blocks_from_xlsx(path: Path | str) -> list[DocumentBlock]:
    path = Path(path)
    # Prefer zip/XML — openpyxl+numpy can SIGSEGV on some macOS envs
    try:
        from kf_ingest.text_extract import xlsx_all_sheet_rows

        blocks = []
        for name, rows in xlsx_all_sheet_rows(str(path)):
            if not rows:
                continue
            headers = list(rows[0].keys())
            data = [[r.get(h, "") for h in headers] for r in rows]
            hm = map_headers(headers)
            blocks.append(
                DocumentBlock(
                    kind="table",
                    text=name,
                    section_path=f"{path.stem}/{name}",
                    headers=headers,
                    rows=data,
                    header_map=hm,
                    meta={"sheet": name},
                )
            )
        if blocks:
            return blocks
    except Exception:
        pass
    try:
        import openpyxl

        wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
        blocks: list[DocumentBlock] = []
        for name in wb.sheetnames:
            ws = wb[name]
            rows_raw: list[list[str]] = []
            for row in ws.iter_rows(values_only=True):
                cells = ["" if c is None else str(c).strip() for c in row]
                if any(cells):
                    rows_raw.append(cells)
                if len(rows_raw) > 8000:
                    break
            if not rows_raw:
                continue
            headers = rows_raw[0]
            data = rows_raw[1:]
            hm = map_headers(headers)
            blocks.append(
                DocumentBlock(
                    kind="table",
                    text=name,
                    section_path=f"{path.stem}/{name}",
                    headers=headers,
                    rows=data,
                    header_map=hm,
                    meta={"sheet": name},
                )
            )
        wb.close()
        return blocks
    except Exception:
        return []


def _pdf_page_text_with_headings(page: Any) -> str:
    """Page text where lines set in a larger or all-bold font become markdown headings.

    Falls back to plain ``extract_text`` when the font visitor is unavailable.
    """
    segs: list[tuple[str, float, bool]] = []

    def visit(text: str, cm: Any, tm: Any, font_dict: Any, font_size: Any) -> None:
        if not text:
            return
        try:
            scale = abs(float(tm[3])) or abs(float(tm[0])) or 1.0
            cm_scale = abs(float(cm[3])) or 1.0
            size = float(font_size or 0) * scale * cm_scale
        except Exception:
            size = 0.0
        base = ""
        try:
            base = str((font_dict or {}).get("/BaseFont") or "")
        except Exception:
            pass
        segs.append((text, size, bool(re.search(r"(?i)bold|black|heavy|semibold", base))))

    try:
        page.extract_text(visitor_text=visit)
    except Exception:
        segs = []
    if not segs:
        try:
            return page.extract_text() or ""
        except Exception:
            return ""
    lines: list[tuple[str, float, bool]] = []
    buf: list[tuple[str, float, bool]] = []

    def close() -> None:
        txt = "".join(t for t, _, _ in buf).strip()
        if txt:
            weighted = [(len(t.strip()), sz, b) for t, sz, b in buf if t.strip()]
            total = sum(n for n, _, _ in weighted) or 1
            size = max((sz for n, sz, _ in weighted), default=0.0)
            bold = sum(n for n, _, b in weighted if b) / total > 0.9
            lines.append((txt, size, bold))
        buf.clear()

    for text, size, bold in segs:
        pieces = text.split("\n")
        for k, piece in enumerate(pieces):
            if k:
                close()
            if piece:
                buf.append((piece, size, bold))
    close()
    sizes = sorted(sz for t, sz, _ in lines for _ in range(min(len(t), 200)) if sz > 0)
    body = sizes[len(sizes) // 2] if sizes else 0.0
    out: list[str] = []
    for txt, size, bold in lines:
        short = (
            len(txt) <= 120
            and len(txt.split()) <= 14
            and not txt.endswith((".", ",", ";"))
            and not not_heading_text(txt)
        )
        if short and body and size >= body * 1.35:
            out.append(f"# {txt}")
        elif short and body and size >= body * 1.12:
            out.append(f"## {txt}")
        elif short and bold and len(txt.split()) >= 1 and any(c.isalpha() for c in txt):
            out.append(f"### {txt}")
        else:
            out.append(txt)
    return "\n".join(out)


def blocks_from_pdf(path: Path | str) -> tuple[list[DocumentBlock], dict[str, Any]]:
    path = Path(path)
    meta: dict[str, Any] = {"sparse": False, "chars": 0}
    try:
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        parts: list[str] = []
        for page in reader.pages:
            parts.append(_pdf_page_text_with_headings(page))
        text = "\n".join(parts)
        meta["font_headings"] = text.count("\n## ") + text.count("\n# ") + text.startswith(("# ", "## "))
    except Exception as exc:
        meta["error"] = str(exc)[:200]
        text = ""
    meta["chars"] = len(text.strip())
    meta["sparse"] = meta["chars"] < 200
    # Native layer too thin (Temenos process diagrams) — OCR before giving up
    if meta["sparse"]:
        try:
            from kf_ingest.text_extract import ocr_extract

            ocr = ocr_extract(path)
            ocr_text = (ocr.get("text") or "").strip()
            if ocr_text:
                meta["ocr_used"] = bool(ocr.get("ocr_used"))
                meta["ocr_provider"] = ocr.get("provider")
                meta["ocr_chars"] = len(ocr_text)
                if len(ocr_text) > meta["chars"]:
                    text = ocr_text
                    meta["chars"] = len(ocr_text)
                    meta["sparse"] = meta["chars"] < 200
                    meta["ocr_ok"] = not meta["sparse"]
        except Exception as exc:
            meta["ocr_error"] = str(exc)[:200]
    blocks = blocks_from_plain_text(text, source=path.stem) if text.strip() else []
    if meta["sparse"]:
        # Title-only process hint from filename
        blocks.insert(
            0,
            DocumentBlock(
                kind="heading",
                text=path.stem,
                level=1,
                section_path=path.stem,
                meta={"sparse_pdf": True},
            )
        )
    return blocks, meta


def extract_structure(file_path: str | Path | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """Unified structure extract for L1/L2/L3."""
    path = Path(file_path) if file_path else None
    meta: dict[str, Any] = {}
    blocks: list[DocumentBlock] = []
    if path and path.is_file():
        suf = path.suffix.lower()
        if suf in {".docx"}:
            blocks = blocks_from_docx(path)
        elif suf in {".xlsx", ".xlsm"}:
            blocks = blocks_from_xlsx(path)
        elif suf == ".pdf":
            blocks, meta = blocks_from_pdf(path)
        elif suf in {".md", ".txt", ".csv"}:
            text = path.read_text(encoding="utf-8", errors="replace")
            if suf == ".csv":
                # treat as single pipe table
                lines = text.splitlines()
                if lines:
                    headers = [c.strip() for c in lines[0].split(",")]
                    rows = [[c.strip() for c in ln.split(",")] for ln in lines[1:] if ln.strip()]
                    hm = map_headers(headers, sample_rows=rows)
                    blocks = [
                        DocumentBlock(
                            kind="table",
                            section_path=path.stem,
                            headers=headers,
                            rows=rows,
                            header_map=hm,
                        )
                    ]
            else:
                blocks = blocks_from_plain_text(text, source=path.stem)
        elif suf in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".tif", ".tiff"}:
            from kf_ingest.diagram_flow_extract import blocks_from_image

            blocks, meta = blocks_from_image(path)
        else:
            blocks = blocks_from_plain_text(
                path.read_text(encoding="utf-8", errors="replace"), source=path.stem
            )
    elif raw_text:
        blocks = blocks_from_plain_text(raw_text, source="raw")
    # Re-bind tables with induction once rows are known
    fname = path.name if path else ""
    for b in blocks:
        if b.kind == "table" and b.headers:
            b.header_map = map_headers(b.headers, sample_rows=b.rows, induce=True)
    families = detect_families(blocks, filename=fname)
    # structural counters for gates
    table_rows = 0
    req_like_rows = 0
    obligation_lines = 0
    process_headings = 0
    for b in blocks:
        if b.kind == "heading" and _PROCESS_HEAD.search(b.text):
            process_headings += 1
        if b.kind == "paragraph" and _OBLIGATION.search(b.text):
            obligation_lines += 1
        if b.kind == "heading" and _OBLIGATION.search(b.text):
            obligation_lines += 1
        if b.kind != "table":
            continue
        hm = b.header_map or map_headers(b.headers, sample_rows=b.rows)
        table_rows += len(b.rows)
        if is_quarantine_table(hm, b.headers, filename=fname):
            continue
        if is_requirements_table(hm, b.headers) or is_step_table(hm) or is_api_table(hm) or is_qe_table(hm):
            req_like_rows += len(b.rows)
        for row in b.rows:
            blob = " ".join(row)
            if _OBLIGATION.search(blob):
                obligation_lines += 1
    return {
        "blocks": [b.to_dict() for b in blocks],
        "block_objs": blocks,
        "families": families,
        "meta": meta,
        "stats": {
            "block_count": len(blocks),
            "table_rows": table_rows,
            "bound_table_rows": req_like_rows,
            "obligation_lines": obligation_lines,
            "process_headings": process_headings,
            "sparse_pdf": bool(meta.get("sparse")),
            "chars": int(meta.get("chars") or 0),
            "ocr_ok": bool(meta.get("ocr_ok")),
            "ocr_used": bool(meta.get("ocr_used")),
        },
    }
