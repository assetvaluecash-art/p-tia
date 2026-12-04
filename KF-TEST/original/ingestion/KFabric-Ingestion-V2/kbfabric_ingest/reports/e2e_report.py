"""E2E test report generator."""

import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from jinja2 import Template

from kbfabric_ingest.utils.logger import get_logger

logger = get_logger(__name__)


class E2EReportGenerator:
    """Generator for E2E test reports."""

    def __init__(self):
        """Initialize E2E report generator."""
        self.logger = get_logger(__name__)

    def generate(self, results: dict[str, Any], graph_paths: dict[str, str] | None = None, timing: dict[str, float] | None = None) -> str:
        """
        Generate comprehensive HTML report for E2E test results.
        
        Args:
            results: Dictionary containing all test results
            graph_paths: Optional dictionary mapping domain names to graph visualization paths
            timing: Optional dictionary with phase timing data (in minutes)
            
        Returns:
            Path to generated HTML report file
        """
        # Create reports/e2e directory
        reports_dir = Path("reports/e2e")
        reports_dir.mkdir(parents=True, exist_ok=True)
        
        # Generate timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        
        # Convert graph paths to relative paths (fix broken links)
        project_root = Path.cwd()
        if graph_paths:
            rel_graph_paths = {}
            reports_dir_abs = reports_dir.resolve()
            for domain, path in graph_paths.items():
                if path and not path.startswith("Error"):
                    path_obj = Path(path)
                    try:
                        # Convert to absolute path first (relative paths are relative to project root)
                        if path_obj.is_absolute():
                            abs_path = path_obj.resolve()
                        else:
                            # Relative path - resolve from project root
                            abs_path = (project_root / path_obj).resolve()
                        
                        # Now convert to relative path from reports/e2e directory
                        rel_path = os.path.relpath(str(abs_path), str(reports_dir_abs))
                        # Normalize path separators for HTML (use forward slashes)
                        rel_graph_paths[domain] = rel_path.replace("\\", "/")
                    except (ValueError, OSError) as e:
                        # If relative path fails, try manual construction
                        self.logger.warning(f"Could not convert graph path to relative: {path}, error: {e}")
                        path_str = str(path_obj).replace("\\", "/")
                        if path_str.startswith("reports/"):
                            # From reports/e2e/ to reports/kg_ingestion/ is ../kg_ingestion/
                            rel_graph_paths[domain] = "../" + path_str[8:]  # Remove "reports/" prefix
                        else:
                            rel_graph_paths[domain] = path_str
                else:
                    rel_graph_paths[domain] = path
            graph_paths = rel_graph_paths
        
        # Add graph paths to results if provided
        if graph_paths:
            if "verification" not in results:
                results["verification"] = {}
            if "neo4j" not in results["verification"]:
                results["verification"]["neo4j"] = {}
            results["verification"]["neo4j"]["graph_visualizations"] = graph_paths
        
        # Collect ingestion report paths and convert to relative paths
        # Also extract timestamps from report filenames
        ingestion_report_paths = {}
        ingestion_timestamps = {}
        reports_dir_abs = reports_dir.resolve()
        project_root = Path.cwd()
        
        if "ingestion" in results:
            for domain, summary in results["ingestion"].items():
                report_paths = summary.get("report_paths", {})
                if "html" in report_paths:
                    html_path = Path(report_paths["html"])
                    try:
                        # Convert to absolute path first (relative paths are relative to project root)
                        if html_path.is_absolute():
                            abs_path = html_path.resolve()
                        else:
                            # Relative path - resolve from project root
                            abs_path = (project_root / html_path).resolve()
                        
                        # Now convert to relative path from reports/e2e directory
                        rel_path = os.path.relpath(str(abs_path), str(reports_dir_abs))
                        # Normalize path separators for HTML (use forward slashes)
                        ingestion_report_paths[domain] = rel_path.replace("\\", "/")
                    except (ValueError, OSError) as e:
                        self.logger.warning(f"Could not convert ingestion path to relative: {report_paths['html']}, error: {e}")
                        # Fallback: try to construct relative path manually
                        # If path starts with 'reports/', assume it's relative to project root
                        path_str = str(html_path).replace("\\", "/")
                        if path_str.startswith("reports/"):
                            # From reports/e2e/ to reports/semantic_ingestion/ is ../semantic_ingestion/
                            ingestion_report_paths[domain] = "../" + path_str[8:]  # Remove "reports/" prefix
                        else:
                            ingestion_report_paths[domain] = path_str
                    
                    # Extract timestamp from filename (format: ingestion_YYYYMMDD_HHMMSS.html)
                    try:
                        filename = html_path.name
                        if filename.startswith("ingestion_") and filename.endswith(".html"):
                            timestamp_str = filename[11:-5]  # Remove "ingestion_" prefix and ".html" suffix
                            ingestion_timestamps[domain] = timestamp_str
                    except Exception:
                        pass  # If extraction fails, just skip timestamp
        
        results["ingestion_report_paths"] = ingestion_report_paths
        results["ingestion_timestamps"] = ingestion_timestamps
        
        # Load template
        template_str = self._get_report_template()
        template = Template(template_str)
        
        # Convert markdown in generated answers to HTML
        processed_results = self._process_results_for_markdown(results)
        
        # Generate HTML
        html_content = template.render(
            results=processed_results,
            timestamp=timestamp,
            report_dir=str(reports_dir.resolve()),
            timing=timing
        )
        
        # Save report
        report_path = reports_dir / f"e2e_test_report_{timestamp}.html"
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(html_content)
        
        self.logger.info(f"Generated E2E test report: {report_path}")
        return str(report_path)
    
    def _process_results_for_markdown(self, results: dict[str, Any]) -> dict[str, Any]:
        """
        Process results to convert markdown in generated answers to HTML.
        
        Args:
            results: Original results dictionary
            
        Returns:
            Processed results with markdown converted to HTML
        """
        import copy
        processed = copy.deepcopy(results)
        
        # Process QA results
        if "qa" in processed and "domain_questions" in processed["qa"]:
            for domain, questions in processed["qa"]["domain_questions"].items():
                for qa in questions:
                    if "generated_answer" in qa and qa["generated_answer"]:
                        qa["generated_answer_html"] = self._markdown_to_html(qa["generated_answer"])
        
        return processed
    
    def _markdown_to_html(self, text: str) -> str:
        """
        Convert basic markdown to HTML.
        
        Args:
            text: Markdown text
            
        Returns:
            HTML string
        """
        if not text:
            return ""
        
        html = text
        
        # Convert **bold** to <strong>
        html = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', html)
        
        # Convert *italic* to <em> (but not **bold**)
        html = re.sub(r'(?<!\*)\*([^*]+?)\*(?!\*)', r'<em>\1</em>', html)
        
        # Convert markdown tables (basic - lines starting with |)
        lines = html.split('\n')
        result_lines = []
        in_table = False
        table_rows = []
        
        for line in lines:
            stripped = line.strip()
            if stripped.startswith('|') and stripped.endswith('|'):
                # Table row
                if not in_table:
                    in_table = True
                    table_rows = []
                cells = [c.strip() for c in stripped[1:-1].split('|')]
                # Skip header separator row (|---|---|)
                if not all(c.replace('-', '').replace(':', '').strip() == '' for c in cells):
                    table_rows.append(cells)
            else:
                # End of table
                if in_table and table_rows:
                    result_lines.append('<table style="border-collapse: collapse; margin: 10px 0; width: 100%;">')
                    for i, row in enumerate(table_rows):
                        tag = 'th' if i == 0 else 'td'
                        result_lines.append('<tr>')
                        for cell in row:
                            result_lines.append(f'<{tag} style="border: 1px solid #ddd; padding: 8px; text-align: left;">{cell}</{tag}>')
                        result_lines.append('</tr>')
                    result_lines.append('</table>')
                    table_rows = []
                    in_table = False
                result_lines.append(line)
        
        # Handle table at end of text
        if in_table and table_rows:
            result_lines.append('<table style="border-collapse: collapse; margin: 10px 0; width: 100%;">')
            for i, row in enumerate(table_rows):
                tag = 'th' if i == 0 else 'td'
                result_lines.append('<tr>')
                for cell in row:
                    result_lines.append(f'<{tag} style="border: 1px solid #ddd; padding: 8px; text-align: left;">{cell}</{tag}>')
                result_lines.append('</tr>')
            result_lines.append('</table>')
        
        html = '\n'.join(result_lines)
        
        # Convert line breaks to <br> (but preserve existing HTML)
        html = html.replace('\n\n', '<br><br>')
        html = html.replace('\n', '<br>')
        
        # Clean up <br> tags that ended up inside HTML table structures
        # These break table rendering in browsers
        table_br_patterns = [
            (r'<table([^>]*)><br>', r'<table\1>'),
            (r'</table><br>', r'</table>'),
            (r'<tr><br>', r'<tr>'),
            (r'</tr><br>', r'</tr>'),
            (r'<th([^>]*)><br>', r'<th\1>'),
            (r'</th><br>', r'</th>'),
            (r'<td([^>]*)><br>', r'<td\1>'),
            (r'</td><br>', r'</td>'),
            (r'><br><tr', r'><tr'),
            (r'><br><th', r'><th'),
            (r'><br><td', r'><td'),
            (r'><br></tr', r'></tr'),
            (r'><br></table', r'></table'),
        ]
        for pattern, replacement in table_br_patterns:
            html = re.sub(pattern, replacement, html)
        
        return html

    def _get_report_template(self) -> str:
        """Get Jinja2 HTML report template."""
        return """<!DOCTYPE html>
<html>
<head>
    <title>Pulse Knowledge Fabric - E2E Test Report - {{ timestamp }}</title>
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }
        .container { max-width: 1600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
        h1 { color: #333; border-bottom: 3px solid #4CAF50; padding-bottom: 10px; margin-top: 0; }
        h2 { color: #555; margin-top: 40px; border-bottom: 2px solid #e0e0e0; padding-bottom: 8px; }
        h3 { color: #777; margin-top: 25px; }
        h4 { color: #888; margin-top: 20px; }
        .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 15px; margin: 20px 0; }
        .stat-card { background-color: #f9f9f9; padding: 15px; border-radius: 5px; border-left: 4px solid #4CAF50; }
        .stat-label { font-size: 13px; color: #666; text-transform: uppercase; letter-spacing: 0.5px; }
        .stat-value { font-size: 28px; font-weight: bold; color: #333; margin-top: 5px; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; }
        th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; font-size: 14px; }
        th { background-color: #4CAF50; color: white; font-weight: 600; font-size: 15px; }
        tr:hover { background-color: #f9f9f9; }
        .score-good { color: #2e7d32; font-weight: bold; }
        .score-medium { color: #f57c00; font-weight: bold; }
        .score-poor { color: #c62828; font-weight: bold; }
        .qa-item { margin: 25px 0; padding: 20px; background-color: #fafafa; border-radius: 5px; border-left: 4px solid #2196F3; }
        .source-badge { display: inline-block; padding: 4px 10px; border-radius: 3px; font-size: 11px; margin: 2px; font-weight: 500; }
        .source-weaviate { background-color: #e3f2fd; color: #1976d2; }
        .source-neo4j { background-color: #f3e5f5; color: #7b1fa2; }
        .source-both { background-color: #e8f5e9; color: #388e3c; }
        .negative-pass { color: #2e7d32; font-weight: bold; }
        .negative-fail { color: #c62828; font-weight: bold; }
        details { margin: 15px 0; }
        summary { cursor: pointer; font-weight: 600; color: #555; padding: 8px; background-color: #f0f0f0; border-radius: 3px; }
        summary:hover { background-color: #e0e0e0; }
        .answer-box { background-color: #e8f5e9; padding: 15px; border-radius: 5px; margin: 15px 0; border-left: 4px solid #4CAF50; }
        .comparison-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 15px 0; }
        .rank-up { color: #4CAF50; font-weight: bold; }
        .rank-down { color: #f57c00; font-weight: bold; }
        .full-content { max-height: 400px; overflow-y: auto; background-color: #f9f9f9; padding: 10px; border-radius: 3px; font-size: 12px; }
        pre { white-space: pre-wrap; word-wrap: break-word; }
        .pipeline-diagram { display: flex; align-items: center; justify-content: space-between; margin: 30px 0; padding: 20px; background-color: #f9f9f9; border-radius: 8px; flex-wrap: wrap; gap: 15px; }
        .pipeline-stage { flex: 1; min-width: 120px; text-align: center; padding: 15px; background-color: white; border-radius: 5px; border: 2px solid #4CAF50; }
        .pipeline-arrow { font-size: 24px; color: #4CAF50; font-weight: bold; }
        .pipeline-stage h4 { margin: 0 0 10px 0; color: #333; font-size: 14px; }
        .pipeline-stage .count { font-size: 20px; font-weight: bold; color: #4CAF50; }
        .reranking-summary { margin: 20px 0; padding: 15px; background-color: #e3f2fd; border-radius: 5px; border-left: 4px solid #2196F3; font-size: 15px; }
        .score-breakdown { margin: 10px 0; padding: 10px; background-color: #fff; border-left: 3px solid #4CAF50; border-radius: 3px; font-size: 13px; }
        .score-formula { font-family: 'Courier New', monospace; background-color: #f5f5f5; padding: 5px 8px; border-radius: 3px; font-size: 12px; }
        .test-type-badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 11px; font-weight: 600; margin-left: 10px; vertical-align: middle; }
        .test-type-change-impact { background-color: #ffebee; color: #c62828; }
        .test-type-customer-journey { background-color: #e3f2fd; color: #1565c0; }
        .test-type-edge-case { background-color: #fff3e0; color: #e65100; }
        .test-type-negative { background-color: #fce4ec; color: #ad1457; }
        .test-type-control { background-color: #e8f5e9; color: #2e7d32; }
        .test-type-regression { background-color: #f3e5f5; color: #6a1b9a; }
        .test-type-diagram { background-color: #e1bee7; color: #4a148c; }
        .test-type-compliance { background-color: #e0f7fa; color: #00695c; }
        .test-type-default { background-color: #f5f5f5; color: #616161; }
    </style>
</head>
<body>
    <div class="container">
        <h1>📊 Pulse Knowledge Fabric - E2E Test Report</h1>
        <p><strong>Generated:</strong> {{ timestamp }}</p>
        
        {% if timing %}
        <div style="background-color: #e3f2fd; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2196F3;">
            <h3 style="margin-top: 0; color: #1565c0;">⏱️ Execution Timing</h3>
            <table style="width: auto; min-width: 400px;">
                <tr><th>Phase</th><th>Duration</th></tr>
                {% if timing.ingestion_mins is defined %}
                <tr><td>Phase 1: Ingestion</td><td>{{ "%.1f"|format(timing.ingestion_mins) }} min</td></tr>
                {% endif %}
                {% if timing.verification_mins is defined %}
                <tr><td>Phase 2: Verification</td><td>{{ "%.1f"|format(timing.verification_mins) }} min</td></tr>
                {% endif %}
                {% if timing.retrieval_mins is defined %}
                <tr><td>Phase 3: Retrieval</td><td>{{ "%.1f"|format(timing.retrieval_mins) }} min</td></tr>
                {% endif %}
                {% if timing.ragas_mins is defined %}
                <tr><td>Phase 4: RAGAs Eval</td><td>{{ "%.1f"|format(timing.ragas_mins) }} min</td></tr>
                {% endif %}
                {% if timing.answers_mins is defined %}
                <tr><td>Phase 5: Answers</td><td>{{ "%.1f"|format(timing.answers_mins) }} min</td></tr>
                {% endif %}
                <tr style="font-weight: bold; background-color: #e8f5e9;">
                    <td>Total</td>
                    <td>{{ "%.1f"|format(timing.total_mins) }} min</td>
                </tr>
            </table>
        </div>
        {% endif %}
        
        <h2>1. Ingestion Summary</h2>
        {% for domain, summary in results.ingestion.items() %}
        <h3>{{ domain.replace('_', ' ').title() }}</h3>
        {% if summary.get('error') %}
        {% set error_msg = summary.get('error', 'Unknown error') %}
        {% set errors_list = summary.get('errors', []) %}
        {% set ollama_error_detail = '' %}
        {% for err in errors_list %}
            {% if err.get('error', '') %}
                {% set err_text = (err.get('error', '') | string | lower) %}
                {% if 'connection refused' in err_text or '10061' in err_text or '11434' in err_text or 'failed to establish' in err_text or 'max retries' in err_text %}
                    {% set ollama_error_detail = err.get('error', '') %}
                {% endif %}
            {% endif %}
        {% endfor %}
        {% if ollama_error_detail %}
        <div style="background-color: #fff3cd; padding: 20px; border-radius: 5px; border-left: 5px solid #ff9800; margin: 15px 0;">
            <h4 style="color: #f57c00; margin-top: 0;">⚠️ Ollama LLM Server Not Running</h4>
            <p style="margin: 10px 0; font-size: 14px; line-height: 1.6;">
                <strong>Root Cause:</strong> Ingestion failed because the Ollama LLM server is not accessible at <code>localhost:11434</code>.
            </p>
            <p style="margin: 10px 0; font-size: 14px; line-height: 1.6;">
                <strong>Impact:</strong> Information extraction (IE) cannot proceed without Ollama, so no blocks were enriched or stored.
            </p>
            <div style="background-color: #f5f5f5; padding: 12px; border-radius: 4px; margin: 15px 0; font-family: 'Courier New', monospace; font-size: 12px; overflow-x: auto;">
                <strong>Technical Details:</strong><br>
                {{ ollama_error_detail }}
            </div>
            <div style="background-color: #e8f5e9; padding: 12px; border-radius: 4px; margin: 15px 0;">
                <strong>💡 How to Fix:</strong>
                <ol style="margin: 10px 0; padding-left: 20px;">
                    <li>Start the Ollama server (check how Ollama is installed on your system)</li>
                    <li>Verify Ollama is running: <code>curl http://localhost:11434/api/tags</code></li>
                    <li>Ensure required models are loaded: <code>gpt-oss:20b-cloud</code> (for text IE) and <code>gemma3:12b-cloud</code> (for vision IE)</li>
                    <li>If models are missing, load them: <code>ollama pull gpt-oss:20b-cloud && ollama pull gemma3:12b-cloud</code></li>
                </ol>
            </div>
        </div>
        {% else %}
        <div style="background-color: #ffebee; padding: 15px; border-radius: 5px; color: #c62828;">
            <strong>❌ Error:</strong> {{ error_msg }}
            {% if errors_list %}
            <details style="margin-top: 10px;">
                <summary style="cursor: pointer; color: #c62828; font-weight: 600;">Show Error Details</summary>
                <div style="background-color: #f5f5f5; padding: 10px; margin-top: 10px; border-radius: 3px; font-family: 'Courier New', monospace; font-size: 12px; overflow-x: auto;">
                    {% for err in errors_list %}
                    <p><strong>Step:</strong> {{ err.get('step', 'unknown') }}</p>
                    <p><strong>Error:</strong> {{ err.get('error', 'Unknown error') }}</p>
                    {% if not loop.last %}<hr>{% endif %}
                    {% endfor %}
                </div>
            </details>
            {% endif %}
        </div>
        {% endif %}
        {% else %}
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Files</div>
                <div class="stat-value">{{ summary.get('total_files', 0) }}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Blocks</div>
                <div class="stat-value">{{ summary.get('total_blocks', 0) }}</div>
            </div>
        </div>
        {% if results.ingestion_report_paths.get(domain) %}
        <p>
            {% if results.ingestion_timestamps.get(domain) %}
            <strong>Ingestion Time:</strong> {{ results.ingestion_timestamps[domain] }} | 
            {% endif %}
            <a href="{{ results.ingestion_report_paths[domain] }}" target="_blank" style="color: #4CAF50; text-decoration: none; font-weight: 600;">📄 View Detailed Ingestion Report →</a>
        </p>
        {% endif %}
        {% endif %}
        {% endfor %}
        
        <h2>2. Verification Results</h2>
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Weaviate Classes</div>
                <div class="stat-value">{{ results.verification.weaviate | length - (1 if 'error' in results.verification.weaviate else 0) }}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Neo4j Domains</div>
                <div class="stat-value">{{ results.verification.neo4j.get('domain_totals', {}) | length }}</div>
            </div>
        </div>
        
        <h3>Weaviate Storage</h3>
        <table>
            <tr><th>Class</th><th>Count</th></tr>
            {% for class_name, data in results.verification.weaviate.items() %}
            {% if class_name != 'error' %}
            <tr><td>{{ class_name }}</td><td>{{ data.get('count', 0) }}</td></tr>
            {% endif %}
            {% endfor %}
        </table>
        
        <h3>Neo4j Graph Summary</h3>
        {% if results.verification.neo4j.get('node_breakdown') %}
        <div style="background-color: #f9f9f9; padding: 20px; border-radius: 8px; margin: 20px 0;">
            {% for domain, breakdown in results.verification.neo4j.node_breakdown.items() %}
            <div style="margin-bottom: 25px;">
                <h4 style="margin: 0 0 15px 0; color: #333;">{{ domain.replace('_', ' ').title() }}</h4>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 15px;">
                    <div style="background-color: #e3f2fd; padding: 15px; border-radius: 5px; border-left: 4px solid #1976d2;">
                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Block Nodes (structural)</div>
                        <div style="font-size: 28px; font-weight: bold; color: #1976d2;">{{ breakdown.get('Block', 0) }}</div>
                    </div>
                    <div style="background-color: #e8f5e9; padding: 15px; border-radius: 5px; border-left: 4px solid #388e3c;">
                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Entity Nodes (knowledge)</div>
                        <div style="font-size: 28px; font-weight: bold; color: #388e3c;">{{ breakdown.get('Entity', 0) }}</div>
                    </div>
                    <div style="background-color: #f3e5f5; padding: 15px; border-radius: 5px; border-left: 4px solid #7b1fa2;">
                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Document Nodes</div>
                        <div style="font-size: 28px; font-weight: bold; color: #7b1fa2;">{{ breakdown.get('Document', 0) }}</div>
                    </div>
                    <div style="background-color: #fff3e0; padding: 15px; border-radius: 5px; border-left: 4px solid #f57c00;">
                        <div style="font-size: 12px; color: #666; text-transform: uppercase;">Domain Root</div>
                        <div style="font-size: 28px; font-weight: bold; color: #f57c00;">{{ breakdown.get('DomainRoot', 0) }}</div>
                    </div>
                </div>
            </div>
            {% endfor %}
        </div>
        <details>
            <summary><strong>Detailed Node Labels</strong></summary>
            <table style="font-size: 13px;">
                <tr><th>Domain</th><th>Labels</th><th>Count</th></tr>
                {% if results.verification.neo4j.get('nodes_by_domain_detailed') %}
                {% for domain, labels in results.verification.neo4j.nodes_by_domain_detailed.items() %}
                {% for label, count in labels.items() %}
                <tr>
                    <td>{{ domain.replace('_', ' ').title() }}</td>
                    <td><code>{{ label }}</code></td>
                    <td>{{ count }}</td>
                </tr>
                {% endfor %}
                {% endfor %}
                {% endif %}
            </table>
        </details>
        {% else %}
        <table>
            <tr><th>Domain</th><th>Nodes</th></tr>
            {% if results.verification.neo4j.get('domain_totals') %}
            {% for domain, count in results.verification.neo4j.domain_totals.items() %}
            <tr><td>{{ domain.replace('_', ' ').title() }}</td><td>{{ count }}</td></tr>
            {% endfor %}
            {% else %}
            <tr><td colspan="2">No nodes found</td></tr>
            {% endif %}
        </table>
        {% endif %}
        
        {% if results.verification.neo4j.get('graph_visualizations') %}
        <h3>Graph Visualizations</h3>
        <ul>
            {% for domain, viz_path in results.verification.neo4j.graph_visualizations.items() %}
            {% if viz_path.startswith('Error') %}
            <li>{{ domain.replace('_', ' ').title() }}: <span style="color: #c62828;">{{ viz_path }}</span></li>
            {% else %}
            <li><a href="{{ viz_path }}" target="_blank" style="color: #4CAF50; text-decoration: none; font-weight: 600;">🔗 {{ domain.replace('_', ' ').title() }} Graph →</a></li>
            {% endif %}
            {% endfor %}
        </ul>
        {% endif %}
        
        {% if results.get('upsert_test') %}
        <h2>2.5. Upsert Verification</h2>
        {% set upsert = results.upsert_test %}
        {% if upsert.get('error') %}
        <div style="background-color: #ffebee; padding: 15px; border-radius: 5px; color: #c62828;">
            <strong>⚠️ Upsert Test Error:</strong> {{ upsert.error }}
        </div>
        {% else %}
        <div style="background-color: {% if upsert.get('upsert_passed', False) %}#e8f5e9{% else %}#fff3cd{% endif %}; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <h4>Lightweight Upsert Test Results</h4>
            <p><strong>Domain:</strong> {{ upsert.get('domain', 'N/A') }} | 
               <strong>Test Files:</strong> {{ upsert.get('test_files', []) | join(', ') }}</p>
            <table style="font-size: 14px;">
                <tr>
                    <th style="font-size: 15px;">Storage</th>
                    <th style="font-size: 15px;">First Run</th>
                    <th style="font-size: 15px;">Second Run</th>
                    <th style="font-size: 15px;">Status</th>
                </tr>
                {% for class_name, first_count in upsert.get('first_counts', {}).get('weaviate', {}).items() %}
                {% set second_count = upsert.get('second_counts', {}).get('weaviate', {}).get(class_name, 0) %}
                <tr>
                    <td><strong>Weaviate {{ class_name }}</strong></td>
                    <td>{{ first_count }}</td>
                    <td>{{ second_count }}</td>
                    <td>{% if first_count == second_count %}<span style="color: #2e7d32; font-weight: bold;">✓ PASS</span>{% else %}<span style="color: #c62828; font-weight: bold;">✗ FAIL (+{{ second_count - first_count }})</span>{% endif %}</td>
                </tr>
                {% endfor %}
                {% for domain_name, first_count in upsert.get('first_counts', {}).get('neo4j', {}).items() %}
                {% set second_count = upsert.get('second_counts', {}).get('neo4j', {}).get(domain_name, 0) %}
                <tr>
                    <td><strong>Neo4j {{ domain_name }}</strong></td>
                    <td>{{ first_count }}</td>
                    <td>{{ second_count }}</td>
                    <td>{% if first_count == second_count %}<span style="color: #2e7d32; font-weight: bold;">✓ PASS</span>{% else %}<span style="color: #c62828; font-weight: bold;">✗ FAIL (+{{ second_count - first_count }})</span>{% endif %}</td>
                </tr>
                {% endfor %}
            </table>
            {% if upsert.get('issues') %}
            <div style="margin-top: 10px; padding: 10px; background-color: #ffebee; border-radius: 3px;">
                <strong>Issues Found:</strong>
                <ul>
                    {% for issue in upsert.issues %}
                    <li>{{ issue }}</li>
                    {% endfor %}
                </ul>
            </div>
            {% endif %}
            <p style="margin-top: 10px;"><strong>Note:</strong> This lightweight test re-ingests 2-3 sample files to verify upsert prevents duplicates. Full upsert verification requires re-ingesting all files (see separate test).</p>
        </div>
        {% endif %}
        {% endif %}
        
        {% if results.ingestion %}
        <h2>2.6. PII Detection Summary</h2>
        {% for domain, summary in results.ingestion.items() %}
        {% if summary.get('pii_summary') %}
        <h3>{{ domain.replace('_', ' ').title() }}</h3>
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Total PII Detections</div>
                <div class="stat-value">{{ summary.pii_summary.values() | sum }}</div>
            </div>
            {% for entity_type, count in summary.pii_summary.items() %}
            <div class="stat-card">
                <div class="stat-label">{{ entity_type }}</div>
                <div class="stat-value">{{ count }}</div>
            </div>
            {% endfor %}
        </div>
        <p><a href="{{ results.ingestion_report_paths.get(domain, '') }}" target="_blank" style="color: #4CAF50; text-decoration: none; font-weight: 600;">📄 View Detailed PII Report (Before/After Examples) →</a></p>
        {% endif %}
        {% endfor %}
        {% endif %}
        
        <h2>3. Question-Answering Results</h2>
        {% for domain, questions in results.qa.get('domain_questions', {}).items() %}
        <h3>{{ domain.replace('_', ' ').title() }}</h3>
        {% for qa in questions %}
        <div class="qa-item">
            <h4>Q: {{ qa.question }}
            {% set test_type = qa.get('test_type', 'General') %}
            {% set type_class = test_type | lower | replace(' ', '-') | replace('_', '-') %}
            <span class="test-type-badge test-type-{% if type_class in ['change-impact', 'customer-journey', 'edge-case', 'negative', 'control', 'regression', 'diagram', 'compliance'] %}{{ type_class }}{% else %}default{% endif %}">{{ test_type }}</span>
            {% if qa.get('is_diagram_question', False) and test_type != 'Diagram Understanding' %}
            <span class="source-badge" style="background-color: #e1bee7; color: #4a148c;">DIAGRAM</span>
            {% endif %}
            </h4>
            <p><strong>Domain:</strong> {{ qa.get('detected_domain', 'N/A') }} | 
               <strong>Results:</strong> {{ qa.get('final_results_count', 0) }} | 
               <strong>Time:</strong> {{ "%.2f" | format(qa.get('retrieval_time_sec', 0)) }}s</p>
            
            {% if qa.get('generated_answer_html') %}
            <div class="answer-box">
                <h5>✅ Generated Answer:</h5>
                <div style="font-size: 14px; line-height: 1.6;">{{ qa.generated_answer_html | safe }}</div>
            </div>
            {% elif qa.get('generated_answer') %}
            <div class="answer-box">
                <h5>✅ Generated Answer:</h5>
                <div style="font-size: 14px; line-height: 1.6; white-space: pre-wrap;">{{ qa.generated_answer }}</div>
            </div>
            {% endif %}
            
            <details>
                <summary><strong>Retrieval Pipeline ({{ qa.get('semantic_chunks_count', 0) }} semantic + {{ qa.get('graph_results_count', 0) }} graph → {{ qa.get('fused_results_count', 0) }} fused → {{ qa.get('reranked_results_count', 0) }} reranked → {{ qa.get('final_results_count', 0) }} final)</strong></summary>
                
                {% if qa.get('source_breakdown') %}
                <h5>Source Breakdown</h5>
                <div style="margin: 10px 0; padding: 10px; background-color: #f0f0f0; border-radius: 5px; font-size: 14px;">
                    <strong>Weaviate-only:</strong> {{ qa.source_breakdown.get('weaviate_only', 0) }} | 
                    <strong>Neo4j-only:</strong> {{ qa.source_breakdown.get('neo4j_only', 0) }} | 
                    <strong>Both sources:</strong> {{ qa.source_breakdown.get('both', 0) }}
                </div>
                {% endif %}
                
                <h5>What Each Source Returns</h5>
                <div style="margin: 10px 0; padding: 10px; background-color: #e3f2fd; border-radius: 5px; font-size: 13px;">
                    <p><strong>Weaviate (Semantic Search):</strong> Returns <code>SemanticChunk</code> objects with: uuid, masked_text (full chunk), source_file, block_category, kg_node_type, score (similarity score). Uses vector similarity search with embedding vectors. <em>Provides content knowledge.</em></p>
                    <p><strong>Neo4j (Graph Search):</strong> Returns <code>GraphPath</code> objects representing relationship triplets. Format: <code>Node: {name} of Type: {type} - Relationship: {rel_type} - Node: {name} of Type: {type}</code>. Uses embedding similarity to find seed entities, then traverses relationships to find paths. <em>Provides structural knowledge.</em></p>
                    <p><strong>Fusion:</strong> Keeps chunks and paths as separate result types. Chunks provide detailed content, paths show how entities connect.</p>
                    <p><strong>Reranking:</strong> Chunks and paths are reranked separately using cross-encoder. Both contribute to the final answer.</p>
                </div>
                
                {% if qa.get('semantic_chunks') %}
                <details style="margin-top: 10px;">
                    <summary><strong>Semantic Results (Weaviate) - {{ qa.semantic_chunks | length }} returned</strong></summary>
                    <ol style="max-height: 300px; overflow-y: auto; font-size: 13px;">
                        {% for chunk in qa.semantic_chunks[:5] %}
                        <li style="margin: 5px 0; padding: 5px; background-color: #e3f2fd; border-left: 3px solid #1976d2;">
                            <strong>Score:</strong> {{ "%.3f" | format(chunk.score) }} | 
                            <strong>File:</strong> {{ chunk.source_file }} | 
                            <strong>Category:</strong> {{ chunk.block_category }}<br>
                            <div style="white-space: pre-wrap;">{{ chunk.text_full or chunk.text_preview }}</div>
                        </li>
                        {% endfor %}
                    </ol>
                </details>
                {% endif %}
                
                {% if qa.get('graph_results') %}
                <details style="margin-top: 10px;">
                    <summary><strong>Graph Paths (Neo4j) - {{ qa.graph_results | length }} paths returned</strong></summary>
                    <ol style="max-height: 300px; overflow-y: auto; font-size: 13px;">
                        {% for result in qa.graph_results[:10] %}
                        <li style="margin: 5px 0; padding: 8px; background-color: #f3e5f5; border-left: 3px solid #7b1fa2;">
                            {% if result.path_text %}
                            {# New path-based format #}
                            <strong>Score:</strong> {{ "%.3f" | format(result.score) }}<br>
                            <span style="font-family: 'Courier New', monospace; font-size: 12px; background-color: #e1bee7; padding: 3px 6px; border-radius: 3px;">{{ result.path_text }}</span>
                            {% else %}
                            {# Legacy node-based format (fallback) #}
                            <strong>Score:</strong> {{ "%.3f" | format(result.score) }} | 
                            <strong>Node Type:</strong> {{ result.node_type }} | 
                            <strong>Relationships:</strong> {{ result.relationships | length }}<br>
                            <div style="white-space: pre-wrap;">{{ result.node_properties.get('masked_text', '') if result.node_properties.get('masked_text') else 'No text content' }}</div>
                            {% endif %}
                        </li>
                        {% endfor %}
                    </ol>
                </details>
                {% endif %}
                
                {% if qa.get('fused_results') %}
                <details style="margin-top: 10px;">
                    <summary><strong>Fused Results - {{ qa.fused_results | length }} after fusion</strong></summary>
                    <ol style="max-height: 300px; overflow-y: auto; font-size: 13px;">
                        {% for fr in qa.fused_results[:5] %}
                        <li style="margin: 5px 0; padding: 5px; background-color: {% if fr.sources | length > 1 %}#e8f5e9{% else %}#fff3cd{% endif %}; border-left: 3px solid {% if fr.sources | length > 1 %}#388e3c{% else %}#f57c00{% endif %};">
                            <span class="source-badge source-{{ fr.sources[0] if fr.sources else 'unknown' }}">
                                {{ fr.sources | join(', ') }}
                            </span>
                            <strong>S:</strong> {{ "%.2f" | format(fr.semantic_score) if fr.semantic_score else 'N/A' }} | 
                            <strong>G:</strong> {{ "%.2f" | format(fr.graph_score) if fr.graph_score else 'N/A' }}<br>
                            <div style="white-space: pre-wrap;">{{ fr.content_full or fr.content_preview }}</div>
                        </li>
                        {% endfor %}
                    </ol>
                </details>
                {% endif %}
                
                {% if qa.get('reranking_comparison') %}
                <h4 style="font-size: 18px; color: #333; margin-top: 30px; border-bottom: 2px solid #4CAF50; padding-bottom: 8px;">Reranking Pipeline & Comparison</h4>
                
                <h5 style="font-size: 16px; color: #555; margin-top: 20px;">Reranking Strategy</h5>
                <div style="margin: 15px 0; padding: 15px; background-color: #f9f9f9; border-radius: 5px; font-size: 14px; line-height: 1.8;">
                    <p><strong>Stage 1 - Fusion:</strong> Merge semantic (Weaviate) + graph (Neo4j) results, deduplicate by chunk_id, track sources. <span class="score-formula">Boost: +0.2 if appears in both sources</span></p>
                    <p><strong>Stage 2 - Cross-Encoder:</strong> Rerank using sentence-transformers cross-encoder model for precise relevance scoring.</p>
                    <p><strong>Stage 3 - Final Ranking:</strong> Results ordered by cross-encoder score. <span class="score-formula">final_score = cross_encoder_score</span></p>
                </div>
                
                <h5 style="font-size: 16px; color: #555; margin-top: 25px;">Pipeline Flow</h5>
                <div class="pipeline-diagram">
                    <div class="pipeline-stage">
                        <h4>Semantic<br>(Weaviate)</h4>
                        <div class="count">{{ qa.get('semantic_chunks_count', 0) }}</div>
                    </div>
                    <div class="pipeline-arrow">+</div>
                    <div class="pipeline-stage">
                        <h4>Graph<br>(Neo4j)</h4>
                        <div class="count">{{ qa.get('graph_results_count', 0) }}</div>
                    </div>
                    <div class="pipeline-arrow">→</div>
                    <div class="pipeline-stage">
                        <h4>Fusion</h4>
                        <div class="count">{{ qa.get('fused_results_count', 0) }}</div>
                    </div>
                    <div class="pipeline-arrow">→</div>
                    <div class="pipeline-stage">
                        <h4>Cross-Encoder<br>Reranking</h4>
                        <div class="count">{{ qa.get('reranked_results_count', 0) }}</div>
                    </div>
                    <div class="pipeline-arrow">→</div>
                    <div class="pipeline-stage">
                        <h4>Final Results</h4>
                        <div class="count">{{ qa.get('final_results_count', 0) }}</div>
                    </div>
                </div>
                
                {% set rerank_stats = {'moved_up': 0, 'moved_down': 0, 'unchanged': 0} %}
                {% for item in qa.reranking_comparison.after_rerank %}
                    {% if item.rank_change > 0 %}
                        {% set _ = rerank_stats.update({'moved_up': rerank_stats.moved_up + 1}) %}
                    {% elif item.rank_change < 0 %}
                        {% set _ = rerank_stats.update({'moved_down': rerank_stats.moved_down + 1}) %}
                    {% else %}
                        {% set _ = rerank_stats.update({'unchanged': rerank_stats.unchanged + 1}) %}
                    {% endif %}
                {% endfor %}
                
                <div class="reranking-summary">
                    <strong>Reranking Summary:</strong> 
                    <span style="color: #4CAF50; font-weight: bold;">{{ rerank_stats.moved_up }} moved up</span> | 
                    <span style="color: #c62828; font-weight: bold;">{{ rerank_stats.moved_down }} moved down</span> | 
                    <span style="color: #666;">{{ rerank_stats.unchanged }} unchanged</span>
                </div>
                
                <h5 style="font-size: 16px; color: #555; margin-top: 25px;">Before/After Comparison</h5>
                <div class="comparison-grid">
                    <div>
                        <strong style="font-size: 15px;">Before Reranking (Fused)</strong>
                        <ol style="max-height: 400px; overflow-y: auto; font-size: 13px;">
                        {% for item in qa.reranking_comparison.before_rerank %}
                        <li style="margin: 8px 0; padding: 10px; background-color: #f5f5f5; border-left: 3px solid #2196F3;">
                            <strong style="font-size: 16px; color: #333;">#{{ item.rank }}</strong> | 
                            <span style="font-size: 13px;">S:{{ "%.2f" | format(item.semantic_score) if item.semantic_score else 'N/A' }}</span> | 
                            <span style="font-size: 13px;">G:{{ "%.2f" | format(item.graph_score) if item.graph_score else 'N/A' }}</span><br>
                            <div style="font-size: 12px; color: #666; white-space: pre-wrap;">{{ item.content_full or item.content_preview }}</div>
                        </li>
                        {% endfor %}
                        </ol>
                    </div>
                    <div>
                        <strong style="font-size: 15px;">After Reranking (Cross-Encoder)</strong>
                        <ol style="max-height: 400px; overflow-y: auto; font-size: 13px;">
                        {% for item in qa.reranking_comparison.after_rerank %}
                        <li style="margin: 8px 0; padding: 10px; background-color: {% if item.rank_change > 0 %}#e8f5e9{% elif item.rank_change < 0 %}#ffebee{% else %}#fff3cd{% endif %}; {% if item.rank_change > 0 %}border-left: 5px solid #4CAF50;{% elif item.rank_change < 0 %}border-left: 5px solid #c62828;{% else %}border-left: 4px solid #f57c00;{% endif %}">
                            <strong style="font-size: 16px; color: #333;">#{{ item.rank }}</strong>
                            {% if item.rank_change != 0 %}
                            <span class="{% if item.rank_change > 0 %}rank-up{% else %}rank-down{% endif %}" style="font-size: 16px; font-weight: bold; margin-left: 8px;">
                                {% if item.rank_change > 0 %}⬆️ +{{ item.rank_change }}{% else %}⬇️ {{ item.rank_change }}{% endif %}
                            </span>
                            {% else %}
                            <span style="color: #666; font-size: 14px; margin-left: 8px;">➡️ No change</span>
                            {% endif %}
                            <br>
                            <div class="score-breakdown">
                                <strong>Score:</strong> <span class="score-formula">{{ "%.3f" | format(item.cross_encoder_score) }}</span>
                            </div>
                            <div style="font-size: 12px; color: #666; white-space: pre-wrap;">{{ item.content_full or item.content_preview }}</div>
                        </li>
                        {% endfor %}
                        </ol>
                    </div>
                </div>
                {% endif %}
                
                <details style="margin-top: 15px;">
                    <summary>Top 5 Final Results</summary>
                    <ol style="max-height: 400px; overflow-y: auto;">
                    {% for result in qa.get('final_results', [])[:5] %}
                    <li style="margin: 10px 0; padding: 10px; background-color: #e3f2fd; border-radius: 3px;">
                        <span class="source-badge source-{{ result.sources[0] if result.sources else 'unknown' }}">
                            {{ result.sources | join(', ') }}
                        </span>
                        <strong>Rank {{ result.rank }}</strong> | 
                        Score: {{ "%.3f" | format(result.cross_encoder_score) }}<br>
                        <div class="full-content">{{ result.content }}</div>
                    </li>
                    {% endfor %}
                    </ol>
                </details>
            </details>
        </div>
        {% endfor %}
        {% endfor %}
        
        <h2>4. Negative Test Cases</h2>
        <table>
            <tr><th>Query</th><th>Results</th><th>Top Score</th><th>Status</th></tr>
            {% for query, data in results.qa.get('negative_queries', {}).items() %}
            <tr>
                <td>{{ query }}</td>
                <td>{{ data.get('result_count', 0) }}</td>
                <td>{{ "%.3f" | format(data.get('top_score', 0.0)) }}</td>
                <td>
                    {% if data.get('passed', False) %}
                    <span class="negative-pass">✅ PASS</span>
                    {% else %}
                    <span class="negative-fail">❌ FAIL</span>
                    {% endif %}
                </td>
            </tr>
            {% endfor %}
        </table>
        
        <h2>5. RAGAs Evaluation</h2>
        {% if results.ragas.get('overall_scores') %}
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Faithfulness</div>
                <div class="stat-value {{ 'score-good' if results.ragas.overall_scores.faithfulness > 0.7 else ('score-medium' if results.ragas.overall_scores.faithfulness > 0.5 else 'score-poor') }}">
                    {{ "%.3f" | format(results.ragas.overall_scores.faithfulness) }}
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Answer Relevancy</div>
                <div class="stat-value {{ 'score-good' if results.ragas.overall_scores.answer_relevancy > 0.7 else ('score-medium' if results.ragas.overall_scores.answer_relevancy > 0.5 else 'score-poor') }}">
                    {{ "%.3f" | format(results.ragas.overall_scores.answer_relevancy) }}
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Context Precision</div>
                <div class="stat-value {{ 'score-good' if results.ragas.overall_scores.context_precision > 0.7 else ('score-medium' if results.ragas.overall_scores.context_precision > 0.5 else 'score-poor') }}">
                    {{ "%.3f" | format(results.ragas.overall_scores.context_precision) }}
                </div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Context Recall</div>
                <div class="stat-value">
                    {% if results.ragas.overall_scores.context_recall is none or (results.ragas.overall_scores.context_recall != results.ragas.overall_scores.context_recall) %}
                    N/A (NaN)
                    {% else %}
                    {{ "%.3f" | format(results.ragas.overall_scores.context_recall) }}
                    {% endif %}
                </div>
            </div>
        </div>
        
        {# Score Explanations and RAGAS Improvement Strategies sections removed - were showing stale/confusing info #}
        
        {% if results.ragas.get('per_question_scores') %}
        <details>
            <summary><strong>Per-Question Scores</strong></summary>
            <table>
                <tr>
                    <th>Question</th>
                    <th>Test Type</th>
                    <th>Domain</th>
                    <th>Faithfulness</th>
                    <th>Answer Relevancy</th>
                    <th>Context Precision</th>
                    <th>Context Recall</th>
                </tr>
                {% for q_score in results.ragas.per_question_scores %}
                <tr>
                    <td style="max-width: 250px; white-space: pre-wrap;">{{ q_score.question }}</td>
                    <td>
                        {% set test_type = q_score.get('test_type', 'General') %}
                        {% set type_class = test_type | lower | replace(' ', '-') | replace('_', '-') %}
                        <span class="test-type-badge test-type-{% if type_class in ['change-impact', 'customer-journey', 'edge-case', 'negative', 'control', 'regression', 'diagram', 'compliance'] %}{{ type_class }}{% else %}default{% endif %}" style="font-size: 10px; padding: 2px 6px;">{{ test_type }}</span>
                    </td>
                    <td>{{ q_score.domain }}</td>
                    <td>{{ "%.3f" | format(q_score.faithfulness) if q_score.faithfulness is not none else "N/A" }}</td>
                    <td>{{ "%.3f" | format(q_score.answer_relevancy) if q_score.answer_relevancy is not none else "N/A" }}</td>
                    <td>{{ "%.3f" | format(q_score.context_precision) if q_score.context_precision is not none else "N/A" }}</td>
                    <td>{{ "%.3f" | format(q_score.context_recall) if q_score.context_recall is not none and q_score.context_recall == q_score.context_recall else "N/A" }}</td>
                </tr>
                {% endfor %}
            </table>
        </details>
        {% endif %}
        {% else %}
        <p style="color: #f57c00;">⚠️ RAGAs evaluation not available: {{ results.ragas.get('error', 'unknown error') }}</p>
        {% endif %}
    </div>
</body>
</html>"""


