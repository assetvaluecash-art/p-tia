"""Parse the two test documents with the KF-V6-fixed DocumentParser; dump text blocks to JSON.

Usage: python parse_test_docs.py <ingestion_root> <docs_dir> <out_json> <artifacts_dir>
"""
import json
import sys
from pathlib import Path

root, docs, out, artifacts = (Path(a) for a in sys.argv[1:5])
sys.path.insert(0, str(root))

from kbfabric_ingest.ingest.parser import DocumentParser  # noqa: E402

parser = DocumentParser(max_chars_per_block=4000, artifacts_dir=artifacts)
blocks = []
for path in sorted(docs.glob("*.docx")):
    parsed = parser.parse_file(path, input_root=docs, domain="wealth_securities_management")
    for b in parsed:
        if b.block_type == "image" or not (b.text or "").strip():
            continue
        blocks.append({
            "file": path.name, "block_id": b.block_id, "index": b.block_index,
            "type": b.block_type, "text": b.text,
        })
    print(f"{path.name}: {len(parsed)} blocks parsed")
out.write_text(json.dumps(blocks, indent=1, ensure_ascii=False), encoding="utf-8")
print(f"text blocks written: {len(blocks)}")
