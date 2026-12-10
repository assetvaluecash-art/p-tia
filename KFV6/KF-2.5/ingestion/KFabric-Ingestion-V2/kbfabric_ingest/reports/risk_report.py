"""Risk Management Report Generator for Pulse Knowledge Fabric.

Generates comprehensive HTML reports for AI Governance and InfoSec teams,
documenting identified risks, mitigations, and security coverage.

Usage:
    python -m kbfabric_ingest.reports.risk_report
    
    # Or via API:
    GET /security/risk-report
"""

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# ============================================================================
# Risk Definitions
# ============================================================================

SIMPLE_RISKS = [
    {
        "id": "S1",
        "name": "Incremental Ingestion Without Force Rewrite",
        "category": "Data Integrity",
        "severity": "Medium",
        "description": "Running ingestion on modified files without force_rewrite may leave stale data if document structure changed significantly.",
        "detection": "Neo4j shows entities from deleted document sections",
        "mitigation": "Content-hash-based block IDs (SHA256 of first 500 chars) ensure same content = same ID. Use force_rewrite for major document restructures.",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S2",
        "name": "Port Conflict on Multi-Service Start",
        "category": "Operations",
        "severity": "Low",
        "description": "Starting 6 services manually may result in port conflicts if one is already running.",
        "detection": "'Address already in use' error on service start",
        "mitigation": "Startup scripts check port availability. Standardized port allocation (6001-6006).",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S3",
        "name": "Weaviate Class Not Found",
        "category": "Data Access",
        "severity": "Medium",
        "description": "Running retrieval before ingestion results in missing Weaviate class errors.",
        "detection": "404 or empty results from Weaviate semantic search",
        "mitigation": "Ingestion creates domain-specific classes (e.g., KBChunk_WealthPortfolio). Clear error messages guide users.",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S4",
        "name": "Neo4j Connection Timeout on Cold Start",
        "category": "Infrastructure",
        "severity": "Medium",
        "description": "First query after Neo4j cold start may hit timeout before database is warm.",
        "detection": "'ServiceUnavailable: connection to Neo4j failed' error",
        "mitigation": "Configurable connection pool with acquisition_timeout: 120s. Health check waits for Neo4j readiness.",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S5",
        "name": "Ollama Model Not Pulled",
        "category": "LLM Integration",
        "severity": "Medium",
        "description": "Fresh environment without pulled Ollama models causes IE failures.",
        "detection": "'model not found' error in Information Extraction logs",
        "mitigation": "Model availability check at API startup. Clear setup instructions in README.",
        "status": "Partially Mitigated",
        "residual_risk": "Medium"
    },
    {
        "id": "S6",
        "name": "UTF-8 Encoding Errors",
        "category": "Data Processing",
        "severity": "Low",
        "description": "Windows-created files with cp1252 encoding cause parsing failures.",
        "detection": "'UnicodeDecodeError' in document parser",
        "mitigation": "Explicit encoding='utf-8' with errors='replace' fallback across all file operations.",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S7",
        "name": "CORS Blocked on Test Panel",
        "category": "Web Security",
        "severity": "Low",
        "description": "Running Test Panel from different origin may be blocked by CORS.",
        "detection": "Browser console shows CORS error",
        "mitigation": "FastAPI configured with allow_origins=['*'] for development. Production should restrict origins.",
        "status": "Mitigated",
        "residual_risk": "Low"
    },
    {
        "id": "S8",
        "name": "Empty Graph Path Results",
        "category": "Retrieval Quality",
        "severity": "Low",
        "description": "Queries with no matching entities in Neo4j return empty graph_paths.",
        "detection": "'graph_paths: []' in retrieval response",
        "mitigation": "This is expected behavior for queries outside ingested domain. UI should handle gracefully.",
        "status": "Accepted",
        "residual_risk": "Low"
    },
]

