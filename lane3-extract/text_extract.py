"""Binary/text extractors for L1/L2 — docx, pdf, xlsx, pptx, OCR, vision.

OCR: scanned / diagram PDFs and images use ``ocr_extract`` when the native text
layer is empty OR too sparse (ADO / KF-Release ``min_native_chars`` pattern).
Providers (in order): Apple Vision via ``ocrmac`` (macOS), then ``pytesseract``.
PDF page render prefers ``pypdfium2`` (no poppler), then ``pdf2image``.
"""
from __future__ import annotations

import os
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any


def _min_native_chars() -> int:
    try:
        return max(0, int(os.environ.get("KF_OCR_MIN_NATIVE_CHARS") or "80"))
    except ValueError:
        return 80


def _diagram_max_native_chars() -> int:
    try:
        return max(0, int(os.environ.get("KF_OCR_DIAGRAM_MAX_NATIVE_CHARS") or "500"))
    except ValueError:
        return 500


def _max_ocr_pages() -> int:
    try:
        return max(1, int(os.environ.get("KF_OCR_MAX_PAGES") or "20"))
    except ValueError:
        return 20


def needs_ocr(native_text: str, *, path: Path | None = None) -> bool:
    """True when native extract is too thin for Lane 2 (ADO/Release pattern)."""
    text = (native_text or "").strip()
    n = len(text)
    if path and path.suffix.lower() in {
        ".png",
        ".jpg",
        ".jpeg",
        ".tif",
        ".tiff",
        ".webp",
        ".gif",
        ".bmp",
    }:
        return True
    if n < _min_native_chars():
        return True
    if path and path.suffix.lower() == ".pdf" and n < _diagram_max_native_chars():
        # Cover/process-diagram PDFs often have a short title block but no REQ body.
        if not re.search(r"(?i)\b(REQ|FR|NFR|R-\d+|shall|must|requirement)\b", text):
            return True
    return False


def read_text_any(file_path: str | None, raw_text: str | None = None) -> str:
    """Return plain text. Prefer ``read_text_with_meta`` when OCR flags are needed."""
    return read_text_with_meta(file_path, raw_text)["text"]


