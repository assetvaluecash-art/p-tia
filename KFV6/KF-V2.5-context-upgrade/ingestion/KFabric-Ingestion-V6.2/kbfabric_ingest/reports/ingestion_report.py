"""Ingestion report generator for JSON and HTML reports."""

import html
import json
from datetime import datetime
from pathlib import Path
from typing import Any

from kbfabric_ingest.ingest.models import EnrichedBlock
from kbfabric_ingest.ingest.config import get_app_config
from kbfabric_ingest.reports.theme import enterprise_report_css
from kbfabric_ingest.utils.logger import get_logger

logger = get_logger(__name__)


class IngestionReportGenerator:
    """Generator for ingestion reports."""

    def __init__(self):
        """Initialize report generator."""
        self.logger = get_logger(__name__)

    def generate(
        self,
        run_summary: dict[str, Any],
        blocks: list[EnrichedBlock],
        skipped_images: list[dict[str, Any]] | None = None,
        timestamp: str | None = None,
    ) -> dict[str, str]:
        """
        Generate JSON and HTML reports.
        
        Args:
            run_summary: Summary dictionary with statistics
            blocks: List of EnrichedBlock instances
            
        Returns:
            Dictionary with "json" and "html" keys containing file paths
        """
        # Create reports directory
        reports_dir = Path("reports")
        reports_dir.mkdir(parents=True, exist_ok=True)
        
        # Generate timestamp (or use the provided ingestion run id)
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        
        # Report config (gates for raw vs masked diagram diagnostics)
        config = get_app_config()
        report_cfg = (config.get("ingestion", {}) or {}).get("reports", {}) or {}

        diagram_audit = self._generate_diagram_audit(blocks, report_cfg)
        skipped_images = skipped_images or []

        # Generate JSON report
        json_path, _ = self.generate_json_report(
            run_summary,
            blocks,
            skipped_images=skipped_images,
            timestamp=timestamp,
        )
        self.logger.info("Generated JSON report", path=str(json_path))
        
        # Generate HTML report
        html_path = reports_dir / f"ingestion_{timestamp}.html"
        html_content = self._generate_html_report(
            run_summary,
            blocks,
            timestamp,
            diagram_audit,
            skipped_images,
            report_cfg,
        )
        
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(html_content)
        
        self.logger.info("Generated HTML report", path=str(html_path))
        
        return {
            "json": str(json_path),
            "html": str(html_path)
        }

    def generate_json_report(
        self,
        run_summary: dict[str, Any],
        blocks: list[EnrichedBlock],
        skipped_images: list[dict[str, Any]] | None = None,
        timestamp: str | None = None,
        report_basename: str | None = None,
    ) -> tuple[str, dict[str, Any]]:
        """Generate JSON report only."""
        reports_dir = Path("reports")
        reports_dir.mkdir(parents=True, exist_ok=True)
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        config = get_app_config()
        report_cfg = (config.get("ingestion", {}) or {}).get("reports", {}) or {}
        diagram_audit = self._generate_diagram_audit(blocks, report_cfg)
        skipped_images = skipped_images or []

        file_base = report_basename or f"ingestion_{timestamp}"
        json_path = reports_dir / f"{file_base}.json"
        json_data = {
            "run_summary": run_summary,
            "timestamp": timestamp,
            "files_summary": self._generate_files_summary(blocks),
            "diagram_audit": diagram_audit,
            "skipped_images": skipped_images,
        }
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(json_data, f, indent=2, ensure_ascii=False)
        return str(json_path), json_data

    def generate_html_content(
        self,
        run_summary: dict[str, Any],
        blocks: list[EnrichedBlock],
        skipped_images: list[dict[str, Any]] | None = None,
        timestamp: str | None = None,
    ) -> str:
        """Generate HTML report content without writing to disk."""
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        config = get_app_config()
        report_cfg = (config.get("ingestion", {}) or {}).get("reports", {}) or {}
        diagram_audit = self._generate_diagram_audit(blocks, report_cfg)
        skipped_images = skipped_images or []
        return self._generate_html_report(
            run_summary,
            blocks,
            timestamp,
            diagram_audit,
            skipped_images,
            report_cfg,
        )

    def _generate_files_summary(self, blocks: list[EnrichedBlock]) -> dict[str, Any]:
        """Generate per-file summary with block content."""
        file_summary: dict[str, dict[str, Any]] = {}
        file_blocks: dict[str, list[EnrichedBlock]] = {}
        
        # Group blocks by file
        for block in blocks:
            source_file = block.block.source_file
            if source_file not in file_summary:
                file_summary[source_file] = {
                    "file": source_file,
                    "domain": block.block.domain,
                    "block_count": 0,
                    "categories": {},
                    "blocks": []  # Store block content
                }
                file_blocks[source_file] = []
            
            file_summary[source_file]["block_count"] += 1
            category = block.block_category.value
            file_summary[source_file]["categories"][category] = (
                file_summary[source_file]["categories"].get(category, 0) + 1
            )
            file_blocks[source_file].append(block)
        
        # Add block content to summary
        for source_file, file_data in file_summary.items():
            file_data["blocks"] = [
                {
                    "block_index": block.block.block_index,
                    "block_category": block.block_category.value,
                    "kg_node_type": block.kg_node_type,
                    "spine_node": block.spine_node,
                    "text_full": block.masked_text,
                    "original_text_full": block.original_text_redacted,
                    "has_pii": len(block.pii_spans) > 0,
                    "pii_spans": block.pii_spans[:5]  # Limit to first 5 PII spans
                }
                for block in file_blocks[source_file]
            ]
        
        return list(file_summary.values())

    def _generate_html_report(
        self,
        run_summary: dict[str, Any],
        blocks: list[EnrichedBlock],
        timestamp: str,
        diagram_audit: list[dict[str, Any]],
        skipped_images: list[dict[str, Any]],
        report_cfg: dict[str, Any]
    ) -> str:
        """Generate HTML report content."""
        html_output = f"""<!DOCTYPE html>
<html>
<head>
    <title>Pulse Knowledge Fabric - Ingestion Report - {timestamp}</title>
    <style>
        {enterprise_report_css()}
    </style>
</head>
<body>
    <div class="container">
        <h1>Pulse Knowledge Fabric - Ingestion Report</h1>
        
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Input Directory</div>
                <div class="stat-value" style="font-size: 14px;">{run_summary.get('input_dir', 'N/A')}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Run Timestamp</div>
                <div class="stat-value" style="font-size: 14px;">{timestamp}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Files</div>
                <div class="stat-value">{run_summary.get('total_files', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Blocks (Semantic Chunks)</div>
                <div class="stat-value">{run_summary.get('total_blocks', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Weaviate Chunks</div>
                <div class="stat-value">{run_summary.get('weaviate_chunks', run_summary.get('total_blocks', 0))}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Weaviate New Objects</div>
                <div class="stat-value">{run_summary.get('weaviate_upsert_metrics', {}).get('new', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Weaviate Updated Objects</div>
                <div class="stat-value">{run_summary.get('weaviate_upsert_metrics', {}).get('updated', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Neo4j Nodes</div>
                <div class="stat-value">{run_summary.get('neo4j_nodes', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Neo4j Relationships</div>
                <div class="stat-value">{run_summary.get('neo4j_relationships', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Relationships with Provenance</div>
                <div class="stat-value">{run_summary.get('relationships_with_provenance', run_summary.get('neo4j_relationships', 0))} ({run_summary.get('provenance_coverage_pct', 100.0):.1f}%)</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Entities Extracted</div>
                <div class="stat-value">{run_summary.get('entities_extracted', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">PII Spans Detected</div>
                <div class="stat-value">{sum(run_summary.get('pii_summary', {}).values()) if isinstance(run_summary.get('pii_summary'), dict) else 0}</div>
            </div>
        </div>

        {self._generate_skipped_images_html(skipped_images)}
        {self._generate_diagram_audit_html(diagram_audit, report_cfg)}
        
        <h2>Ingestion Summary</h2>
        
        <h3>Content by Domain</h3>
        <table>
            <tr>
                <th>Domain</th>
                <th>Count</th>
            </tr>
"""
        
        blocks_per_domain = run_summary.get("blocks_per_domain", {})
        for domain, count in sorted(blocks_per_domain.items()):
            html_output += f"            <tr><td>{domain}</td><td>{count}</td></tr>\n"
        
        html_output += """        </table>
        
        <h3>Content by Category</h3>
        <table>
            <tr>
                <th>Category</th>
                <th>Count</th>
            </tr>
"""
        
        blocks_per_category = run_summary.get("blocks_per_category", {})
        for category, count in sorted(blocks_per_category.items()):
            html_output += f"            <tr><td>{category}</td><td>{count}</td></tr>\n"
        
        html_output += """        </table>
        
        <h3>PII Detection Results</h3>
        <table>
            <tr>
                <th>Entity Type</th>
                <th>Count</th>
            </tr>
"""
        
        pii_summary = run_summary.get("pii_summary", {})
        total_pii = sum(pii_summary.values())
        for entity_type, count in sorted(pii_summary.items()):
            html_output += f"            <tr><td>{entity_type}</td><td>{count}</td></tr>\n"
        
        html_output += f"""            <tr style="font-weight: bold; background-color: #f0f0f0;"><td>Total</td><td>{total_pii}</td></tr>
        </table>
        
        <h3>PII Detection Examples (Before/After Masking)</h3>
        <div class="info-box">
            Left column shows <b>original detected PII</b> highlighted in red.
            Middle column shows <b>masked/faker replacements</b> highlighted in green.
            This report is intended for test environments; disable raw PII display in customer environments if required.
        </div>
        <table>
            <tr>
                <th>Original Text</th>
                <th>Masked Text</th>
                <th>PII Spans</th>
            </tr>
"""
        
        # Show PII examples (increased limit to show all 12 seeded issues)
        pii_examples_shown = 0
        for block in blocks:
            if block.pii_spans and pii_examples_shown < 20:  # Increased from 10 to 20 to show all seeded PII
                # Use redacted text for "Original Text" column (enterprise security posture)
                original_text = block.original_text_redacted if hasattr(block, 'original_text_redacted') else block.block.text
                masked_text = block.masked_text
                
                # Highlight PII spans in redacted text (show [REDACTED_TYPE] placeholders)
                # Build HTML by inserting spans and escaping text segments properly
                # Sort spans by start position (reverse order for insertion)
                sorted_spans = sorted(block.pii_spans, key=lambda s: s.get("start", 0), reverse=True)
                original_html_parts = []
                current_pos = len(original_text)
                
                for span in sorted_spans:
                    start = span.get("start", 0)
                    end = span.get("end", len(original_text))
                    entity_type = span.get("entity_type", "UNKNOWN")
                    detected_text = span.get("text", "")
                    # Escape detected_text for HTML attribute
                    detected_text_escaped = (
                        detected_text.replace("&", "&amp;")
                        .replace("<", "&lt;")
                        .replace(">", "&gt;")
                        .replace('"', "&quot;")
                        .replace("'", "&#39;")
                    )
                    # Escape span text content
                    span_text = (
                        original_text[start:end]
                        .replace("&", "&amp;")
                        .replace("<", "&lt;")
                        .replace(">", "&gt;")
                    )
                    # Add text after this span (if any)
                    if end < current_pos:
                        text_after = (
                            original_text[end:current_pos]
                            .replace("&", "&amp;")
                            .replace("<", "&lt;")
                            .replace(">", "&gt;")
                        )
                        original_html_parts.insert(0, text_after)
                    # Add span with highlighted text
                    span_html = f'<span style="background-color: #ffebee; color: #c62828; font-weight: bold;" title="{entity_type}: {detected_text_escaped}">{span_text}</span>'
                    original_html_parts.insert(0, span_html)
                    current_pos = start
                
                # Add remaining text before first span
                if current_pos > 0:
                    text_before = (
                        original_text[:current_pos]
                        .replace("&", "&amp;")
                        .replace("<", "&lt;")
                        .replace(">", "&gt;")
                    )
                    original_html_parts.insert(0, text_before)
                
                original_html = "".join(original_html_parts)

                # Highlight REPLACEMENTS in GREEN (Faker mode produces realistic text, not placeholders)
                # Prefer using replacement values stored in pii_spans
                spans_fwd = sorted(block.pii_spans, key=lambda s: s.get("start", 0))
                # We don't have masked-text offsets, so we do a best-effort highlight:
                # wrap each replacement value wherever it appears in masked_text.
                masked_html = (
                    masked_text.replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                )
                for span in spans_fwd[:12]:
                    repl = (span.get("replacement") or "").strip()
                    if repl and repl in masked_text:
                        repl_esc = (
                            repl.replace("&", "&amp;")
                            .replace("<", "&lt;")
                            .replace(">", "&gt;")
                        )
                        masked_html = masked_html.replace(
                            repl_esc,
                            f'<span style="background-color: #e8f5e9; color: #2e7d32; font-weight: bold;" title="replacement for {span.get("entity_type", "PII")}">{repl_esc}</span>'
                        )

                # Format PII spans info - show entity type and position only (not actual PII value)
                pii_info = "<br>".join([
                    f"{span.get('entity_type', 'UNKNOWN')}: [REDACTED] (pos {span.get('start', 0)}-{span.get('end', 0)})"
                    for span in block.pii_spans[:5]
                ])
                if len(block.pii_spans) > 5:
                    pii_info += f"<br>... and {len(block.pii_spans) - 5} more"

                html_output += f"""            <tr>
                <td style="max-width: 400px; word-wrap: break-word;">{original_html}</td>
                <td style="max-width: 400px; word-wrap: break-word;">{masked_html}</td>
                <td style="max-width: 300px; font-size: 14px;">{pii_info}</td>
            </tr>
"""
                pii_examples_shown += 1
        
        if pii_examples_shown == 0:
            html_output += """            <tr><td colspan="3" style="text-align: center; color: #666;">No PII detected in ingested documents</td></tr>
"""
        
        html_output += """        </table>
        
        <h2>Document Analysis</h2>
"""
        
        # Generate per-file breakdown
        files_summary = self._generate_files_summary(blocks)
        for file_data in files_summary:
            file_name = file_data["file"]
            domain = file_data["domain"]
            block_count = file_data["block_count"]
            categories = file_data["categories"]
            
            html_output += f"""
        <h3>{file_name} ({domain})</h3>
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Total Blocks</div>
                <div class="stat-value">{block_count}</div>
            </div>
"""
            
            # Show categories for this file
            for cat, count in sorted(categories.items()):
                html_output += f"""            <div class="stat-card">
                <div class="stat-label">{cat}</div>
                <div class="stat-value">{count}</div>
            </div>
"""
            
            html_output += """        </div>
        <table>
            <tr>
                <th>Block Index</th>
                <th>Category</th>
                <th>KG Node Type</th>
                <th>Original Text</th>
                <th>Masked Text</th>
                <th>PII Detected</th>
            </tr>
"""
            
            # Show blocks for this file
            for block_info in file_data["blocks"]:
                block_idx = block_info["block_index"]
                category = block_info["block_category"]
                kg_node_type = block_info["kg_node_type"]
                original_preview = block_info["original_text_full"].replace("<", "&lt;").replace(">", "&gt;")
                masked_preview = block_info["text_full"].replace("<", "&lt;").replace(">", "&gt;")
                has_pii = "Yes" if block_info["has_pii"] else "No"
                pii_class = "pii-yes" if block_info["has_pii"] else "pii-no"
                pii_details = ""
                if block_info["has_pii"]:
                    pii_spans = block_info["pii_spans"]
                    pii_details = f" ({len(pii_spans)} span{'s' if len(pii_spans) != 1 else ''})"
                
                html_output += f"""            <tr>
                <td>{block_idx}</td>
                <td>{category}</td>
                <td>{kg_node_type}</td>
                <td style="max-width: 600px; white-space: pre-wrap; word-break: break-word;">{original_preview}</td>
                <td style="max-width: 600px; white-space: pre-wrap; word-break: break-word;">{masked_preview}</td>
                <td><span class="pii-flag {pii_class}">{has_pii}{pii_details}</span></td>
            </tr>
"""
            
            html_output += """        </table>
"""
        
        html_output += self._generate_sample_kg_paths_html(run_summary)

        html_output += """    </div>
</body>
</html>
"""
        
        return html_output

    def _generate_sample_kg_paths_html(self, run_summary: dict[str, Any]) -> str:
        """Render sample KG paths in Retriever-preview format."""
        paths = run_summary.get("sample_kg_paths") or []
        if not paths:
            return ""

        from kbfabric_ingest.ingest.config import get_ontology
        ontology = get_ontology()
        rel_to_natural = (
            ontology.get("path_format", {}).get("rel_type_to_natural", {})
        )

        rows = []
        for i, p in enumerate(paths, 1):
            from_type = html.escape(str(p.get("from_type") or "Entity"))
            from_name = html.escape(str(p.get("from_name") or "?"))
            rel_type  = p.get("rel_type") or "RELATES_TO"
            to_type   = html.escape(str(p.get("to_type") or "Entity"))
            to_name   = html.escape(str(p.get("to_name") or "?"))
            verb      = rel_to_natural.get(rel_type, "relates to")
            evidence  = html.escape(str(p.get("evidence") or "")[:180])
            source    = html.escape(str(p.get("source_file") or "N/A"))
            page      = p.get("source_page") or ""
            pr        = p.get("from_pagerank")
            deg       = p.get("from_degree")
            pr_str    = f"{pr:.4f}" if pr is not None else "—"
            deg_str   = str(int(deg)) if deg is not None else "—"

            symbolic = (
                f'({from_type}:"{from_name}")'
                f'-[:{html.escape(rel_type)}]->'
                f'({to_type}:"{to_name}")'
            )
            natural = (
                f'{from_type} "{from_name}" {html.escape(verb)} '
                f'{to_type.lower()} "{to_name}".'
            )

            rows.append(f"""
            <tr>
                <td style="text-align:center;">{i}</td>
                <td><code style="font-size:12px;">{symbolic}</code></td>
                <td>{natural}</td>
                <td style="font-size:12px;">{evidence or '—'}</td>
                <td style="text-align:center;">{pr_str}</td>
                <td style="text-align:center;">{deg_str}</td>
                <td style="font-size:11px;">{source}{f' p.{page}' if page else ''}</td>
            </tr>""")

        return f"""
        <h2>Sample KG Paths — Retriever Preview</h2>
        <p style="color:#666;">
            Random sample of entity-to-entity paths as the hybrid retriever will serve them.
            Symbolic chain + natural language chain + provenance + graph metrics.
        </p>
        <table>
            <tr>
                <th>#</th>
                <th>Symbolic Path</th>
                <th>Natural Language</th>
                <th>Evidence</th>
                <th>PageRank</th>
                <th>Degree</th>
                <th>Source</th>
            </tr>
            {''.join(rows)}
        </table>
        """

    def _generate_skipped_images_html(self, skipped: list[dict[str, Any]]) -> str:
        """Render skipped image audit section (unsupported formats such as EMF/WMF)."""
        if not skipped:
            return ""

        rows = []
        for s in skipped:
            rows.append(
                "<tr>"
                f"<td>{html.escape(str(s.get('source_file') or ''))}</td>"
                f"<td>{html.escape(str(s.get('resolved_target') or ''))}</td>"
                f"<td>{html.escape(str(s.get('document_order') if s.get('document_order') is not None else ''))}</td>"
                f"<td>{html.escape(str(s.get('rId') or ''))}</td>"
                f"<td>{html.escape(str(s.get('original_size_bytes') or ''))}</td>"
                f"<td>{html.escape(str(s.get('original_sha256') or ''))[:12]}</td>"
                f"<td>{html.escape(str(s.get('skip_reason') or ''))}</td>"
                "</tr>"
            )

        return f"""
        <h2>Skipped Images (Unsupported Formats)</h2>
        <p style="color:#666;">
            These images were detected in the document but skipped from vision/embedding/storage because the format is unsupported (e.g., EMF/WMF).
            They are listed here for auditability and troubleshooting.
        </p>
        <table>
            <tr>
                <th>Source File</th>
                <th>DOCX Target</th>
                <th>Order</th>
                <th>rId</th>
                <th>Size (bytes)</th>
                <th>SHA256 (prefix)</th>
                <th>Reason</th>
            </tr>
            {''.join(rows)}
        </table>
        """

    def _generate_diagram_audit(self, blocks: list[EnrichedBlock], report_cfg: dict[str, Any]) -> list[dict[str, Any]]:
        """Collect diagram vision/caption audit records for semantic report."""
        entries: list[dict[str, Any]] = []
        for b in blocks:
            block_type = getattr(b.block, "block_type", "")
            category = getattr(b.block_category, "value", str(b.block_category))
            if block_type != "image" and not str(category).startswith("Diagram"):
                continue

            entities = getattr(b, "candidate_entities", []) or []
            relationships = getattr(b, "candidate_relationships", []) or []

            # For caption-like diagram blocks (non-image), treat the block text as the "caption"
            diagram_caption_text_raw = getattr(b, "diagram_caption_text_raw", None)
            diagram_caption_text_masked = getattr(b, "diagram_caption_text_masked", None)
            if block_type != "image":
                diagram_caption_text_raw = (getattr(b.block, "text", None) or "").strip() or diagram_caption_text_raw
                diagram_caption_text_masked = (getattr(b, "masked_text", None) or "").strip() or diagram_caption_text_masked

            meta = getattr(b.block, "metadata", {}) or {}

            entries.append({
                "weaviate_uuid": getattr(b.block, "block_id", None),
                "source_file": getattr(b.block, "source_file", None),
                "page_number": getattr(b.block, "page_number", None),
                "block_index": getattr(b.block, "block_index", None),
                "block_type": block_type,
                "block_category": category,
                "kg_node_type": getattr(b, "kg_node_type", None),
                "diagram_caption_text_raw": diagram_caption_text_raw or None,
                "diagram_caption_text_masked": diagram_caption_text_masked or None,
                "vision_description_raw": getattr(b, "vision_description_raw", None),
                "vision_description_masked": getattr(b, "vision_description_masked", None),
                "vision_model": getattr(b, "vision_model", None),
                "vision_duration_ms": getattr(b, "vision_duration_ms", None),
                # Vision IE full payloads (so reports store facts)
                "extracted_fields": getattr(b, "extracted_fields", None),
                "extracted_knowledge": getattr(b, "extracted_knowledge", None),
                "semantic_chunks": getattr(b, "semantic_chunks", None),
                # Deterministic image identity (if present)
                "document_order": meta.get("document_order"),
                "rId": meta.get("rId"),
                "resolved_target": meta.get("resolved_target"),
                "part_name": meta.get("part_name"),
                "original_size_bytes": meta.get("original_size_bytes"),
                "converted_size_bytes": meta.get("converted_size_bytes"),
                "original_sha256": meta.get("original_sha256"),
                "converted_sha256": meta.get("converted_sha256"),
                "conversion_tool": meta.get("conversion_tool"),
                "conversion_decision": meta.get("conversion_decision"),
                # OCR text extracted by Tesseract at native resolution (before Vision LM resize)
                "ocr_text": meta.get("ocr_text"),
                # Tiling provenance — present only when the image was split into strips
                "tile_strip_index": meta.get("tile_strip_index"),
                "tile_strip_total": meta.get("tile_strip_total"),
                "tile_direction": meta.get("tile_direction"),
                "entities_count": len(entities),
                "relationships_count": len(relationships),
                "entities_sample": entities[:5],
                "relationships_sample": relationships[:5],
                "entities": entities[:50],
                "relationships": relationships[:50],
                "neo4j_node_ids": {},
            })

        return entries

    def _generate_diagram_audit_html(self, entries: list[dict[str, Any]], report_cfg: dict[str, Any]) -> str:
        """Render the Diagram Audit section as HTML."""
        if not entries:
            return ""

        def _preview(text: str | None) -> str:
            if not text:
                return ""
            return text

        show_vision_raw = bool(report_cfg.get("include_diagram_vision_raw", False))
        show_vision_masked = bool(report_cfg.get("include_diagram_vision_masked", True))
        show_caption_raw = bool(report_cfg.get("include_diagram_caption_raw", False))
        show_caption_masked = bool(report_cfg.get("include_diagram_caption_masked", True))
        show_er = bool(report_cfg.get("include_diagram_entities_relationships", True))

        rows = []
        for e in entries:
            caption_bits = []
            if show_caption_masked:
                caption_bits.append(f"<div><b>Caption (masked):</b> {html.escape(_preview(e.get('diagram_caption_text_masked')))}</div>")
            if show_caption_raw:
                caption_bits.append(f"<div><b>Caption (raw):</b> {html.escape(_preview(e.get('diagram_caption_text_raw')))}</div>")

            vision_bits = []
            if show_vision_masked:
                vision_bits.append(f"<div><b>Vision (masked):</b> {html.escape(_preview(e.get('vision_description_masked')))}</div>")
            if show_vision_raw:
                vision_bits.append(f"<div><b>Vision (raw):</b> {html.escape(_preview(e.get('vision_description_raw')))}</div>")

            er_bits = ""
            if show_er:
                entities = e.get("entities") or e.get("entities_sample") or []
                relationships = e.get("relationships") or e.get("relationships_sample") or []
                ent_lines = []
                for ent in entities:
                    if isinstance(ent, dict):
                        ent_lines.append(f"- {html.escape(str(ent.get('type')))}: {html.escape(str(ent.get('value')))} (conf={html.escape(str(ent.get('confidence', '')) )})")
                rel_lines = []
                for rel in relationships:
                    if isinstance(rel, dict):
                        rel_lines.append(
                            f"- {html.escape(str(rel.get('from_type')))}:{html.escape(str(rel.get('from_value')))} "
                            f"-[{html.escape(str(rel.get('rel_type')))}]-> "
                            f"{html.escape(str(rel.get('to_type')))}:{html.escape(str(rel.get('to_value')))} "
                            f"(conf={html.escape(str(rel.get('confidence', '')) )})"
                        )
                er_bits = (
                    f"<div><b>Entities:</b> {e.get('entities_count', 0)} | <b>Relationships:</b> {e.get('relationships_count', 0)}</div>"
                    + (f"<div style=\"margin-top:6px;\"><b>Entity sample:</b><pre style=\"margin:4px 0;\">{html.escape(chr(10).join(ent_lines))}</pre></div>" if ent_lines else "")
                    + (f"<div style=\"margin-top:6px;\"><b>Relationship sample:</b><pre style=\"margin:4px 0;\">{html.escape(chr(10).join(rel_lines))}</pre></div>" if rel_lines else "")
                )

            meta_line = f"{html.escape(str(e.get('source_file') or ''))} | Page: {html.escape(str(e.get('page_number') or 'N/A'))} | Block: {html.escape(str(e.get('block_index') or 'N/A'))}"
            # Append tiling provenance when strip metadata is present
            if e.get("tile_strip_total"):
                _tdir = html.escape(str(e.get("tile_direction") or ""))
                meta_line += (
                    f" | Strip: {html.escape(str(e.get('tile_strip_index') or '?'))}"
                    f"/{html.escape(str(e.get('tile_strip_total')))}"
                    f" ({_tdir})"
                )
            store_line = f"Weaviate UUID: {html.escape(str(e.get('weaviate_uuid') or 'N/A'))}"
            if e.get("vision_model") or e.get("vision_duration_ms"):
                store_line += f" | Vision: {html.escape(str(e.get('vision_model') or ''))} ({html.escape(str(round(e.get('vision_duration_ms') or 0.0, 1)))} ms)"

            # OCR text block — rendered BEFORE Vision description so the audit reader
            # can compare raw OCR scan with the Vision LM's interpretation side-by-side.
            ocr_bits = ""
            _ocr_text = e.get("ocr_text") or ""
            if _ocr_text:
                _ocr_preview = html.escape(_ocr_text[:3000])
                _ocr_suffix = f"<em>… ({len(_ocr_text)} chars total)</em>" if len(_ocr_text) > 3000 else ""
                ocr_bits = f"""
                    <div style="margin-top:12px;">
                        <b>🔡 OCR Text (Tesseract, native resolution):</b>
                        <pre style="margin:4px 0;white-space:pre-wrap;color:var(--text);background:var(--soft);padding:6px;font-size:11px;max-height:200px;overflow-y:auto;">{_ocr_preview}</pre>
                        {_ocr_suffix}
                    </div>"""

            # Enhanced Vision IE sections (extracted_fields, extracted_knowledge, semantic_chunks)
            extracted_fields_bits = ""
            if e.get("extracted_fields"):
                fields = e["extracted_fields"]
                field_lines = []
                for field in fields[:10]:  # Limit to 10 for display
                    if isinstance(field, dict):
                        field_name = html.escape(str(field.get("field_name") or field.get("name") or "N/A"))
                        field_value = html.escape(str(field.get("field_value") or field.get("value") or "N/A"))
                        field_type = html.escape(str(field.get("field_type") or field.get("type") or "N/A"))
                        completeness = field.get("completeness", "N/A")
                        field_lines.append(f"<tr><td>{field_name}</td><td>{field_value}</td><td>{field_type}</td><td>{completeness}</td></tr>")
                if field_lines:
                    extracted_fields_bits = f"""
                    <div style="margin-top:12px;"><b>📋 Extracted Fields ({len(fields)}):</b>
                    <table style="width:100%;margin-top:4px;font-size:12px;">
                        <tr><th>Name</th><th>Value</th><th>Type</th><th>Completeness</th></tr>
                        {''.join(field_lines)}
                    </table>
                    {f'<em>Showing first 10 of {len(fields)} fields</em>' if len(fields) > 10 else ''}
                    </div>
                    """
            
            extracted_knowledge_bits = ""
            if e.get("extracted_knowledge"):
                knowledge = e["extracted_knowledge"]
                knowledge_lines = []
                for item in knowledge[:10]:  # Limit to 10
                    if isinstance(item, dict):
                        item_type = html.escape(str(item.get("type", "N/A")))
                        content = html.escape(str(item.get("content", "N/A")))
                        confidence = item.get("confidence", "N/A")
                        knowledge_lines.append(f"<tr><td>{item_type}</td><td>{content}</td><td>{confidence}</td></tr>")
                if knowledge_lines:
                    extracted_knowledge_bits = f"""
                    <div style="margin-top:12px;"><b>📚 Extracted Knowledge ({len(knowledge)}):</b>
                    <table style="width:100%;margin-top:4px;font-size:12px;">
                        <tr><th>Type</th><th>Content Preview</th><th>Confidence</th></tr>
                        {''.join(knowledge_lines)}
                    </table>
                    {f'<em>Showing first 10 of {len(knowledge)} items</em>' if len(knowledge) > 10 else ''}
                    </div>
                    """
            
            semantic_chunks_bits = ""
            if e.get("semantic_chunks"):
                chunks = e["semantic_chunks"]
                chunk_lines = []
                for chunk in chunks[:5]:  # Limit to 5
                    if isinstance(chunk, dict):
                        chunk_type = html.escape(str(chunk.get("chunk_type") or chunk.get("type") or "N/A"))
                        text_preview = html.escape(str(chunk.get("text", "N/A")))
                        entities_ref = chunk.get("entities_referenced", [])
                        chunk_lines.append(f"<tr><td>{chunk_type}</td><td>{text_preview}</td><td>{len(entities_ref)}</td></tr>")
                if chunk_lines:
                    semantic_chunks_bits = f"""
                    <div style="margin-top:12px;"><b>🔤 Semantic Chunks Created ({len(chunks)}):</b>
                    <table style="width:100%;margin-top:4px;font-size:12px;">
                        <tr><th>Type</th><th>Text Preview</th><th>Entities Ref</th></tr>
                        {''.join(chunk_lines)}
                    </table>
                    {f'<em>Showing first 5 of {len(chunks)} chunks</em>' if len(chunks) > 5 else ''}
                    </div>
                    """
            
            # Database mappings section
            db_mappings_bits = ""
            weaviate_uuid = e.get('weaviate_uuid')
            neo4j_node_ids = e.get('neo4j_node_ids', {}) or {}
            if weaviate_uuid or neo4j_node_ids:
                db_mappings_bits = f"""
                <div style="margin-top:12px;"><b>🔗 Database Mappings:</b>
                <ul style="font-size:12px;margin-top:4px;">
                    <li><strong>Weaviate:</strong> Chunk UUID: {html.escape(str(weaviate_uuid)[:50]) if weaviate_uuid else 'N/A'}</li>
                    <li><strong>Neo4j:</strong> {len(neo4j_node_ids)} node ids captured, {e.get('relationships_count', 0)} relationships</li>
                </ul>
                </div>
                """

            # Image identity section (deterministic provenance for image bytes)
            identity_bits = ""
            if any(e.get(k) for k in ("resolved_target", "original_sha256", "converted_sha256", "conversion_tool")):
                identity_bits = f"""
                <div style="margin-top:12px;"><b>🧾 Image Identity (Deterministic):</b>
                <ul style="font-size:12px;margin-top:4px;">
                    <li><strong>DOCX Target:</strong> {html.escape(str(e.get('resolved_target') or 'N/A'))}</li>
                    <li><strong>rId:</strong> {html.escape(str(e.get('rId') or 'N/A'))} | <strong>document_order:</strong> {html.escape(str(e.get('document_order') or 'N/A'))}</li>
                    <li><strong>Sizes:</strong> original={html.escape(str(e.get('original_size_bytes') or 'N/A'))}B, converted={html.escape(str(e.get('converted_size_bytes') or 'N/A'))}B</li>
                    <li><strong>SHA256:</strong> orig={html.escape(str(e.get('original_sha256') or 'N/A'))[:12]}, conv={html.escape(str(e.get('converted_sha256') or 'N/A'))[:12]}</li>
                    <li><strong>Conversion:</strong> tool={html.escape(str(e.get('conversion_tool') or 'N/A'))} | decision={html.escape(str(e.get('conversion_decision') or ''))}</li>
                </ul>
                </div>
                """
            
            details = "".join(
                caption_bits
                + ([ocr_bits] if ocr_bits else [])   # OCR first — raw signal before LM interpretation
                + vision_bits                          # then Vision LM description
                + ([er_bits] if er_bits else [])
                + [identity_bits, extracted_fields_bits, extracted_knowledge_bits,
                   semantic_chunks_bits, db_mappings_bits]
            )
            if not details:
                details = "<i>No diagram audit details captured</i>"

            rows.append(f"""
            <tr>
                <td>{html.escape(str(e.get('block_category') or 'Diagram'))}</td>
                <td>{meta_line}<br/><span style="color:#666;font-size:12px;">{store_line}</span></td>
                <td>
                    <details>
                        <summary>Show details</summary>
                        <div style="margin-top:8px;">{details}</div>
                    </details>
                </td>
            </tr>
            """)

        return f"""
        <h2>Diagram Audit (Vision & Caption)</h2>
        <p style="color:#666;">
            This section explains what the pipeline extracted for diagrams:
            captions from the document and the vision-model description (raw/masked).
        </p>
        <table>
            <tr>
                <th>Diagram Category</th>
                <th>Provenance</th>
                <th>Diagnostics</th>
            </tr>
            {''.join(rows)}
        </table>
        """