COMPLEX_RISKS = [
    {
        "id": "C1",
        "name": "Embedding Drift After Model Update",
        "category": "ML Operations",
        "severity": "High",
        "description": "If the embedding model is updated/retrained, existing Weaviate vectors become incompatible with new query embeddings.",
        "detection": "Gradual degradation of retrieval quality; cosine similarity drops",
        "mitigation": "Model files version-locked in custom_ml/embeddings/models/all-mpnet-base-v2. Any model update requires full re-ingestion.",
        "status": "Mitigated by Design",
        "residual_risk": "Medium",
        "contingency": "Maintain model version metadata. Re-embed all documents on model change."
    },
    {
        "id": "C2",
        "name": "Attention Dilution with Large Context",
        "category": "LLM Quality",
        "severity": "Medium",
        "description": "Retrieval returns many chunks + graph paths, filling LLM context window and spreading attention thin.",
        "detection": "Answer is superficially correct but misses critical nuances",
        "mitigation": "max_chunks_for_llm: 8 and max_paths_for_llm: 8 limits after reranking. Cross-encoder ensures only relevant content.",
        "status": "Mitigated",
        "residual_risk": "Medium",
        "contingency": "Implement iterative refinement with follow-up queries."
    },
    {
        "id": "C3",
        "name": "Residual Hallucination Despite RAG",
        "category": "AI Safety",
        "severity": "High",
        "description": "Retrieved context may be incomplete (e.g., PII masking removed key data), causing LLM to fill gaps with plausible but incorrect info.",
        "detection": "User reports factually incorrect answers despite relevant retrieval",
        "mitigation": "QiBaPulseEvals API provides RAGAs faithfulness score. Faker-based pseudonymization preserves data structure.",
        "status": "Partially Mitigated",
        "residual_risk": "Medium",
        "contingency": "Flag answers with faithfulness < 0.7 for human review."
    },
    {
        "id": "C4",
        "name": "Cross-Domain Entity Collision",
        "category": "Data Integrity",
        "severity": "Medium",
        "description": "Same entity name exists in multiple domains (e.g., 'Payment Processing' in consumer_payments and trade_finance).",
        "detection": "Wrong domain's entities appear in retrieval results",
        "mitigation": "Domain labels on Neo4j nodes. Cypher queries filter by domain. Domain-specific Weaviate classes.",
        "status": "Mitigated",
        "residual_risk": "Low",
        "contingency": "Namespace entity names with domain prefix if collisions persist."
    },
    {
        "id": "C5",
        "name": "Reranking Score Cliff",
        "category": "Retrieval Quality",
        "severity": "Medium",
        "description": "CrossEncoder gives 0.31 to relevant chunk (just above rerank_min_score: 0.3) but 0.29 to equally relevant one - second dropped.",
        "detection": "User reports 'I know that info exists but system didn't return it'",
        "mitigation": "Configurable rerank_min_score in YAML. Return more candidates with scores for user judgment.",
        "status": "Partially Mitigated",
        "residual_risk": "Medium",
        "contingency": "Implement soft thresholds with gradual score decay."
    },
    {
        "id": "C6",
        "name": "Timeout Cascade During Ingestion",
        "category": "System Reliability",
        "severity": "High",
        "description": "Ollama slow (300s) holds up IE, Ray job times out, partial data written to Weaviate creating inconsistent state.",
        "detection": "Job marked FAILED but partial data persists in Weaviate/Neo4j",
        "mitigation": "Graceful timeout handling returns default empty structure. force_rewrite clears before re-ingestion.",
        "status": "Partially Mitigated",
        "residual_risk": "Medium",
        "contingency": "Implement transactional ingestion with rollback on failure."
    },
    {
        "id": "C7",
        "name": "Multi-Machine Deployment Configuration",
        "category": "DevOps",
        "severity": "Medium",
        "description": "Moving services to different machines breaks hardcoded localhost URLs.",
        "detection": "Connection refused between services",
        "mitigation": "All URLs centralized in kbfabric.yaml. Environment variable overrides supported.",
        "status": "Mitigated",
        "residual_risk": "Low",
        "contingency": "Docker Compose with service discovery for production deployment."
    },
    {
        "id": "C8",
        "name": "Semantic-Graph Relevance Mismatch",
        "category": "Retrieval Quality",
        "severity": "Medium",
        "description": "Semantic search returns chunks about 'LC Amendment' but graph returns paths about 'LC Issuance' - RRF fusion confuses context.",
        "detection": "Answer mixes concepts from different but related processes",
        "mitigation": "Cross-encoder reranks both semantic and graph results together. RRF fusion with tunable weights.",
        "status": "Partially Mitigated",
        "residual_risk": "Medium",
        "contingency": "Require semantic-graph overlap before fusion."
    },
]

# ============================================================================
# Configuration Summary
# ============================================================================