def read_text_with_meta(file_path: str | None, raw_text: str | None = None) -> dict[str, Any]:
    """Extract text plus metadata (``ocr_used``, ``text_layer_empty``, ``ieMethod``)."""
    meta: dict[str, Any] = {
        "text": "",
        "ocr_used": False,
        "text_layer_empty": False,
        "ieMethod": "text",
        "vision_used": False,
    }
    if raw_text:
        meta["text"] = raw_text
        return _finalize_extract_meta(meta)
    path = Path(file_path or "")
    if not path.is_file():
        return meta
    suf = path.suffix.lower()
    if suf in {".docx"}:
        text, emb = _docx_with_images(path)
        meta["text"] = text
        if emb.get("ocr_used"):
            meta["ocr_used"] = True
            meta["ieMethod"] = "ocr"
            meta["ocr_note"] = emb.get("ocr_note")
            meta["ocr_provider"] = emb.get("ocr_provider")
        if emb.get("vision_used"):
            meta["vision_used"] = True
            meta["vision_note"] = emb.get("vision_note")
        if emb.get("emf_converted"):
            meta["emf_converted"] = emb.get("emf_converted")
            meta["emf_note"] = emb.get("emf_note")
        return _finalize_extract_meta(meta)
    if suf in {".pptx"}:
        meta["text"] = _pptx(path)
        meta["ieMethod"] = "text"
        return _finalize_extract_meta(meta)
    if suf in {".pdf"}:
        text = _pdf(path)
        if needs_ocr(text, path=path):
            meta["text_layer_empty"] = not bool((text or "").strip())
            ocr = ocr_extract(path)
            ocr_text = (ocr.get("text") or "").strip()
            meta["ocr_used"] = bool(ocr.get("ocr_used"))
            meta["ieMethod"] = "ocr" if meta["ocr_used"] else "text"
            meta["ocr_provider"] = ocr.get("provider")
            meta["ocr_note"] = ocr.get("note")
            meta["ocr_pages"] = ocr.get("pages") or 0
            if ocr_text and text.strip() and text.strip() not in ocr_text:
                meta["text"] = text.strip() + "\n\n" + ocr_text
            elif ocr_text:
                meta["text"] = ocr_text
            else:
                meta["text"] = text
        else:
            meta["text"] = text
        return _finalize_extract_meta(meta)
    if suf in {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp", ".gif"}:
        meta["text_layer_empty"] = True
        ocr = ocr_extract(path)
        ocr_text = ocr.get("text") or ""
        meta["ocr_used"] = bool(ocr.get("ocr_used"))
        meta["ocr_provider"] = ocr.get("provider")
        meta["ocr_note"] = ocr.get("note")
        meta["ieMethod"] = "ocr"
        try:
            from kf_ingest.vision_ie import vision_caption

            vis = vision_caption(str(path), ocr_text=ocr_text)
        except Exception as exc:
            vis = {
                "vision_used": False,
                "vision_description": "",
                "vision_note": str(exc),
                "provider": "error",
            }
        meta["vision_used"] = bool(vis.get("vision_used"))
        meta["vision_note"] = vis.get("vision_note")
        meta["vision_provider"] = vis.get("provider")
        parts = []
        if ocr_text.strip():
            parts.append(ocr_text.strip())
        if (vis.get("vision_description") or "").strip():
            parts.append("[Vision]\n" + str(vis["vision_description"]).strip())
        title = path.stem.strip() or path.name
        body = "\n\n".join(parts) if parts else f"(no OCR text) Screenshot: {title}"
        meta["text"] = f"# UI Evidence — {title}\n\n{body}"
        return _finalize_extract_meta(meta)
    if suf in {".xlsx", ".xlsm"}:
        meta["text"] = _xlsx_as_text(path)
        return _finalize_extract_meta(meta)
    meta["text"] = path.read_text(encoding="utf-8", errors="replace")
    # CSV/JSON/YAML are already structured — grouping would merge rows into prose.
    if suf in {".csv", ".tsv", ".json", ".yaml", ".yml"}:
        return meta
    return _finalize_extract_meta(meta)


def _finalize_extract_meta(meta: dict[str, Any]) -> dict[str, Any]:
    """Apply structure-aware semantic grouping on extracted text."""
    try:
        from kf_ingest.semantic_grouping import group_plain_text

        grouped = group_plain_text(meta.get("text") or "")
        if grouped.get("enabled") and grouped.get("text"):
            meta["text"] = grouped["text"]
            meta["semantic_grouping"] = {
                "enabled": True,
                "unit_count": grouped.get("unit_count") or 0,
                "max_chars_per_block": grouped.get("max_chars_per_block"),
            }
        else:
            meta["semantic_grouping"] = {"enabled": False}
    except Exception as exc:
        meta["semantic_grouping"] = {"enabled": False, "error": str(exc)[:200]}
    return meta


def ocr_extract(path: Path) -> dict[str, Any]:
    """OCR hook for scanned PDFs / images.

    Prefer Apple Vision (``ocrmac``) on macOS; fall back to ``pytesseract``.
    PDF pages are rendered with ``pypdfium2`` (no poppler) when available.
    """
    suf = path.suffix.lower()
    try:
        if suf == ".pdf":
            text, provider, pages, note = _ocr_pdf(path)
        else:
            text, provider, pages, note = _ocr_image_path(path)
        return {
            "text": text,
            "ocr_used": bool((text or "").strip()),
            "provider": provider,
            "pages": pages,
            "note": note if not (text or "").strip() else None,
        }
    except Exception as exc:
        return {
            "text": "",
            "ocr_used": False,
            "provider": "error",
            "pages": 0,
            "note": str(exc)[:400],
        }


def _ocr_recognize_pil(pil_image: Any) -> tuple[str, str]:
    """Return (text, provider). Tries ocrmac then pytesseract."""
    try:
        from ocrmac import ocrmac  # type: ignore

        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            pil_image.save(tmp_path)
            anns = ocrmac.OCR(str(tmp_path)).recognize()
            texts: list[str] = []
            for a in anns or []:
                if isinstance(a, (list, tuple)) and a:
                    texts.append(str(a[0]))
                elif isinstance(a, dict):
                    texts.append(str(a.get("text") or a.get("recognition") or ""))
                else:
                    texts.append(str(a))
            body = "\n".join(t for t in texts if t and str(t).strip())
            if body.strip():
                return body, "ocrmac+apple_vision"
        finally:
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass
    except Exception:
        pass

    try:
        import pytesseract  # type: ignore

        pytesseract.get_tesseract_version()
        body = pytesseract.image_to_string(pil_image) or ""
        return body, "pytesseract"
    except Exception as exc:
        return "", f"ocr_unavailable:{exc}"


def _ocr_image_path(path: Path) -> tuple[str, str, int, str | None]:
    try:
        from PIL import Image  # type: ignore

        img = Image.open(str(path))
        text, provider = _ocr_recognize_pil(img)
        note = None if text.strip() else (
            "OCR returned empty text"
            if not provider.startswith("ocr_unavailable")
            else provider
        )
        prov = provider.split(":")[0] if provider.startswith("ocr_unavailable") else provider
        return text, prov, 1, note
    except Exception as exc:
        return "", "error", 0, str(exc)[:400]


def _ocr_pdf(path: Path) -> tuple[str, str, int, str | None]:
    rendered = _ocr_pdf_pypdfium2(path)
    if rendered[0].strip():
        return rendered
    pdf2 = _ocr_pdf_pdf2image(path)
    if pdf2[0].strip():
        return pdf2
    if rendered[3]:
        return rendered
    return pdf2


def _ocr_pdf_pypdfium2(path: Path) -> tuple[str, str, int, str | None]:
    try:
        import pypdfium2 as pdfium  # type: ignore
    except ImportError:
        return "", "pypdfium2", 0, "pypdfium2 not installed"

    try:
        pdf = pdfium.PdfDocument(str(path))
        parts: list[str] = []
        provider = "ocrmac+pypdfium2"
        limit = min(len(pdf), _max_ocr_pages())
        scale = float(os.environ.get("KF_OCR_RENDER_SCALE") or "2.5")
        for i in range(limit):
            page = pdf[i]
            pil = page.render(scale=scale).to_pil()
            text, prov = _ocr_recognize_pil(pil)
            provider = f"{prov}+pypdfium2" if prov else provider
            if text.strip():
                parts.append(f"## PDF page {i + 1}\n{text.strip()}")
        body = "\n\n".join(parts)
        note = None if body.strip() else "OCR returned empty text (pypdfium2 render)"
        return body, provider, limit, note
    except Exception as exc:
        return "", "pypdfium2", 0, str(exc)[:400]


def _ocr_pdf_pdf2image(path: Path) -> tuple[str, str, int, str | None]:
    try:
        from pdf2image import convert_from_path  # type: ignore
    except ImportError:
        return "", "pdf2image", 0, "pdf2image not installed (optional; need poppler)"

    try:
        images = convert_from_path(str(path), dpi=200)
    except Exception as exc:
        return "", "pdf2image", 0, f"pdf2image/poppler unavailable: {exc}"

    parts: list[str] = []
    provider = "ocr+pdf2image"
    for i, img in enumerate(images[: _max_ocr_pages()]):
        text, prov = _ocr_recognize_pil(img)
        provider = f"{prov}+pdf2image"
        if text.strip():
            parts.append(f"## PDF page {i + 1}\n{text.strip()}")
    body = "\n\n".join(parts)
    note = None if body.strip() else "OCR returned empty text (pdf2image)"
    return body, provider, min(len(images), _max_ocr_pages()), note


def _docx(path: Path) -> str:
    text, _ = _docx_with_images(path)
    return text


def _docx_with_images(path: Path) -> tuple[str, dict[str, Any]]:
    """DOCX → plain text preserving **document order** (paragraphs interleaved with tables)."""
    flags: dict[str, Any] = {"ocr_used": False, "vision_used": False}
    try:
        import docx  # type: ignore
        from docx.oxml.ns import qn
        from docx.table import Table
        from docx.text.paragraph import Paragraph

        d = docx.Document(str(path))
        parts: list[str] = []
        body = d.element.body
        for child in body.iterchildren():
            if child.tag == qn("w:p"):
                para = Paragraph(child, d)
                text = (para.text or "").strip()
                if text:
                    parts.append(text)
            elif child.tag == qn("w:tbl"):
                table = Table(child, d)
                rows = []
                for row in table.rows:
                    cells = [c.text.strip() for c in row.cells]
                    deduped: list[str] = []
                    for c in cells:
                        if deduped and deduped[-1] == c:
                            continue
                        deduped.append(c)
                    rows.append(deduped)
                if not rows:
                    continue
                for cells in rows:
                    if any(c.strip() for c in cells if c):
                        parts.append(" | ".join(c or "" for c in cells))
        img_blocks = _docx_embedded_image_blocks(path)
        if img_blocks:
            for blk in img_blocks:
                if blk.get("text"):
                    parts.append(blk["text"])
                if blk.get("ocr_used"):
                    flags["ocr_used"] = True
                    flags["ocr_note"] = blk.get("ocr_note")
                    flags["ocr_provider"] = blk.get("ocr_provider")
                if blk.get("vision_used"):
                    flags["vision_used"] = True
                    flags["vision_note"] = blk.get("vision_note")
                if blk.get("emf_converted") is not None:
                    flags["emf_converted"] = int(blk.get("emf_converted") or 0)
                if blk.get("emf_note"):
                    flags["emf_note"] = blk.get("emf_note")
        return "\n".join(parts), flags
    except Exception:
        return path.read_bytes().decode("utf-8", errors="replace"), flags


def _docx_embedded_image_blocks(path: Path, *, limit: int = 8) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    try:
        from kf_ingest.emf_conversion import convert_emf_to_png, emf_enabled, is_emf_or_wmf

        with zipfile.ZipFile(path, "r") as zf:
            media = [n for n in zf.namelist() if n.startswith("word/media/")]
            emf_ok = 0
            emf_notes: list[str] = []
            for i, name in enumerate(media[:limit]):
                raw = zf.read(name)
                work_bytes = raw
                work_suffix = Path(name).suffix or ".bin"
                if emf_enabled() and is_emf_or_wmf(raw, name=name):
                    conv = convert_emf_to_png(raw, name=name)
                    if conv.get("converted") and conv.get("png_bytes"):
                        work_bytes = conv["png_bytes"]
                        work_suffix = ".png"
                        emf_ok += 1
                    else:
                        emf_notes.append(conv.get("note") or f"{name}: convert failed")
                        continue  # cannot OCR EMF bytes
                tmp = path.parent / f".kf_emb_{path.stem}_{i}{work_suffix}"
                try:
                    tmp.write_bytes(work_bytes)
                    ocr = ocr_extract(tmp)
                    ocr_text = (ocr.get("text") or "").strip()
                    try:
                        from kf_ingest.vision_ie import vision_caption

                        vis = vision_caption(str(tmp), ocr_text=ocr_text)
                    except Exception:
                        vis = {"vision_used": False, "vision_description": ""}
                    body_parts = []
                    if ocr_text:
                        body_parts.append(ocr_text)
                    if (vis.get("vision_description") or "").strip():
                        body_parts.append(str(vis["vision_description"]).strip())
                    if not body_parts:
                        continue
                    out.append(
                        {
                            "text": f"[Embedded image {i + 1}]\n" + "\n".join(body_parts),
                            "ocr_used": bool(ocr.get("ocr_used")),
                            "ocr_note": ocr.get("note"),
                            "ocr_provider": ocr.get("provider"),
                            "vision_used": bool(vis.get("vision_used")),
                            "vision_note": vis.get("vision_note"),
                        }
                    )
                finally:
                    try:
                        tmp.unlink(missing_ok=True)
                    except Exception:
                        pass
            if emf_ok or emf_notes:
                # Stash on first block or synthetic flag via caller flags
                if out:
                    out[0]["emf_converted"] = emf_ok
                    if emf_notes:
                        out[0]["emf_note"] = "; ".join(emf_notes[:3])
                elif emf_notes:
                    out.append(
                        {
                            "text": "",
                            "ocr_used": False,
                            "emf_converted": 0,
                            "emf_note": "; ".join(emf_notes[:3]),
                        }
                    )
    except Exception:
        return out
    return out


def _pptx(path: Path) -> str:
    try:
        from pptx import Presentation  # type: ignore

        prs = Presentation(str(path))
        parts: list[str] = []
        for idx, slide in enumerate(prs.slides, start=1):
            slide_bits: list[str] = []
            for shape in slide.shapes:
                if hasattr(shape, "text") and (shape.text or "").strip():
                    slide_bits.append(shape.text.strip())
            if slide_bits:
                parts.append(f"## Slide {idx}\n" + "\n".join(slide_bits))
        return "\n\n".join(parts)
    except Exception as exc:
        return f"(pptx extract unavailable: {exc})"


def _pdf(path: Path) -> str:
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(str(path))
        parts = []
        for page in reader.pages:
            t = page.extract_text() or ""
            if t.strip():
                parts.append(t)
        return "\n".join(parts)
    except Exception:
        return path.read_bytes().decode("utf-8", errors="replace")


def _xlsx_as_text(path: Path) -> str:
    try:
        from openpyxl import load_workbook

        wb = load_workbook(path, data_only=True, read_only=True)
        lines: list[str] = []
        for ws in wb.worksheets:
            lines.append(f"## Sheet: {ws.title}")
            rows = list(ws.iter_rows(values_only=True))
            if not rows:
                continue
            headers = [str(h or "").strip() for h in rows[0]]
            for row in rows[1:]:
                cells = []
                for h, v in zip(headers, row):
                    if v is None or str(v).strip() == "":
                        continue
                    cells.append(f"{h}: {v}" if h else str(v))
                if cells:
                    lines.append("; ".join(cells))
        return "\n".join(lines)
    except Exception:
        return ""


def _clean_xlsx_cell(value: object) -> str:
    """Normalize Excel cells that carry JSON-export quoting (e.g. '\"PUT\",')."""
    if value is None:
        return ""
    s = str(value).strip()
    for _ in range(2):
        if s.endswith(","):
            s = s[:-1].rstrip()
        if len(s) >= 2 and s[0] == s[-1] and s[0] in {'"', "'"}:
            s = s[1:-1].strip()
        else:
            break
    return s.strip()


def xlsx_rows(file_path: str) -> list[dict[str, str]]:
    """Return list of row dicts from first sheet (trimmed to real headers)."""
    sheets = xlsx_all_sheet_rows(file_path)
    if not sheets:
        return []
    # Preserve prior behaviour: first sheet only
    return sheets[0][1]


def xlsx_all_sheet_rows(file_path: str) -> list[tuple[str, list[dict[str, str]]]]:
    """All sheets as (sheet_name, row_dicts). Zip/XML first (stable); openpyxl fallback."""
    zip_rows = _xlsx_all_sheet_rows_zip(file_path)
    if zip_rows:
        return zip_rows
    try:
        from openpyxl import load_workbook

        wb = load_workbook(file_path, data_only=True, read_only=True)
        out: list[tuple[str, list[dict[str, str]]]] = []
        for name in wb.sheetnames:
            ws = wb[name]
            rows = list(ws.iter_rows(values_only=True))
            if not rows:
                out.append((name, []))
                continue
            raw_headers = list(rows[0])
            last = 0
            for i, h in enumerate(raw_headers):
                if h is not None and str(h).strip():
                    last = i
            raw_headers = raw_headers[: last + 1]
            headers = [str(h or f"col{i}").strip().lower() for i, h in enumerate(raw_headers)]
            sheet_rows: list[dict[str, str]] = []
            for row in rows[1:]:
                cells = list(row)[: len(headers)]
                d = {h: _clean_xlsx_cell(v) for h, v in zip(headers, cells)}
                if any(d.values()):
                    sheet_rows.append(d)
            out.append((name, sheet_rows))
        wb.close()
        return out
    except Exception:
        return []


def _xlsx_all_sheet_rows_zip(file_path: str) -> list[tuple[str, list[dict[str, str]]]]:
    """Parse xlsx without openpyxl (sharedStrings + sheet XML)."""
    import zipfile
    import xml.etree.ElementTree as ET

    NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
    try:
        with zipfile.ZipFile(file_path) as z:
            wb = ET.fromstring(z.read("xl/workbook.xml"))
            sheets_meta = [
                (s.get("name") or f"Sheet{i}", s.get(f"{REL_NS}id"))
                for i, s in enumerate(wb.findall(".//m:sheet", NS), 1)
            ]
            ss: list[str] = []
            if "xl/sharedStrings.xml" in z.namelist():
                root = ET.fromstring(z.read("xl/sharedStrings.xml"))
                for si in root.findall(".//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}si"):
                    texts = [
                        t.text or ""
                        for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")
                    ]
                    ss.append("".join(texts))
            rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
            rid_to_target = {rel.get("Id"): rel.get("Target") for rel in rels}
            out: list[tuple[str, list[dict[str, str]]]] = []
            for name, rid in sheets_meta:
                target = rid_to_target.get(rid or "") or ""
                if not target.startswith("worksheets"):
                    target = "worksheets/" + target.split("/")[-1] if target else ""
                full = "xl/" + target.lstrip("/")
                if full not in z.namelist():
                    out.append((name, []))
                    continue
                root = ET.fromstring(z.read(full))
                grid: dict[int, dict[int, str]] = {}
                max_r, max_c = 0, 0
                for c in root.findall(".//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}c"):
                    ref = c.get("r") or "A1"
                    col_letters = "".join(x for x in ref if x.isalpha())
                    row_num = int("".join(x for x in ref if x.isdigit()) or "1")
                    col_num = 0
                    for ch in col_letters.upper():
                        col_num = col_num * 26 + (ord(ch) - 64)
                    t = c.get("t")
                    v_el = c.find("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}v")
                    val = ""
                    if v_el is not None and v_el.text is not None:
                        val = v_el.text
                        if t == "s":
                            try:
                                val = ss[int(val)]
                            except Exception:
                                pass
                    grid.setdefault(row_num, {})[col_num] = str(val).strip()
                    max_r = max(max_r, row_num)
                    max_c = max(max_c, col_num)
                if max_r < 1 or max_c < 1:
                    out.append((name, []))
                    continue
                headers = [
                    (grid.get(1, {}).get(c) or f"col{c - 1}").strip().lower() for c in range(1, max_c + 1)
                ]
                # trim trailing empty headers
                while headers and (not headers[-1] or headers[-1].startswith("col")):
                    if headers[-1].startswith("col") and not any(
                        grid.get(r, {}).get(len(headers)) for r in range(2, min(max_r, 20) + 1)
                    ):
                        headers.pop()
                    else:
                        break
                sheet_rows: list[dict[str, str]] = []
                for r in range(2, max_r + 1):
                    d = {
                        headers[i]: _clean_xlsx_cell(grid.get(r, {}).get(i + 1, ""))
                        for i in range(len(headers))
                    }
                    if any(d.values()):
                        sheet_rows.append(d)
                out.append((name, sheet_rows))
            return out
    except Exception:
        return []
