"""Parse + group the test documents and measure structure quality (no LLM).

Usage: python parse_quality.py <ingestion_root> <docs_dir> <artifacts_dir> <out_json>
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

root, docs, artifacts, out = (Path(a) for a in sys.argv[1:5])
sys.path.insert(0, str(root))

from kbfabric_ingest.ingest.parser import DocumentParser  # noqa: E402
from kbfabric_ingest.ingest.semantic_grouping import group_blocks  # noqa: E402

parser = DocumentParser(max_chars_per_block=4000, artifacts_dir=artifacts)
report = {}
for path in sorted(docs.glob("*.docx")):
    raw = parser.parse_file(path, input_root=docs, domain="wealth_securities_management")
    raw_types = Counter(b.block_type for b in raw)
    table_rows = [b for b in raw if b.block_type == "table_row"]
    synthetic_header = sum(1 for b in table_rows if re.match(r"^Col1:", b.text or ""))
    doc = {"raw_blocks": len(raw), "raw_types": dict(raw_types),
           "table_rows": len(table_rows), "table_rows_without_real_header": synthetic_header}
    for streak in (False, True):
        grouped = group_blocks(raw, max_chars_per_block=4000, paragraph_streak_enabled=streak)
        units = Counter((b.metadata or {}).get("unit_type") or b.unit_type or b.block_type for b in grouped)
        with_heading_ctx = sum(1 for b in grouped if (b.metadata or {}).get("heading_context_raw"))
        doc[f"grouped_streak_{'on' if streak else 'off'}"] = {
            "units": len(grouped), "unit_types": dict(units),
            "units_with_heading_context": with_heading_ctx,
            "single_table_row_units": sum(1 for b in grouped if b.block_type in ("table_row",) or
                                          ((b.metadata or {}).get("unit_type") == "table_row")),
        }
    report[path.name] = doc
out.write_text(json.dumps(report, indent=1), encoding="utf-8")
print(json.dumps(report, indent=1))