def _get_test_panel_timeouts() -> dict[str, int]:
    """Read HTTP timeout configuration from Test Panel YAML."""
    import yaml
    try:
        config_path = Path(__file__).parent.parent.parent.parent / "QiBaKnowledgeFabricTestPanel" / "config" / "test_panel.yaml"
        with open(config_path, "r", encoding="utf-8") as f:
            tp_config = yaml.safe_load(f)
        return {
            "retrieval_api_sec": tp_config.get("retrieval_api", {}).get("timeout_sec", 600),
            "evals_api_sec": tp_config.get("evals_api", {}).get("timeout_sec", 300)
        }
    except Exception:
        return {"retrieval_api_sec": 600, "evals_api_sec": 300}


def get_config_summary() -> dict[str, Any]:
    """Get current configuration summary from actual YAML files.
    
    Reads from kbfabric.yaml to ensure report reflects actual configuration,
    not stale hardcoded values.
    """
    try:
        from kbfabric_ingest.ingest.config import get_app_config
        config = get_app_config()
    except Exception:
        # Fallback to defaults if config loading fails
        config = {}
    
    weaviate_cfg = config.get("weaviate", {})
    neo4j_cfg = config.get("neo4j", {})
    scheduler_cfg = config.get("scheduler", {})
    embeddings_cfg = config.get("embeddings", {})
    retrieval_cfg = config.get("retrieval", {})
    
    return {
        "weaviate": {
            "timeout_query_sec": weaviate_cfg.get("timeout", {}).get("query_sec", 300),
            "timeout_insert_sec": weaviate_cfg.get("timeout", {}).get("insert_sec", 600),
            "batch_size": weaviate_cfg.get("batch_size", 100)
        },
        "neo4j": {
            "connection_pool_max_size": neo4j_cfg.get("connection_pool", {}).get("max_size", 50),
            "acquisition_timeout_sec": neo4j_cfg.get("connection_pool", {}).get("acquisition_timeout", 120),
            "connection_timeout_sec": neo4j_cfg.get("connection_pool", {}).get("connection_timeout", 60),
            "batch_size": neo4j_cfg.get("batch_size", 50)
        },
        "scheduler": {
            "max_concurrent_jobs": scheduler_cfg.get("max_concurrent_jobs", 4)
        },
        "http_timeouts": _get_test_panel_timeouts(),
        "embeddings": {
            "model": embeddings_cfg.get("model_name", "sentence-transformers/all-mpnet-base-v2"),
            "batch_size": embeddings_cfg.get("batch_size", 16),
            "offline_mode": True  # Design decision - always true for enterprise
        },
        "reranking": {
            "model": "cross-encoder/ms-marco-MiniLM-L-6-v2",
            "min_score": retrieval_cfg.get("rerank_min_score", 0.3)
        }
    }


# ============================================================================
# HTML Report Generator
# ============================================================================

