# Future extractions needed

KF ingestion parsers: what each file type gets today, what is still needed, and whether the parsing is correct.

Checked against the code on 2026-12-07. `kbfabric_ingest/ingest/parser.py` and `semantic_grouping.py` are identical in KF-2.5 and KF-V6, so everything below applies to both. Measurements come from running the real parser and grouping on `ingest_test_docs/` (Equity Trading.docx and MW-BRD-001_Customer_Onboarding.docx).

## 1. File types

| Type | Parser today | Upload API accepts it? | What is needed |
|---|---|---|---|
| `.docx` | Yes. `unstructured` elements, tables row by row, images from the ZIP in document order, LibreOffice PDF render for shapes. | Yes | Fix heading detection (section 2). Keep process tables together. |
| `.pdf` | Yes. `unstructured` / PyMuPDF, full-page raster for image pages. | Yes | Same heading-detection bug as DOCX. |
| `.xlsx`, `.csv` | Yes, one block per row. | Yes | Nothing new found. |
| `.txt` | Yes, split on blank lines. | Yes | No awareness of what the text is. Logs and feature files saved as `.txt` lose their structure. |
| `.json` | Yes, flattened to `a.b.c: value` lines. | **No** (`scheduler/api.py` allow-list) | Add `.json` to the upload allow-list. |
| `.pptx` | Partly: slide text and speaker notes, one block per slide. | Yes | Table shapes and slide images are not extracted (the docstring says images, the code does not). |
| `.png` `.jpg` `.jpeg` as a file | Yes (`_parse_png`: OCR, vision, tiling of wide images). | **No** | Add images to the upload allow-list so an image can be ingested directly, not inside a Word file. |
| `.md` | No: listed in `constants.SUPPORTED_EXTENSIONS`, but the parser raises "Unsupported file type". | No | Remove it from the constant or add a parser. |
| `.feature` (Gherkin) | No | No | New parser: one block per Scenario / Scenario Outline, from the scenario ID tag to the end of its Examples, with Feature and Background as context. Maps to TestCase / AcceptanceCriteria. Deterministic, no LLM needed for the structure. |
| `.log`, automation and production telemetry | No | No | A separate route, not the document parser: a pattern library of regexes per source (S2D, CLI, ...) covering about 70% of lines, clustering or classification for about another 25%, and the LLM only for the remaining 5–10% (errors, unknown lines). The output is chunks for the fabric. |
| `.bpmn` (BPMN 2.0 XML, Camunda and others) | No | No | New parser: process, lanes, tasks, gateways, events and sequence flows become Process / Actor / System nodes with ordered steps. Deterministic. |

Image handling today, per file type:
- **Word:** images are read straight from the file. A Word → PDF → raster step exists only as a fallback for drawn shapes, and it needs LibreOffice (installed in `Dockerfile.ray-ingest`, absent on a Windows developer machine).
- **PDF:** image pages are rasterised.
- **A standalone image file:** blocked at upload, see above.

## 2. Is the parsing correct? (checklist, with what we found)

Measured on the two test documents with the KF-V6-fixed parser. "Streak" means `INGESTION_PARAGRAPH_STREAK_ENABLED`.

| Check | Finding | Status |
|---|---|---|
| Headings detected | **No, in DOCX and PDF.** The parser reads `element.metadata.category`, but `unstructured` stores the category on `element.category`, so no element ever becomes a heading. `parser.py` ~line 1614 (DOCX) and ~line 2494 (PDF). MW-BRD-001 has 47 Title elements, including "1. Purpose and Scope" and "3. Requirements"; 0 headings came through. Also, `unstructured` over-labels short key/value lines ("Document ID", "Owner") as Title, so the fix needs a heading-style or depth check, not just the one-line change. | **Bug, open** |
| Section context on blocks | Only image blocks get `heading_context_raw`, and with no headings detected, 0 units carry any section context. A requirement paragraph does not know which section it belongs to. | **Gap** |
| Tables | One block per row: 102 rows in Equity Trading. 39 rows lost their real column names and became "Col1, Col2, ..." because header detection failed on the process-step tables. A process described as an 8-step table becomes 8 unrelated blocks. | **Gap** |
| Paragraph streaking | Works, but only when the env enables it (`env.example` leaves it blank). Off: Equity Trading 100 standalone paragraphs, MW-BRD-001 57. On: Equity Trading 27 streaks + 9 standalone, MW-BRD-001 12 streaks + 2. Confirm what each deployment sets. | Works (config) |
| Lists | List grouping works: 25 groups in Equity Trading, 4 in MW-BRD-001. | OK |
| Images in DOCX | On a Windows console all 46 Equity Trading images failed conversion. A log line with "→" raised `UnicodeEncodeError` on cp1252 and was counted as a failure. **Fixed in KF-V6-fixed** (all console prints made ASCII); 46/46 now convert. On a Linux container with UTF-8 output it already worked. | Fixed in KF-V6-fixed (not in 2.5 / V6) |
| Test-case rows | Spreadsheet test-case rows are consolidated per test case. | OK |

## 3. Understanding the whole document first

Today every block is read on its own. Nothing looks at the document as a whole: `document_nature` is only a label chosen in the upload UI and stored as metadata. The parent/child links between sections would not fix this either. They can say section 1.1 relates to 2.5, but not that 1.1 is a regulation and 2.5 the process it governs.

Proposed order for each document:

1. **Rule-based structure first (cheap, deterministic).** The heading tree once headings are fixed, numbered sections, tables with their titles, and ID patterns (BR-, FR-, TC-, DEF-, INC-; `ie_client._rule_based_ie` already has some). Gherkin and BPMN are parsed structurally.
2. **One document-level LLM pass** over the outline plus the opening lines of each section, with the run metadata (industry, domain, product line). It returns a document profile: what the document is about and an inventory. For example: "describes 18 processes of corporate loan onboarding, 12 requirements, 3 regulations", with sections mapped to likely capabilities.
3. **Block extraction using that profile** as context for step 1 classification, step 2 extraction and the capability retrieval. The LLM adds intelligence here; it is not a fallback for the rules.
4. **Reconcile.** Compare what extraction found with the profile's inventory: if the profile says 18 processes and 11 were extracted, flag the document for review.

## 4. Who does what (from the 2026-12-07 discussion)

- Varsha: run the checklist in section 2 on more documents. Are chunks, paragraphs and streaks right?
- Arthur with Varsha: where a parser already exists elsewhere (Gherkin, logs, BPMN), port it into 2.5, integrate it and test it.
- Logs and telemetry: treat as a separate solution (pattern library, then clustering, then LLM).