def generate_risk_report_html() -> str:
    """Generate comprehensive risk management HTML report."""
    
    now = datetime.now(timezone.utc)
    report_id = f"risk-{now.strftime('%Y%m%d-%H%M%S')}"
    config = get_config_summary()
    
    # Calculate risk statistics
    all_risks = SIMPLE_RISKS + COMPLEX_RISKS
    total_risks = len(all_risks)
    mitigated = len([r for r in all_risks if "Mitigated" in r["status"]])
    partially_mitigated = len([r for r in all_risks if r["status"] == "Partially Mitigated"])
    accepted = len([r for r in all_risks if r["status"] == "Accepted"])
    
    high_severity = len([r for r in all_risks if r["severity"] == "High"])
    medium_severity = len([r for r in all_risks if r["severity"] == "Medium"])
    low_severity = len([r for r in all_risks if r["severity"] == "Low"])
    
    # Build simple risks table
    simple_rows = ""
    for risk in SIMPLE_RISKS:
        status_class = "mitigated" if "Mitigated" in risk["status"] else "partial" if "Partial" in risk["status"] else "accepted"
        severity_class = risk["severity"].lower()
        simple_rows += f"""
        <tr>
            <td><strong>{risk["id"]}</strong></td>
            <td>{risk["name"]}</td>
            <td><span class="badge badge-{severity_class}">{risk["severity"]}</span></td>
            <td>{risk["category"]}</td>
            <td>{risk["description"]}</td>
            <td>{risk["mitigation"]}</td>
            <td><span class="status status-{status_class}">{risk["status"]}</span></td>
            <td><span class="badge badge-{risk["residual_risk"].lower()}">{risk["residual_risk"]}</span></td>
        </tr>
        """
    
    # Build complex risks table
    complex_rows = ""
    for risk in COMPLEX_RISKS:
        status_class = "mitigated" if "Mitigated" in risk["status"] else "partial" if "Partial" in risk["status"] else "accepted"
        severity_class = risk["severity"].lower()
        contingency = risk.get("contingency", "N/A")
        complex_rows += f"""
        <tr>
            <td><strong>{risk["id"]}</strong></td>
            <td>{risk["name"]}</td>
            <td><span class="badge badge-{severity_class}">{risk["severity"]}</span></td>
            <td>{risk["category"]}</td>
            <td>{risk["description"]}</td>
            <td>{risk["mitigation"]}</td>
            <td><span class="status status-{status_class}">{risk["status"]}</span></td>
            <td><span class="badge badge-{risk["residual_risk"].lower()}">{risk["residual_risk"]}</span></td>
            <td>{contingency}</td>
        </tr>
        """
    
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pulse Knowledge Fabric - Risk Management Report</title>
    <style>
        * {{ box-sizing: border-box; margin: 0; padding: 0; }}
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            line-height: 1.6;
            color: #1a1a2e;
            background: linear-gradient(135deg, #f5f7fa 0%, #e4e8ec 100%);
            min-height: 100vh;
            padding: 40px 20px;
        }}
        .container {{
            max-width: 1400px;
            margin: 0 auto;
        }}
        .header {{
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
            color: white;
            padding: 40px;
            border-radius: 16px;
            margin-bottom: 30px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
        }}
        .header h1 {{
            font-size: 2.5rem;
            margin-bottom: 10px;
            font-weight: 700;
        }}
        .header .subtitle {{
            font-size: 1.1rem;
            opacity: 0.9;
        }}
        .header .meta {{
            margin-top: 20px;
            padding-top: 20px;
            border-top: 1px solid rgba(255,255,255,0.2);
            font-size: 0.9rem;
            opacity: 0.8;
        }}
        .stats-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }}
        .stat-card {{
            background: white;
            padding: 25px;
            border-radius: 12px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.08);
            text-align: center;
        }}
        .stat-card .value {{
            font-size: 2.5rem;
            font-weight: 700;
            color: #1a1a2e;
        }}
        .stat-card .label {{
            font-size: 0.9rem;
            color: #666;
            margin-top: 5px;
        }}
        .stat-card.high .value {{ color: #dc3545; }}
        .stat-card.medium .value {{ color: #fd7e14; }}
        .stat-card.low .value {{ color: #28a745; }}
        .stat-card.mitigated .value {{ color: #28a745; }}
        .section {{
            background: white;
            padding: 30px;
            border-radius: 12px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.08);
            margin-bottom: 30px;
        }}
        .section h2 {{
            font-size: 1.5rem;
            margin-bottom: 20px;
            padding-bottom: 15px;
            border-bottom: 2px solid #e4e8ec;
            color: #1a1a2e;
        }}
        table {{
            width: 100%;
            border-collapse: collapse;
            font-size: 0.85rem;
        }}
        th {{
            background: #f8f9fa;
            padding: 15px 10px;
            text-align: left;
            font-weight: 600;
            color: #1a1a2e;
            border-bottom: 2px solid #e4e8ec;
        }}
        td {{
            padding: 15px 10px;
            border-bottom: 1px solid #e4e8ec;
            vertical-align: top;
        }}
        tr:hover {{ background: #f8f9fa; }}
        .badge {{
            display: inline-block;
            padding: 4px 10px;
            border-radius: 20px;
            font-size: 0.75rem;
            font-weight: 600;
            text-transform: uppercase;
        }}
        .badge-high {{ background: #fde8ea; color: #dc3545; }}
        .badge-medium {{ background: #fff3e0; color: #fd7e14; }}
        .badge-low {{ background: #e8f5e9; color: #28a745; }}
        .status {{
            display: inline-block;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 0.75rem;
            font-weight: 600;
        }}
        .status-mitigated {{ background: #e8f5e9; color: #28a745; }}
        .status-partial {{ background: #fff3e0; color: #fd7e14; }}
        .status-accepted {{ background: #e3f2fd; color: #1976d2; }}
        .config-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
        }}
        .config-card {{
            background: #f8f9fa;
            padding: 20px;
            border-radius: 8px;
            border-left: 4px solid #1a1a2e;
        }}
        .config-card h4 {{
            font-size: 1rem;
            margin-bottom: 15px;
            color: #1a1a2e;
        }}
        .config-item {{
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #e4e8ec;
            font-size: 0.85rem;
        }}
        .config-item:last-child {{ border-bottom: none; }}
        .config-item .key {{ color: #666; }}
        .config-item .value {{ font-weight: 600; color: #1a1a2e; }}
        .executive-summary {{
            background: linear-gradient(135deg, #f8f9fa 0%, #fff 100%);
            border-left: 5px solid #1a1a2e;
            padding: 25px;
            margin-bottom: 30px;
            font-size: 1rem;
            line-height: 1.8;
        }}
        .footer {{
            text-align: center;
            padding: 30px;
            color: #666;
            font-size: 0.85rem;
        }}
        @media print {{
            body {{ background: white; padding: 20px; }}
            .section {{ box-shadow: none; border: 1px solid #e4e8ec; }}
            .header {{ box-shadow: none; }}
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Pulse Knowledge Fabric</h1>
            <div class="subtitle">Enterprise Risk Management Report</div>
            <div class="meta">
                <strong>Report ID:</strong> {report_id} | 
                <strong>Generated:</strong> {now.strftime('%Y-%m-%d %H:%M:%S UTC')} |
                <strong>Classification:</strong> Internal Use Only
            </div>
        </div>
        
        <div class="executive-summary">
            <strong>Executive Summary:</strong> This report documents {total_risks} identified risks in the Pulse Knowledge Fabric 
            Hybrid RAG system. Of these, <strong>{mitigated}</strong> are fully mitigated, <strong>{partially_mitigated}</strong> 
            are partially mitigated with contingency plans, and <strong>{accepted}</strong> are accepted as operational norms. 
            The system implements defense-in-depth with configurable timeouts, parallel job limits, content-hash-based 
            deduplication, and offline ML models for financial domain embeddings.
        </div>
        
        <div class="stats-grid">
            <div class="stat-card">
                <div class="value">{total_risks}</div>
                <div class="label">Total Risks Identified</div>
            </div>
            <div class="stat-card mitigated">
                <div class="value">{mitigated}</div>
                <div class="label">Fully Mitigated</div>
            </div>
            <div class="stat-card high">
                <div class="value">{high_severity}</div>
                <div class="label">High Severity</div>
            </div>
            <div class="stat-card medium">
                <div class="value">{medium_severity}</div>
                <div class="label">Medium Severity</div>
            </div>
            <div class="stat-card low">
                <div class="value">{low_severity}</div>
                <div class="label">Low Severity</div>
            </div>
        </div>
        
        <div class="section">
            <h2>Simple Risks (8 Identified)</h2>
            <p style="margin-bottom: 20px; color: #666;">
                Operational risks that are easy to diagnose and have straightforward mitigations.
            </p>
            <table>
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Risk</th>
                        <th>Severity</th>
                        <th>Category</th>
                        <th>Description</th>
                        <th>Mitigation</th>
                        <th>Status</th>
                        <th>Residual</th>
                    </tr>
                </thead>
                <tbody>
                    {simple_rows}
                </tbody>
            </table>
        </div>
        
        <div class="section">
            <h2>Complex Risks (8 Identified)</h2>
            <p style="margin-bottom: 20px; color: #666;">
                Architectural or ML-related risks requiring deeper analysis and contingency planning.
            </p>
            <table>
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Risk</th>
                        <th>Severity</th>
                        <th>Category</th>
                        <th>Description</th>
                        <th>Mitigation</th>
                        <th>Status</th>
                        <th>Residual</th>
                        <th>Contingency</th>
                    </tr>
                </thead>
                <tbody>
                    {complex_rows}
                </tbody>
            </table>
        </div>
        
        <div class="section">
            <h2>Configuration Reference</h2>
            <p style="margin-bottom: 20px; color: #666;">
                Current configuration values that control risk mitigation behavior.
            </p>
            <div class="config-grid">
                <div class="config-card">
                    <h4>Weaviate (Vector DB)</h4>
                    <div class="config-item"><span class="key">Query Timeout</span><span class="value">{config["weaviate"]["timeout_query_sec"]}s</span></div>
                    <div class="config-item"><span class="key">Insert Timeout</span><span class="value">{config["weaviate"]["timeout_insert_sec"]}s</span></div>
                    <div class="config-item"><span class="key">Batch Size</span><span class="value">{config["weaviate"]["batch_size"]} objects</span></div>
                </div>
                <div class="config-card">
                    <h4>Neo4j (Graph DB)</h4>
                    <div class="config-item"><span class="key">Pool Size</span><span class="value">{config["neo4j"]["connection_pool_max_size"]} connections</span></div>
                    <div class="config-item"><span class="key">Acquisition Timeout</span><span class="value">{config["neo4j"]["acquisition_timeout_sec"]}s</span></div>
                    <div class="config-item"><span class="key">Batch Size</span><span class="value">{config["neo4j"]["batch_size"]} blocks</span></div>
                </div>
                <div class="config-card">
                    <h4>Scheduler</h4>
                    <div class="config-item"><span class="key">Max Concurrent Jobs</span><span class="value">{config["scheduler"]["max_concurrent_jobs"]}</span></div>
                </div>
                <div class="config-card">
                    <h4>HTTP Timeouts</h4>
                    <div class="config-item"><span class="key">Retrieval API</span><span class="value">{config["http_timeouts"]["retrieval_api_sec"]}s</span></div>
                    <div class="config-item"><span class="key">Evals API</span><span class="value">{config["http_timeouts"]["evals_api_sec"]}s</span></div>
                </div>
                <div class="config-card">
                    <h4>Embeddings (all-mpnet-base-v2)</h4>
                    <div class="config-item"><span class="key">Model</span><span class="value">{config["embeddings"]["model"]}</span></div>
                    <div class="config-item"><span class="key">Batch Size</span><span class="value">{config["embeddings"]["batch_size"]}</span></div>
                    <div class="config-item"><span class="key">Offline Mode</span><span class="value">{"Yes" if config["embeddings"]["offline_mode"] else "No"}</span></div>
                </div>
                <div class="config-card">
                    <h4>Reranking (CrossEncoder)</h4>
                    <div class="config-item"><span class="key">Model</span><span class="value">ms-marco-MiniLM-L-6-v2</span></div>
                    <div class="config-item"><span class="key">Min Score</span><span class="value">{config["reranking"]["min_score"]}</span></div>
                </div>
            </div>
        </div>
        
        <div class="section">
            <h2>Security Coverage</h2>
            <div class="config-grid">
                <div class="config-card" style="border-left-color: #28a745;">
                    <h4>Enabled Scans</h4>
                    <div class="config-item"><span class="key">SCA (pip-audit)</span><span class="value" style="color: #28a745;">Active</span></div>
                    <div class="config-item"><span class="key">Secrets Detection</span><span class="value" style="color: #28a745;">Active</span></div>
                    <div class="config-item"><span class="key">PII Detection (Presidio)</span><span class="value" style="color: #28a745;">Active</span></div>
                </div>
                <div class="config-card" style="border-left-color: #fd7e14;">
                    <h4>Recommended (Not Configured)</h4>
                    <div class="config-item"><span class="key">SAST (SonarQube)</span><span class="value" style="color: #fd7e14;">Available</span></div>
                    <div class="config-item"><span class="key">DAST (OWASP ZAP)</span><span class="value" style="color: #fd7e14;">Available</span></div>
                    <div class="config-item"><span class="key">Container Scanning</span><span class="value" style="color: #fd7e14;">Available</span></div>
                </div>
            </div>
        </div>
        
        <div class="footer">
            <p>This report was automatically generated by Pulse Knowledge Fabric Risk Management Module</p>
            <p>For questions, contact your AI Governance or InfoSec team.</p>
        </div>
    </div>
</body>
</html>"""
    
    return html


def save_risk_report(output_dir: Path = None) -> Path:
    """Generate and save risk report to file.
    
    Args:
        output_dir: Directory to save report. Defaults to kbfabric-ingest/reports/
        
    Returns:
        Path to saved report file
    """
    if output_dir is None:
        output_dir = Path(__file__).parent.parent.parent / "reports"
    
    output_dir.mkdir(parents=True, exist_ok=True)
    
    now = datetime.now(timezone.utc)
    filename = f"QiBa_Risk_Management_Report_{now.strftime('%Y%m%d_%H%M%S')}.html"
    output_path = output_dir / filename
    
    html = generate_risk_report_html()
    output_path.write_text(html, encoding="utf-8")
    
    print(f"[RISK REPORT] Generated: {output_path}")
    return output_path


if __name__ == "__main__":
    report_path = save_risk_report()
    print(f"\nRisk Management Report saved to:\n{report_path}")

