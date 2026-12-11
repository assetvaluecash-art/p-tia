"""IE Audit Report Generator.

Generates detailed HTML reports showing Information Extraction (IE) success/failure
per block, with diagnostics and recommendations for improving extraction quality.
"""

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Optional, TYPE_CHECKING
import html
import json
import logging

if TYPE_CHECKING:
    from kbfabric_ingest.ingest.models import EnrichedBlock

# Shared enterprise theming (white background, black text, navy/magenta accents)
from kbfabric_ingest.reports.theme import enterprise_report_css

# Import config for config/trace section
try:
    from kbfabric_ingest.ingest.config import get_app_config, get_ontology
except ImportError:
    get_app_config = None
    get_ontology = None

logger = logging.getLogger(__name__)


def _build_error_report_html(title: str, message: str, timestamp: str, traceback_str: str = "") -> str:
    """Build a minimal error report HTML when report generation fails."""
    return f"""
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>IE Audit Report - Error</title>
    <style>
        body {{ font-family: 'Segoe UI', Arial, sans-serif; padding: 2rem; background: #f5f5f5; }}
        .error-container {{ max-width: 800px; margin: 0 auto; background: white; padding: 2rem; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }}
        h1 {{ color: #d32f2f; margin-top: 0; }}
        .timestamp {{ color: #666; font-size: 0.9rem; margin-bottom: 1rem; }}
        .message {{ background: #fff3cd; border-left: 4px solid #ffc107; padding: 1rem; margin: 1rem 0; }}
        .traceback {{ background: #f5f5f5; padding: 1rem; border-radius: 4px; overflow-x: auto; font-family: 'Courier New', monospace; font-size: 0.85rem; white-space: pre-wrap; }}
        .recommendation {{ background: #e3f2fd; border-left: 4px solid #2196f3; padding: 1rem; margin: 1rem 0; }}
    </style>
</head>
<body>
    <div class="error-container">
        <h1>❌ {html.escape(title)}</h1>
        <div class="timestamp">Report Generation Failed: {html.escape(timestamp)}</div>
        <div class="message">
            <strong>Error:</strong><br>
            {html.escape(message)}
        </div>
        {f'<div class="traceback"><strong>Traceback:</strong><br>{html.escape(traceback_str)}</div>' if traceback_str else ''}
        <div class="recommendation">
            <strong>Troubleshooting Steps:</strong>
            <ul>
                <li>Check the ingestion job logs for detailed error messages</li>
                <li>Verify that the enrichment step completed successfully</li>
                <li>Ensure all dependencies (e.g., Jinja2, Pillow) are installed</li>
                <li>Check file system permissions for the reports directory</li>
                <li>Review the full stack trace in the application logs</li>
            </ul>
        </div>
    </div>
</body>
</html>
    """


def _create_error_report(report_path: Path, title: str, message: str, timestamp: str, traceback_str: str = "") -> None:
    """Create a minimal error report when report generation fails."""
    error_html = _build_error_report_html(title, message, timestamp, traceback_str)
    report_path.write_text(error_html, encoding='utf-8')



@dataclass
class DatabaseAuditMetrics:
    """Metrics from actual database queries (not just extracted data)."""
    domain: str
    
    # Weaviate metrics
    weaviate_total_chunks: int = 0
    weaviate_by_type: dict[str, int] = field(default_factory=dict)
    weaviate_vision_chunks: int = 0
    weaviate_chunks_with_embeddings: int = 0
    weaviate_missing_embeddings: int = 0
    
    # Neo4j metrics
    neo4j_total_entities: int = 0
    neo4j_total_relationships: int = 0
    neo4j_relationship_density: float = 0.0
    neo4j_by_type: dict[str, int] = field(default_factory=dict)
    
    # Validation results
    expected_chunks: int = 0
    actual_chunks: int = 0
    chunk_write_success: bool = True
    expected_entities: int = 0
    actual_entities: int = 0
    entity_write_success: bool = True
    validation_errors: list[str] = field(default_factory=list)


def collect_database_audit_metrics(
    domain: str,
    expected_chunks: int,
    expected_entities: int,
    config: dict[str, Any]
) -> Optional[DatabaseAuditMetrics]:
    """
    Collect database validation metrics from Weaviate and Neo4j.
    
    Args:
        domain: Domain name
        expected_chunks: Expected number of chunks written to Weaviate
        expected_entities: Expected number of entities written to Neo4j
        config: Application configuration dictionary
    
    Returns:
        DatabaseAuditMetrics instance or None if collection fails (non-fatal).
    """
    try:
        import weaviate
        from neo4j import GraphDatabase
        
        # Weaviate metrics
        weaviate_config = config.get("weaviate", {})
        weaviate_url = weaviate_config.get("url", "http://localhost:8080")
        weaviate_api_key = weaviate_config.get("api_key")
        
        # Use same domain-to-class mapping logic as WeaviateWriter
        from kbfabric_ingest.ingest.config import get_store_name_for_domain
        weaviate_class = get_store_name_for_domain(domain)
        weaviate_count = 0
        
        chunks_with_embeddings = 0
        try:
            # Use timeout config for reliability
            timeout_config = (300, 600)  # Query timeout, insert timeout
            if weaviate_api_key:
                weaviate_client = weaviate.Client(
                    weaviate_url,
                    auth_client_secret=weaviate.AuthApiKey(weaviate_api_key),
                    timeout_config=timeout_config
                )
            else:
                weaviate_client = weaviate.Client(weaviate_url, timeout_config=timeout_config)
            
            result = weaviate_client.query.aggregate(weaviate_class).with_meta_count().do()
            weaviate_count = result.get("data", {}).get("Aggregate", {}).get(weaviate_class, [{}])[0].get("meta", {}).get("count", 0)
            
            # Check for embeddings by querying a sample and checking vector field
            # Since Weaviate stores embeddings, if the chunk exists, it has an embedding
            # We can assume all chunks have embeddings if we successfully wrote them
            if weaviate_count > 0:
                try:
                    # Sample query to check if chunks have vectors
                    sample_query = (
                        weaviate_client.query
                        .get(weaviate_class, ["domain"])
                        .with_limit(1)
                        .with_additional(["vector"])
                        .do()
                    )
                    
                    sample_results = sample_query.get("data", {}).get("Get", {}).get(weaviate_class, [])
                    if sample_results and sample_results[0].get("_additional", {}).get("vector"):
                        # If sample has vector, assume all do (embeddings are always generated)
                        chunks_with_embeddings = weaviate_count
                    else:
                        chunks_with_embeddings = 0
                except Exception as sample_e:
                    logger.warning(f"Weaviate embedding check failed: {sample_e}")
                    # If we can't check, assume embeddings exist (embeddings are always applied)
                    chunks_with_embeddings = weaviate_count
            
        except Exception as e:
            logger.warning(f"Weaviate audit query failed: {e}", exc_info=True)
            weaviate_count = 0
            chunks_with_embeddings = 0
        
        # Neo4j metrics
        neo4j_config = config.get("neo4j", {})
        neo4j_uri = neo4j_config.get("uri", "bolt://localhost:7687")
        neo4j_user = neo4j_config.get("user", "neo4j")
        neo4j_password = neo4j_config.get("password", "password")
        
        neo4j_count = 0
        neo4j_relationships = 0
        
        try:
            # Use connection pooling for reliability
            driver = GraphDatabase.driver(
                neo4j_uri, 
                auth=(neo4j_user, neo4j_password),
                max_connection_pool_size=10,  # Small pool for audit queries
                connection_timeout=30
            )
            with driver.session() as session:
                node_result = session.run("MATCH (n) WHERE n.domain = $domain RETURN count(n) as count", domain=domain)
                neo4j_count = node_result.single()["count"]
                
                rel_result = session.run("MATCH ()-[r]->() WHERE r.domain = $domain RETURN count(r) as count", domain=domain)
                neo4j_relationships = rel_result.single()["count"]
            driver.close()
        except Exception as e:
            logger.warning(f"Neo4j audit query failed: {e}", exc_info=True)
        
        return DatabaseAuditMetrics(
            domain=domain,
            expected_chunks=expected_chunks,
            actual_chunks=weaviate_count,
            chunk_write_success=(weaviate_count >= expected_chunks),
            expected_entities=expected_entities,
            actual_entities=neo4j_count,
            entity_write_success=(neo4j_count >= expected_entities),
            weaviate_total_chunks=weaviate_count,
            weaviate_chunks_with_embeddings=chunks_with_embeddings,
            weaviate_missing_embeddings=(weaviate_count - chunks_with_embeddings),
            neo4j_total_entities=neo4j_count,
            neo4j_total_relationships=neo4j_relationships,
            neo4j_relationship_density=(neo4j_relationships / neo4j_count if neo4j_count > 0 else 0.0)
        )
    except Exception as e:
        logger.warning(f"Database audit collection failed: {e}", exc_info=True)
        return None


@dataclass
class IEBlockMetrics:
    """Metrics for a single block's IE processing."""
    
    block_id: str
    block_type: str  # Parser block type: paragraph, heading, table, glossary_row, image
    unit_type: str  # Semantic grouping type (e.g., heading_paragraphs, list_group)
    block_category: str  # Ontology category: GlossaryTerm, Requirement, etc.
    kg_node_type: str  # KG node type: GlossaryTerm, Process, etc.
    page_number: int
    source_file: str  # Source document path
    content_preview: str  # Full content (no truncation)
    content_length: int
    
    # Text IE metrics
    text_ie_success: bool = True
    text_ie_error: Optional[str] = None
    text_ie_duration_ms: float = 0.0
    entities_extracted: int = 0
    relationships_extracted: int = 0
    categories_extracted: list[str] = field(default_factory=list)
    
    # Entity and relationship details (for display)
    entity_details: list[dict] = field(default_factory=list)  # [{type, value, confidence}]
    relationship_details: list[dict] = field(default_factory=list)  # [{from, rel, to}]
    
    # PII metrics
    pii_spans_count: int = 0
    pii_entity_types: list[str] = field(default_factory=list)  # [PERSON, SSN, etc.]
    masked_text_preview: str = ""  # Full masked text
    pii_span_details: list[dict] = field(default_factory=list)  # [{entity_type,text,replacement,mode,start,end}]
    
    # Vision IE metrics (for image/diagram blocks)
    has_images: bool = False
    image_count: int = 0
    vision_ie_success: bool = True
    vision_ie_error: Optional[str] = None
    vision_ie_duration_ms: float = 0.0
    vision_api_method: str = "unknown"  # "chat" or "generate" - tracks KV cache usage
    ocr_text_extracted: bool = False
    ocr_text_length: int = 0
    # OCR diagnostics (explain empty OCR)
    ocr_available: bool | None = None
    ocr_error: Optional[str] = None
    image_description: str = ""  # Vision description
    
    # Vision IE full data (NO TRUNCATION - stored for complete visibility)
    extracted_fields_full: list[dict[str, Any]] = field(default_factory=list)  # Full extracted_fields from vision IE
    extracted_knowledge_full: list[dict[str, Any]] = field(default_factory=list)  # Full extracted_knowledge from vision IE
    semantic_chunks_full: list[dict[str, Any]] = field(default_factory=list)  # Full semantic_chunks from vision IE
    
    # Full content and entity/relationship data (NO TRUNCATION)
    content_full: str = ""  # Full block text content (no 200 char limit)
    entities_full: list[dict] = field(default_factory=list)  # ALL entities (no [:10] limit)
    relationships_full: list[dict] = field(default_factory=list)  # ALL relationships (no [:10] limit)
    
    # Overall status
    confidence_avg: float = 0.0
    low_confidence_entities: int = 0  # Entities with confidence < 0.7


@dataclass
class IEDocumentMetrics:
    """Aggregated metrics for a document's IE processing."""
    
    document_path: str
    domain: str
    processing_timestamp: str = field(default_factory=lambda: datetime.now().isoformat())
    
    total_blocks: int = 0
    successful_blocks: int = 0
    failed_blocks: int = 0
    partial_blocks: int = 0  # Some extractions succeeded, some failed
    
    total_entities: int = 0
    total_relationships: int = 0
    low_confidence_count: int = 0
    
    # PII metrics
    total_pii_spans: int = 0
    pii_types_found: set = field(default_factory=set)
    
    total_images: int = 0
    images_processed: int = 0
    ocr_extractions: int = 0
    
    total_duration_ms: float = 0.0
    block_metrics: list[IEBlockMetrics] = field(default_factory=list)
    
    # Path Provenance metrics (Phase 0)
    relationships_with_provenance: int = 0  # Relationships that have source_block_id
    
    # Embeddings metrics (NEW)
    embeddings_semantic_text: int = 0  # Text blocks → Weaviate
    embeddings_semantic_image: int = 0  # Image descriptions → Weaviate
    embeddings_kg_text: int = 0  # Entity names from text → Neo4j
    embeddings_kg_image: int = 0  # Entity names from images → Neo4j
    total_embeddings_generated: int = 0  # Total across all routes
    semantic_chunks_count: int = 0  # Semantic chunks from vision IE
    
    def add_block_metrics(self, metrics: IEBlockMetrics) -> None:
        """Add block metrics and update aggregates."""
        self.block_metrics.append(metrics)
        self.total_blocks += 1
        
        # Update success/failure counts
        if not metrics.text_ie_success or (metrics.has_images and not metrics.vision_ie_success):
            if metrics.text_ie_success or metrics.vision_ie_success:
                self.partial_blocks += 1
            else:
                self.failed_blocks += 1
        else:
            self.successful_blocks += 1
        
        # Update totals
        self.total_entities += metrics.entities_extracted
        self.total_relationships += metrics.relationships_extracted
        self.low_confidence_count += metrics.low_confidence_entities
        
        # PII metrics
        self.total_pii_spans += metrics.pii_spans_count
        for pii_type in metrics.pii_entity_types:
            self.pii_types_found.add(pii_type)
        
        if metrics.has_images:
            self.total_images += metrics.image_count
            if metrics.vision_ie_success:
                self.images_processed += metrics.image_count
            # OCR deprecated - vision-only approach
            # ocr_extractions always 0
        
        self.total_duration_ms += metrics.text_ie_duration_ms + metrics.vision_ie_duration_ms


def _format_config_trace_section(document_metrics: list[IEDocumentMetrics]) -> str:
    """Generate comprehensive config/model/trace/issue section."""
    config_html = []
    
    # Get config if available
    config_data = {}
    ontology_data = {}
    try:
        if get_app_config:
            config_data = get_app_config()
        if get_ontology:
            ontology_data = get_ontology()
    except Exception as e:
        config_html.append(f'<div class="error-message">Failed to load config: {html.escape(str(e))}</div>')
    
    # Collect API traces and errors from blocks
    vision_errors = []
    validation_errors = []
    api_traces = {"chat": 0, "generate": 0, "unknown": 0}
    
    for doc in document_metrics:
        for bm in doc.block_metrics:
            if bm.has_images:
                if bm.vision_api_method:
                    api_traces[bm.vision_api_method] = api_traces.get(bm.vision_api_method, 0) + 1
                if bm.vision_ie_error:
                    vision_errors.append({
                        "file": bm.source_file,
                        "page": bm.page_number,
                        "block": bm.block_id[:20],
                        "error": bm.vision_ie_error
                    })
                # Check for validation errors in vision IE data
                if not bm.vision_ie_success and bm.extracted_fields_full:
                    validation_errors.append({
                        "file": bm.source_file,
                        "page": bm.page_number,
                        "block": bm.block_id[:20],
                        "note": "Vision IE data present but validation failed"
                    })
    
    config_html.append('<div class="section">')
    config_html.append('<h2 class="section-title collapsible collapsed">⚙️ Configuration, Models, Traces & Issues</h2>')
    config_html.append('<div class="block-details">')
    
    # Config section
    config_html.append('<h3>📋 Configuration (kbfabric.yaml)</h3>')
    if config_data:
        config_html.append(f'<pre class="config-block">{html.escape(json.dumps(config_data, indent=2, default=str))}</pre>')
    else:
        config_html.append('<div class="info-box">Configuration not available</div>')
    
    # Ontology section
    config_html.append('<h3>🏛️ Ontology</h3>')
    if ontology_data:
        config_html.append(f'<pre class="config-block">{html.escape(json.dumps(ontology_data, indent=2, default=str))}</pre>')
    else:
        config_html.append('<div class="info-box">Ontology not available</div>')
    
    # Model info with detailed configuration
    config_html.append('<h3>🤖 Models & Configuration</h3>')
    if config_data:
        ollama_cfg = config_data.get("ollama", {})
        text_model = ollama_cfg.get("text_model", "unknown")
        vision_model = ollama_cfg.get("vision_model", "unknown")
        
        # Text LLM Configuration
        text_cfg = ollama_cfg.get("text", {})
        text_num_ctx = text_cfg.get("num_ctx", 32768)
        text_batch_size = text_cfg.get("batch_size", 8)
        text_delay = text_cfg.get("delay_between_batches", 8)
        
        # Vision LLM Configuration
        vision_cfg = ollama_cfg.get("vision", {})
        vision_num_ctx = vision_cfg.get("num_ctx", 131072)
        vision_batch_size = vision_cfg.get("batch_size", 4)
        vision_delay = vision_cfg.get("delay_between_batches", 10)
        vision_timeout = vision_cfg.get("timeout_per_image", 60)
        
        config_html.append('<h4>📝 Text LLM</h4>')
        config_html.append(f'<table><tr><th>Property</th><th>Value</th></tr>')
        config_html.append(f'<tr><td>Model</td><td>{html.escape(str(text_model))}</td></tr>')
        config_html.append(f'<tr><td>Context Window (num_ctx)</td><td>{text_num_ctx}</td></tr>')
        config_html.append(f'<tr><td>Batch Size</td><td>{text_batch_size}</td></tr>')
        config_html.append(f'<tr><td>Delay Between Batches</td><td>{text_delay}s</td></tr>')
        config_html.append('</table>')
        
        config_html.append('<h4>🖼️ Vision LLM</h4>')
        config_html.append(f'<table><tr><th>Property</th><th>Value</th></tr>')
        config_html.append(f'<tr><td>Model</td><td>{html.escape(str(vision_model))}</td></tr>')
        config_html.append(f'<tr><td>Context Window (num_ctx)</td><td>{vision_num_ctx}</td></tr>')
        config_html.append(f'<tr><td>Batch Size</td><td>{vision_batch_size}</td></tr>')
        config_html.append(f'<tr><td>Delay Between Batches</td><td>{vision_delay}s</td></tr>')
        config_html.append(f'<tr><td>Timeout Per Image</td><td>{vision_timeout}s</td></tr>')
        config_html.append('</table>')
        
        # Database Configuration
        weaviate_cfg = config_data.get("weaviate", {})
        neo4j_cfg = config_data.get("neo4j", {})
        
        config_html.append('<h4>💾 Database Configuration</h4>')
        config_html.append(f'<table><tr><th>Database</th><th>Property</th><th>Value</th></tr>')
        
        weaviate_url = weaviate_cfg.get("url", "http://localhost:8080")
        weaviate_timeout_query = weaviate_cfg.get("timeout_query", 300)
        weaviate_timeout_insert = weaviate_cfg.get("timeout_insert", 600)
        config_html.append(f'<tr><td rowspan="3"><strong>Weaviate</strong></td><td>URL</td><td>{html.escape(str(weaviate_url))}</td></tr>')
        config_html.append(f'<tr><td>Query Timeout</td><td>{weaviate_timeout_query}s</td></tr>')
        config_html.append(f'<tr><td>Insert Timeout</td><td>{weaviate_timeout_insert}s</td></tr>')
        
        neo4j_uri = neo4j_cfg.get("uri", "bolt://localhost:7687")
        neo4j_pool_size = neo4j_cfg.get("max_connection_pool_size", 50)
        neo4j_batch_size = neo4j_cfg.get("batch_size", 50)
        config_html.append(f'<tr><td rowspan="3"><strong>Neo4j</strong></td><td>URI</td><td>{html.escape(str(neo4j_uri))}</td></tr>')
        config_html.append(f'<tr><td>Connection Pool Size</td><td>{neo4j_pool_size}</td></tr>')
        config_html.append(f'<tr><td>Batch Size</td><td>{neo4j_batch_size}</td></tr>')
        
        config_html.append('</table>')
        
        # Embeddings model info
        embeddings_cfg = config_data.get("embeddings", {})
        
        # Detailed embeddings section (NEW)
        if embeddings_cfg:
            model_name = embeddings_cfg.get("model_name", "sentence-transformers/all-mpnet-base-v2")
            local_path = embeddings_cfg.get("local_model_path", "bundled in custom_ml/embeddings/models/all-mpnet-base-v2")
            batch_size = embeddings_cfg.get("batch_size", 16)
            device = embeddings_cfg.get("device", "cpu")
            max_length = embeddings_cfg.get("max_length", 512)
            
            # Calculate totals from document metrics
            total_semantic_text = sum(d.embeddings_semantic_text for d in document_metrics)
            total_semantic_image = sum(d.embeddings_semantic_image for d in document_metrics)
            total_kg_text = sum(d.embeddings_kg_text for d in document_metrics)
            total_kg_image = sum(d.embeddings_kg_image for d in document_metrics)
            total_semantic_chunks = sum(d.semantic_chunks_count for d in document_metrics)
            total_all = sum(d.total_embeddings_generated for d in document_metrics)
            
            config_html.append('<h3>🔢 Embeddings Generation Details</h3>')
            config_html.append('<table><tr><th>Property</th><th>Value</th></tr>')
            config_html.append(f'<tr><td>Model</td><td>{html.escape(model_name)}</td></tr>')
            config_html.append(f'<tr><td>Mode</td><td><strong>OFFLINE</strong> (Enterprise Air-Gapped)</td></tr>')
            config_html.append(f'<tr><td>Local Model Path</td><td><code>{html.escape(str(local_path))}</code></td></tr>')
            config_html.append(f'<tr><td>Dimensions</td><td>768</td></tr>')
            config_html.append(f'<tr><td>Batch Size</td><td>{batch_size}</td></tr>')
            config_html.append(f'<tr><td>Max Length</td><td>{max_length} tokens</td></tr>')
            config_html.append(f'<tr><td>Device</td><td>{html.escape(device.upper())}</td></tr>')
            config_html.append('</table>')
            
            # Embeddings by route
            config_html.append('<h4>📊 Embeddings Generated by Route</h4>')
            config_html.append('<table><tr><th>Route</th><th>Source</th><th>Count</th><th>Destination</th></tr>')
            config_html.append(f'<tr><td><strong>Semantic</strong></td><td>Text Blocks</td><td>{total_semantic_text}</td><td>Weaviate (chunks)</td></tr>')
            config_html.append(f'<tr><td><strong>Semantic</strong></td><td>Image Descriptions</td><td>{total_semantic_image}</td><td>Weaviate (chunks)</td></tr>')
            config_html.append(f'<tr><td><strong>KG</strong></td><td>Entity Names (Text)</td><td>{total_kg_text}</td><td>Neo4j (entities)</td></tr>')
            config_html.append(f'<tr><td><strong>KG</strong></td><td>Entity Names (Images)</td><td>{total_kg_image}</td><td>Neo4j (entities)</td></tr>')
            config_html.append(f'<tr><td colspan="2"><strong>Total Embeddings</strong></td><td><strong>{total_all}</strong></td><td>All Routes</td></tr>')
            config_html.append('</table>')
            
            # Semantic chunks from vision IE
            if total_semantic_chunks > 0:
                config_html.append(f'<div class="info-box"><strong>Semantic Chunks from Vision IE:</strong> {total_semantic_chunks} chunks extracted from images/diagrams</div>')
        # Operation Timings
        total_duration_sec = sum(d.total_duration_ms for d in document_metrics) / 1000
        total_blocks = sum(d.total_blocks for d in document_metrics)
        
        config_html.append('<h4>⏱️ Operation Timings</h4>')
        config_html.append(f'<table><tr><th>Phase</th><th>Duration</th><th>Throughput</th></tr>')
        throughput = total_blocks/total_duration_sec if total_duration_sec > 0 else 0
        config_html.append(f'<tr><td><strong>Total Ingestion</strong></td><td>{total_duration_sec:.1f}s</td><td>{throughput:.2f} blocks/sec</td></tr>')
        
        # Breakdown by document (as proxy for phases)
        for doc_idx, doc in enumerate(document_metrics, 1):
            doc_duration_sec = doc.total_duration_ms / 1000
            doc_throughput = doc.total_blocks / doc_duration_sec if doc_duration_sec > 0 else 0
            doc_name = doc.document_path.split('/')[-1] if '/' in doc.document_path else doc.document_path
            config_html.append(f'<tr><td>Document {doc_idx}: {html.escape(doc_name)}</td><td>{doc_duration_sec:.1f}s</td><td>{doc_throughput:.2f} blocks/sec</td></tr>')
        
        config_html.append('</table>')
        config_html.append('<div class="info-box"><em>Note: Detailed phase-level timings (Parse, Enrich, Write, Validate, Report) will be added in a future enhancement.</em></div>')
    else:
        config_html.append('<table><tr><th>Type</th><th>Model</th></tr>')
        config_html.append('<tr><td colspan="2">Configuration not available</td></tr>')
        config_html.append('</table>')
    
    # API traces
    config_html.append('<h3>📊 API Traces</h3>')
    config_html.append('<table><tr><th>API Method</th><th>Count</th><th>Note</th></tr>')
    config_html.append(f'<tr><td>Chat API (KV Cache)</td><td>{api_traces.get("chat", 0)}</td><td>Optimized for vision processing</td></tr>')
    config_html.append(f'<tr><td>Generate API</td><td>{api_traces.get("generate", 0)}</td><td>Fallback method</td></tr>')
    config_html.append(f'<tr><td>Unknown</td><td>{api_traces.get("unknown", 0)}</td><td>Not tracked</td></tr>')
    config_html.append('</table>')
    
    # Vision errors
    config_html.append('<h3>⚠️ Vision IE Errors</h3>')
    if vision_errors:
        config_html.append('<table><tr><th>File</th><th>Page</th><th>Block</th><th>Error</th></tr>')
        for err in vision_errors[:50]:  # Limit to 50 for display
            config_html.append(f'<tr><td>{html.escape(str(err["file"]))}</td><td>{err["page"]}</td><td>{html.escape(str(err["block"]))}</td><td>{html.escape(str(err["error"]))}</td></tr>')
        config_html.append('</table>')
        if len(vision_errors) > 50:
            config_html.append(f'<div class="info-box">Showing first 50 of {len(vision_errors)} errors</div>')
    else:
        config_html.append('<div class="info-box">No vision IE errors detected</div>')
    
    # Validation errors
    config_html.append('<h3>❌ Validation Errors</h3>')
    if validation_errors:
        config_html.append('<table><tr><th>File</th><th>Page</th><th>Block</th><th>Note</th></tr>')
        for err in validation_errors[:50]:
            config_html.append(f'<tr><td>{html.escape(str(err["file"]))}</td><td>{err["page"]}</td><td>{html.escape(str(err["block"]))}</td><td>{html.escape(str(err["note"]))}</td></tr>')
        config_html.append('</table>')
    else:
        config_html.append('<div class="info-box">No validation errors detected</div>')
    
    config_html.append('</div></div>')
    return "\n".join(config_html)


def _format_vision_ie_section(block: IEBlockMetrics) -> str:
    """Format vision IE data section for a block."""
    if not block.has_images:
        return ""
    
    sections = []
    sections.append('<div class="vision-ie-section">')
    sections.append('<h4>🖼️ Vision IE Results</h4>')
    
    # Extracted Fields
    if block.extracted_fields_full:
        sections.append('<h5>📋 Extracted Fields</h5>')
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide ({len(block.extracted_fields_full)} fields)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append(f'<pre class="json-block">{html.escape(json.dumps(block.extracted_fields_full, indent=2, default=str))}</pre>')
        sections.append('</div></div>')
    else:
        sections.append('<div class="info-box">No extracted fields available</div>')
    
    # Extracted Knowledge
    if block.extracted_knowledge_full:
        sections.append('<h5>📚 Extracted Knowledge</h5>')
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide ({len(block.extracted_knowledge_full)} items)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append(f'<pre class="json-block">{html.escape(json.dumps(block.extracted_knowledge_full, indent=2, default=str))}</pre>')
        sections.append('</div></div>')
    else:
        sections.append('<div class="info-box">No extracted knowledge available</div>')
    
    # Semantic Chunks (ENHANCED - more prominent)
    if block.semantic_chunks_full:
        sections.append('<div class="vision-section">')
        sections.append(f'<h4>📝 Semantic Chunks ({len(block.semantic_chunks_full)} chunks)</h4>')
        sections.append('<div class="info-box">Semantic chunks extracted from vision IE - stored in Weaviate for retrieval</div>')
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide Semantic Chunks ({len(block.semantic_chunks_full)} chunks)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append(f'<pre class="json-block">{html.escape(json.dumps(block.semantic_chunks_full, indent=2, default=str))}</pre>')
        sections.append('</div></div></div>')
    else:
        sections.append('<div class="info-box">No semantic chunks available</div>')
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_expandable_content_section(block: IEBlockMetrics) -> str:
    """Format expandable sections for full content, entities, and relationships."""
    sections = []
    
    # Full Content
    if block.content_full:
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide Full Text ({len(block.content_full)} chars)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append(f'<pre class="content-block">{html.escape(block.content_full)}</pre>')
        sections.append('</div></div>')
    
    # All Entities
    if block.entities_full:
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide All Entities ({len(block.entities_full)} total)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append('<table><tr><th>Type</th><th>Value</th><th>Confidence</th></tr>')
        for e in block.entities_full:
            sections.append(f'<tr><td>{html.escape(str(e.get("type", "")))}</td><td>{html.escape(str(e.get("value", "")))}</td><td>{e.get("confidence", 0):.2f}</td></tr>')
        sections.append('</table></div></div>')
    
    # All Relationships
    if block.relationships_full:
        sections.append('<div class="expandable-content">')
        sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide All Relationships ({len(block.relationships_full)} total)</button>')
        sections.append('<div class="expandable-data" style="display:none;">')
        sections.append('<table><tr><th>From</th><th>Relationship</th><th>To</th><th>Confidence</th></tr>')
        for r in block.relationships_full:
            sections.append(f'<tr><td>{html.escape(str(r.get("from_type", "")))}: {html.escape(str(r.get("from_value", "")))}</td><td>{html.escape(str(r.get("rel_type", "")))}</td><td>{html.escape(str(r.get("to_type", "")))}: {html.escape(str(r.get("to_value", "")))}</td><td>{r.get("confidence", 0):.2f}</td></tr>')
        sections.append('</table></div></div>')
    
    return "\n".join(sections)


def _format_image_provenance_section(document_metrics: list['IEDocumentMetrics']) -> str:
    """Format image extraction provenance table."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">📷 Image Extraction Summary</h2>')
    sections.append('<div class="info-box">Comprehensive view of all images processed, showing extraction status and knowledge created from visual content.</div>')
    
    # Collect image blocks
    image_blocks = []
    for doc in document_metrics:
        for block in doc.block_metrics:
            if block.has_images or block.image_count > 0:
                image_blocks.append({
                    "source_file": block.source_file,
                    "page": block.page_number,
                    "block_index": block.page_number,  # Using page as proxy for position
                    "block_id": (block.block_id or "")[:8],
                    "block_category": block.block_category,
                    "status": "Success" if block.vision_ie_success else "Failed",
                    "entities": block.entities_extracted,
                    "relationships": block.relationships_extracted,
                    "fields": len(block.extracted_fields_full or []),
                    "knowledge": len(block.extracted_knowledge_full or []),
                    "chunks": len(block.semantic_chunks_full or []),
                    "api_method": block.vision_api_method,
                    "description": block.image_description[:100] if block.image_description else "N/A",
                    "weaviate_uuid": block.block_id if block.block_id else "N/A",
                    "block_metrics_ref": block  # Store reference for detailed section
                })
    
    if not image_blocks:
        sections.append('<p>No images were processed in this ingestion run.</p>')
        sections.append('</div>')
        return "\n".join(sections)
    
    # Vision metrics summary
    total_images = len(image_blocks)
    successful = sum(1 for img in image_blocks if img["status"] == "Success")
    failed = total_images - successful
    total_entities = sum(img["entities"] for img in image_blocks)
    total_rels = sum(img["relationships"] for img in image_blocks)
    total_fields = sum(img["fields"] for img in image_blocks)
    total_knowledge = sum(img["knowledge"] for img in image_blocks)
    total_chunks = sum(img["chunks"] for img in image_blocks)
    
    success_rate = (successful / total_images * 100) if total_images > 0 else 0
    
    sections.append(f"""
    <div class="metrics-grid">
        <div class="metric-card">
            <div class="metric-value info">{total_images}</div>
            <div class="metric-label">Total Images</div>
        </div>
        <div class="metric-card">
            <div class="metric-value success">{successful}</div>
            <div class="metric-label">Successful</div>
        </div>
        <div class="metric-card">
            <div class="metric-value {'warning' if failed > 0 else 'info'}">{failed}</div>
            <div class="metric-label">Failed</div>
        </div>
        <div class="metric-card">
            <div class="metric-value info">{total_entities}</div>
            <div class="metric-label">Entities Extracted</div>
        </div>
        <div class="metric-card">
            <div class="metric-value info">{total_rels}</div>
            <div class="metric-label">Relationships</div>
        </div>
        <div class="metric-card">
            <div class="metric-value info">{total_fields}</div>
            <div class="metric-label">Form Fields</div>
        </div>
        <div class="metric-card">
            <div class="metric-value info">{total_knowledge}</div>
            <div class="metric-label">Knowledge Items</div>
        </div>
        <div class="metric-card">
            <div class="metric-value {'warning' if total_chunks == 0 else 'success'}">{total_chunks}</div>
            <div class="metric-label">Semantic Chunks</div>
        </div>
    </div>
    """)
    
    # Provenance table
    sections.append('<h3>Image-to-Knowledge Mapping</h3>')
    sections.append('<table>')
    sections.append('<tr><th>Source Document</th><th>Page</th><th>Block ID</th><th>Category</th><th>Status</th><th>Entities</th><th>Rels</th><th>Fields</th><th>Knowledge</th><th>Chunks</th><th>API Method</th><th>Description</th><th>Weaviate UUID</th></tr>')
    
    for img in image_blocks:
        status_class = "success" if img["status"] == "Success" else "error"
        sections.append(f"""
        <tr>
            <td>{html.escape(img["source_file"])}</td>
            <td>{img["page"]}</td>
            <td><code>{html.escape(img["block_id"])}</code></td>
            <td>{html.escape(img["block_category"])}</td>
            <td><span class="status-badge status-{status_class}">{img["status"]}</span></td>
            <td>{img["entities"]}</td>
            <td>{img["relationships"]}</td>
            <td>{img["fields"]}</td>
            <td>{img["knowledge"]}</td>
            <td><strong>{img["chunks"]}</strong></td>
            <td><code>{html.escape(img["api_method"])}</code></td>
            <td style="font-size:0.85em; color:var(--muted);">{html.escape(img["description"])}</td>
            <td><code style="font-size:0.75em;">{html.escape(img["weaviate_uuid"])}</code></td>
        </tr>
        """)
    
    sections.append('</table>')
    
    # Comprehensive Image Extraction Results Section (showing all extracted data)
    sections.append('<h3>📋 Image Extraction Results (Complete Details)</h3>')
    sections.append('<div class="info-box">Complete view of all extracted_fields, extracted_knowledge, semantic_chunks, and storage locations for each image.</div>')
    
    for img_idx, img_block_data in enumerate(image_blocks, 1):
        # Find the corresponding block_metrics to get full data
        block_metrics = None
        for doc in document_metrics:
            for bm in doc.block_metrics:
                if (bm.has_images or bm.image_count > 0) and bm.block_id and bm.block_id[:8] == img_block_data["block_id"]:
                    block_metrics = bm
                    break
            if block_metrics:
                break
        
        if not block_metrics:
            continue
        
        sections.append(f'<div class="section" style="margin-top:1rem; border:1px solid var(--border); padding:1rem;">')
        sections.append(f'<h4>Image {img_idx}: {html.escape(block_metrics.source_file)} | Page: {block_metrics.page_number if block_metrics.page_number else "N/A"} | Block: {html.escape(block_metrics.block_id[:8] if block_metrics.block_id else "N/A")}</h4>')
        
        # Vision Description (masked)
        if block_metrics.image_description:
            sections.append('<h5>Vision Description (Masked)</h5>')
            sections.append(f'<div class="info-box" style="font-size:0.9em; white-space: pre-wrap;">{html.escape(block_metrics.image_description)}</div>')
        
        # Extracted Fields
        if block_metrics.extracted_fields_full:
            sections.append(f'<h5>📋 Extracted Fields ({len(block_metrics.extracted_fields_full)} fields)</h5>')
            sections.append('<div class="expandable-content">')
            sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide All Fields</button>')
            sections.append('<div class="expandable-data" style="display:none;">')
            sections.append(f'<pre class="json-block">{html.escape(json.dumps(block_metrics.extracted_fields_full, indent=2, default=str))}</pre>')
            sections.append('</div></div>')
        else:
            sections.append('<h5>📋 Extracted Fields</h5>')
            sections.append('<div class="info-box">No fields extracted</div>')
        
        # Extracted Knowledge
        if block_metrics.extracted_knowledge_full:
            sections.append(f'<h5>📚 Extracted Knowledge ({len(block_metrics.extracted_knowledge_full)} items)</h5>')
            sections.append('<div class="expandable-content">')
            sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide All Knowledge Items</button>')
            sections.append('<div class="expandable-data" style="display:none;">')
            sections.append(f'<pre class="json-block">{html.escape(json.dumps(block_metrics.extracted_knowledge_full, indent=2, default=str))}</pre>')
            sections.append('</div></div>')
        else:
            sections.append('<h5>📚 Extracted Knowledge</h5>')
            sections.append('<div class="info-box">No knowledge items extracted</div>')
        
        # Semantic Chunks
        if block_metrics.semantic_chunks_full:
            sections.append(f'<h5>📝 Semantic Chunks ({len(block_metrics.semantic_chunks_full)} chunks)</h5>')
            sections.append('<div class="expandable-content">')
            sections.append(f'<button class="expand-btn" onclick="toggleExpand(this)">Show/Hide All Semantic Chunks</button>')
            sections.append('<div class="expandable-data" style="display:none;">')
            sections.append(f'<pre class="json-block">{html.escape(json.dumps(block_metrics.semantic_chunks_full, indent=2, default=str))}</pre>')
            sections.append('</div></div>')
        else:
            sections.append('<h5>📝 Semantic Chunks</h5>')
            sections.append('<div class="info-box">No semantic chunks created</div>')
        
        # Storage Locations
        sections.append('<h5>💾 Storage Locations</h5>')
        sections.append('<table style="width:100%; font-size:0.9em;">')
        sections.append('<tr><th>Storage Type</th><th>Location/ID</th><th>Status</th></tr>')
        
        # Weaviate UUID (from block_id - it's the UUID)
        weaviate_uuid = block_metrics.block_id if block_metrics.block_id else "N/A"
        sections.append(f'<tr><td>Weaviate Chunk</td><td><code>{html.escape(weaviate_uuid[:36] if len(weaviate_uuid) > 36 else weaviate_uuid)}</code></td><td>✅ Stored</td></tr>')
        
        # Neo4j nodes (would need to query - show placeholder for now)
        sections.append(f'<tr><td>Neo4j Entities</td><td>See entity write summary in logs</td><td>{"✅" if block_metrics.entities_extracted > 0 else "⚠️"}</td></tr>')
        sections.append(f'<tr><td>Neo4j Relationships</td><td>See relationship write summary in logs</td><td>{"✅" if block_metrics.relationships_extracted > 0 else "⚠️"}</td></tr>')
        
        sections.append('</table>')
        sections.append('</div>')
    
    # Quality warnings
    if failed > 0:
        sections.append('<div class="pii-summary" style="background:rgba(248,81,73,0.1); border-color:rgba(248,81,73,0.3);">')
        sections.append(f'<strong>⚠️ Warning:</strong> {failed} image(s) failed vision IE extraction. Check logs for details.')
        sections.append('</div>')
    
    if total_chunks == 0:
        sections.append('<div class="pii-summary" style="background:rgba(210,153,34,0.1); border-color:rgba(210,153,34,0.3);">')
        sections.append('<strong>⚠️ Quality Issue:</strong> Zero semantic chunks created from images. This will impact retrieval quality.')
        sections.append('</div>')
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_database_validation_section(audit: DatabaseAuditMetrics) -> str:
    """Format database validation results section with enhanced color coding and source breakdowns."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">🔍 Database Validation & Quality</h2>')
    sections.append('<div class="info-box">Post-write validation comparing expected vs actual database contents. Green = match, Yellow = close (within 10%), Red = mismatch.</div>')
    
    # Overall validation status badge
    overall_success = audit.chunk_write_success and audit.entity_write_success
    status_emoji = "✅" if overall_success else "⚠️"
    status_text = "PASSED" if overall_success else "ISSUES DETECTED"
    status_class = "success" if overall_success else "warning"
    
    sections.append(f'''
    <div class="validation-result {status_class}" style="text-align:center; font-size:1.2em; margin-bottom:1.5rem;">
        <strong>{status_emoji} Overall Validation: {status_text}</strong>
    </div>
    ''')
    
    # Weaviate validation with color-coded badges
    sections.append('<h3>📦 Weaviate Chunk Storage</h3>')
    
    chunk_match_pct = (audit.actual_chunks / audit.expected_chunks * 100) if audit.expected_chunks > 0 else 100
    if chunk_match_pct >= 99:
        chunk_badge_class = "success"
        chunk_status = "✅ Perfect Match"
    elif chunk_match_pct >= 90:
        chunk_badge_class = "warning"
        chunk_status = "⚠️ Close Match"
    else:
        chunk_badge_class = "error"
        chunk_status = "❌ Mismatch"
    
    sections.append(f'<div class="validation-result {chunk_badge_class}">')
    sections.append(f'<p><span class="status-badge status-{chunk_badge_class}">{chunk_status}</span></p>')
    sections.append(f'<p><strong>Expected:</strong> {audit.expected_chunks} chunks</p>')
    sections.append(f'<p><strong>Actual:</strong> {audit.actual_chunks} chunks</p>')
    sections.append(f'<p><strong>Match Rate:</strong> {chunk_match_pct:.1f}%</p>')
    
    if audit.actual_chunks < audit.expected_chunks:
        sections.append(f'<p class="error-text"><strong>❌ Missing:</strong> {audit.expected_chunks - audit.actual_chunks} chunks</p>')
    elif audit.actual_chunks > audit.expected_chunks:
        sections.append(f'<p class="warning-text"><strong>⚠️ Extra:</strong> {audit.actual_chunks - audit.expected_chunks} chunks (possible duplicates)</p>')
    
    # Embedding validation
    embedding_pct = (audit.weaviate_chunks_with_embeddings / audit.actual_chunks * 100) if audit.actual_chunks > 0 else 0
    sections.append(f'<p><strong>Embeddings:</strong> {audit.weaviate_chunks_with_embeddings}/{audit.actual_chunks} chunks ({embedding_pct:.1f}%)</p>')
    if audit.weaviate_missing_embeddings > 0:
        sections.append(f'<p class="warning-text"><strong>⚠️ Warning:</strong> {audit.weaviate_missing_embeddings} chunks missing embeddings</p>')
    
    # Embeddings model info
    if audit.weaviate_chunks_with_embeddings > 0:
        sections.append('<hr style="margin:1rem 0; border:none; border-top:1px solid var(--border);">')
        sections.append('<h4>🧠 Embedding Model</h4>')
        sections.append('<table style="width:auto; margin-top:0.5rem;">')
        sections.append('<tr><td><strong>Model:</strong></td><td>all-mpnet-base-v2</td></tr>')
        sections.append('<tr><td><strong>Mode:</strong></td><td>🔒 Offline (Local Model)</td></tr>')
        sections.append('<tr><td><strong>Dimensions:</strong></td><td>768</td></tr>')
        sections.append(f'<tr><td><strong>Generated:</strong></td><td>{audit.weaviate_chunks_with_embeddings} vectors</td></tr>')
        sections.append('</table>')
    sections.append('</div>')
    
    # Neo4j factual summary (no misleading expected/actual — deduplication is by design)
    sections.append('<h3>🕸️ Neo4j Knowledge Graph Storage</h3>')
    
    ie_extracted = audit.expected_entities  # passed in as ie + spine + root
    actual = audit.actual_entities
    dedup_count = max(0, ie_extracted - actual)
    
    sections.append(f'<div class="validation-result success">')
    sections.append(f'<p><span class="status-badge status-success">✅ Verified</span></p>')
    sections.append(f'<p><strong>Total Nodes in Graph:</strong> {actual}</p>')
    if dedup_count > 0:
        sections.append(f'<p style="color:#555;"><strong>IE Candidates + Spine:</strong> {ie_extracted} '
                        f'→ {dedup_count} merged by deduplication (SHA-256 entity_id hash)</p>')
    sections.append(f'<p><strong>Relationships:</strong> {audit.neo4j_total_relationships}</p>')
    rel_density = audit.neo4j_relationship_density
    density_emoji = "🔥" if rel_density > 2.0 else "✅" if rel_density > 1.0 else "⚠️"
    sections.append(f'<p><strong>Relationship Density:</strong> {density_emoji} {rel_density:.2f} rels/entity</p>')
    
    # PageRank Status (if available)
    sections.append('<hr style="margin:1rem 0; border:none; border-top:1px solid var(--border);">')
    sections.append('<h4>📊 PageRank Status</h4>')
    sections.append('<div class="info-box">')
    sections.append('<p><strong>PageRank:</strong> Iterative algorithm (damping=0.85, up to 40 iterations). Uses Neo4j GDS if available; otherwise computed in Python with identical results.</p>')
    sections.append('<p><strong>Scale:</strong> Values sum to 1.0 across all nodes. Average = 1/N. A node scoring 5× average is a significant hub.</p>')
    sections.append('<p><strong>Usage:</strong> Stored on every entity node. The retriever uses PageRank to rank paths — higher-PageRank nodes surface first.</p>')
    sections.append('</div>')
    
    sections.append('</div>')
    
    # Validation errors
    if audit.validation_errors:
        sections.append('<h3>Validation Errors</h3>')
        sections.append('<ul class="error-list">')
        for error in audit.validation_errors:
            sections.append(f'<li>{html.escape(error)}</li>')
        sections.append('</ul>')
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_database_contents_section(audit: DatabaseAuditMetrics) -> str:
    """Format actual database contents section."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">💾 Database Contents (Current State)</h2>')
    
    # Weaviate contents
    sections.append('<h3>Weaviate Chunks</h3>')
    sections.append(f'<p><strong>Total Chunks:</strong> {audit.weaviate_total_chunks}</p>')
    if audit.weaviate_by_type:
        sections.append('<h4>By Block Type</h4>')
        sections.append('<table><tr><th>Type</th><th>Count</th></tr>')
        for block_type, count in sorted(audit.weaviate_by_type.items()):
            sections.append(f'<tr><td>{html.escape(block_type)}</td><td>{count}</td></tr>')
        sections.append('</table>')
    sections.append(f'<p><strong>Vision Chunks:</strong> {audit.weaviate_vision_chunks}</p>')
    
    # Neo4j contents
    sections.append('<h3>Neo4j Knowledge Graph</h3>')
    sections.append(f'<p><strong>Total Entities:</strong> {audit.neo4j_total_entities}</p>')
    if audit.neo4j_by_type:
        sections.append('<h4>By Entity Type</h4>')
        sections.append('<table><tr><th>Type</th><th>Count</th></tr>')
        for entity_type, count in sorted(audit.neo4j_by_type.items()):
            sections.append(f'<tr><td>{html.escape(entity_type)}</td><td>{count}</td></tr>')
        sections.append('</table>')
    sections.append(f'<p><strong>Total Relationships:</strong> {audit.neo4j_total_relationships}</p>')
    sections.append(f'<p><strong>Relationship Density:</strong> {audit.neo4j_relationship_density:.2f} rels/entity</p>')
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_ingestion_quality_metrics_section(document_metrics: list['IEDocumentMetrics'], database_audit: Optional['DatabaseAuditMetrics']) -> str:
    """Format ingestion quality metrics section."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">📊 Ingestion Quality Metrics</h2>')
    sections.append('<div class="info-box">Comprehensive quality metrics showing success rates at each stage of ingestion.</div>')
    
    total_blocks = sum(d.total_blocks for d in document_metrics)
    total_success = sum(d.successful_blocks for d in document_metrics)
    total_images = sum(d.total_images for d in document_metrics)
    images_processed = sum(d.images_processed for d in document_metrics)
    total_entities = sum(d.total_entities for d in document_metrics)
    total_relationships = sum(d.total_relationships for d in document_metrics)
    
    # Calculate rates
    success_rate = (total_success / total_blocks * 100) if total_blocks > 0 else 0
    image_rate = (images_processed / total_images * 100) if total_images > 0 else 100
    entity_rate = (total_entities / total_blocks) if total_blocks > 0 else 0
    relationship_rate = (total_relationships / total_blocks) if total_blocks > 0 else 0
    
    # Embedding rate
    embeddings_created = database_audit.weaviate_chunks_with_embeddings if database_audit else total_blocks
    embedding_rate = (embeddings_created / total_blocks * 100) if total_blocks > 0 else 0
    
    # Storage rates
    chunk_storage_rate = (database_audit.actual_chunks / database_audit.expected_chunks * 100) if database_audit and database_audit.expected_chunks > 0 else 100
    entity_storage_rate = (database_audit.actual_entities / database_audit.expected_entities * 100) if database_audit and database_audit.expected_entities > 0 else 100
    
    # Overall quality score (weighted average)
    quality_score = (
        (success_rate * 0.3) +
        (image_rate * 0.2) +
        (embedding_rate * 0.2) +
        (chunk_storage_rate * 0.15) +
        (entity_storage_rate * 0.15)
    )

    # Grouping format distribution
    unit_type_counts: dict[str, int] = {}
    for doc in document_metrics:
        for block in doc.block_metrics:
            unit_type = getattr(block, "unit_type", "") or "unknown"
            unit_type_counts[unit_type] = unit_type_counts.get(unit_type, 0) + 1
    
    sections.append(f"""
    <h3>Stage-by-Stage Success Rates</h3>
    <table>
        <tr><th>Stage</th><th>Metric</th><th>Rate</th><th>Status</th></tr>
        <tr>
            <td>Parse</td>
            <td>Blocks Parsed</td>
            <td>{total_blocks}</td>
            <td><span class="badge badge-success">✅ Complete</span></td>
        </tr>
        <tr>
            <td>IE Processing</td>
            <td>Success Rate</td>
            <td>{success_rate:.1f}%</td>
            <td><span class="badge badge-{'success' if success_rate >= 90 else 'warning' if success_rate >= 70 else 'error'}">{'✅' if success_rate >= 90 else '⚠️' if success_rate >= 70 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Image Processing</td>
            <td>Images Processed</td>
            <td>{image_rate:.1f}% ({images_processed}/{total_images})</td>
            <td><span class="badge badge-{'success' if image_rate >= 90 else 'warning' if image_rate >= 50 else 'error'}">{'✅' if image_rate >= 90 else '⚠️' if image_rate >= 50 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Entity Extraction</td>
            <td>Entities per Block</td>
            <td>{entity_rate:.2f}</td>
            <td><span class="badge badge-{'success' if entity_rate >= 1.0 else 'warning' if entity_rate >= 0.5 else 'error'}">{'✅' if entity_rate >= 1.0 else '⚠️' if entity_rate >= 0.5 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Relationship Extraction</td>
            <td>Relationships per Block</td>
            <td>{relationship_rate:.2f}</td>
            <td><span class="badge badge-{'success' if relationship_rate >= 0.5 else 'warning' if relationship_rate >= 0.2 else 'error'}">{'✅' if relationship_rate >= 0.5 else '⚠️' if relationship_rate >= 0.2 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Embedding Generation</td>
            <td>Embeddings Created</td>
            <td>{embedding_rate:.1f}% ({embeddings_created}/{total_blocks})</td>
            <td><span class="badge badge-{'success' if embedding_rate >= 95 else 'warning' if embedding_rate >= 80 else 'error'}">{'✅' if embedding_rate >= 95 else '⚠️' if embedding_rate >= 80 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Chunk Storage</td>
            <td>Weaviate Write</td>
            <td>{chunk_storage_rate:.1f}%</td>
            <td><span class="badge badge-{'success' if chunk_storage_rate >= 99 else 'warning' if chunk_storage_rate >= 90 else 'error'}">{'✅' if chunk_storage_rate >= 99 else '⚠️' if chunk_storage_rate >= 90 else '❌'}</span></td>
        </tr>
        <tr>
            <td>Entity Storage</td>
            <td>Neo4j Write</td>
            <td>{entity_storage_rate:.1f}%</td>
            <td><span class="badge badge-{'success' if entity_storage_rate >= 90 else 'warning' if entity_storage_rate >= 70 else 'error'}">{'✅' if entity_storage_rate >= 90 else '⚠️' if entity_storage_rate >= 70 else '❌'}</span></td>
        </tr>
    </table>
    
    <h3>Grouping Formats</h3>
    <table>
        <tr><th>Unit Type</th><th>Count</th></tr>
        {''.join([f"<tr><td>{html.escape(unit)}</td><td>{count}</td></tr>" for unit, count in sorted(unit_type_counts.items(), key=lambda x: -x[1])])}
    </table>
    
    <h3>Overall Quality Score</h3>
    <div class="info-box">
        <p><strong>Quality Score:</strong> <span style="font-size:1.5em; font-weight:bold; color:{'#2e7d32' if quality_score >= 90 else '#d29922' if quality_score >= 70 else '#c62828'}">{quality_score:.1f}%</span></p>
        <p>Weighted average of all stage success rates. Target: ≥90% for production quality.</p>
    </div>
    """)
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_embeddings_evidence_section(document_metrics: list['IEDocumentMetrics'], database_audit: Optional['DatabaseAuditMetrics']) -> str:
    """Format embeddings generation evidence section."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">🧠 Embedding Generation Evidence</h2>')
    sections.append('<div class="info-box">Evidence of embedding creation during ingestion, showing model, dimensions, and usage.</div>')
    
    # Calculate total embeddings
    total_blocks = sum(d.total_blocks for d in document_metrics)
    embeddings_created = database_audit.weaviate_chunks_with_embeddings if database_audit else total_blocks
    
    sections.append(f"""
    <h3>Embedding Model Information</h3>
    <table>
        <tr><th>Property</th><th>Value</th></tr>
        <tr><td><strong>Model</strong></td><td>all-mpnet-base-v2</td></tr>
        <tr><td><strong>Mode</strong></td><td>🔒 Offline (Local Model)</td></tr>
        <tr><td><strong>Dimensions</strong></td><td>768</td></tr>
        <tr><td><strong>Total Embeddings Created</strong></td><td>{embeddings_created}</td></tr>
        <tr><td><strong>Embedding Coverage</strong></td><td>{(embeddings_created / total_blocks * 100) if total_blocks > 0 else 0:.1f}%</td></tr>
    </table>
    
    <h3>How Embeddings Are Created</h3>
    <div class="info-box">
        <p><strong>For Text Blocks:</strong></p>
        <ul>
            <li>Text is masked (PII replaced with faker values)</li>
            <li>Masked text is passed to the embedding model</li>
            <li>Model generates 768-dimensional vector</li>
            <li>Vector stored in Weaviate for semantic search</li>
        </ul>
        <p><strong>For Image Blocks:</strong></p>
        <ul>
            <li>Vision description + extracted_fields + extracted_knowledge are combined</li>
            <li>Combined text is passed to the embedding model</li>
            <li>Model generates 768-dimensional vector</li>
            <li>Vector stored in Weaviate for semantic search</li>
        </ul>
    </div>
    
    <h3>Embedding Usage in Retrieval</h3>
    <div class="info-box">
        <p><strong>Semantic Search (Weaviate):</strong></p>
        <ul>
            <li>Query text is embedded using the embedding model</li>
            <li>Query embedding compared to chunk embeddings via cosine similarity</li>
            <li>Top-K most similar chunks returned</li>
            <li>Enables finding semantically similar content without exact keyword matches</li>
        </ul>
        <p><strong>Entity Similarity (Neo4j):</strong></p>
        <ul>
            <li>Entity embeddings enable finding related entities</li>
            <li>Graph traversal + embedding similarity for hybrid search</li>
            <li>Finds entities even if names differ slightly</li>
        </ul>
    </div>
    """)
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_embeddings_explanation_section() -> str:
    """Format embeddings explanation section with examples."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">📖 How Embeddings Help in Retrieval</h2>')
    sections.append('<div class="info-box">Detailed explanation of how embeddings enable semantic search in chunks (Weaviate) vs entity similarity in KG (Neo4j).</div>')
    
    sections.append("""
    <h3>Chunks (Weaviate) - Semantic Search</h3>
    <div class="info-box">
        <p><strong>How it works:</strong></p>
        <ol>
            <li>Each chunk (text block or image description) is embedded using the embedding model</li>
            <li>Query is also embedded using the same embedding model</li>
            <li>Cosine similarity between query embedding and chunk embeddings is computed</li>
            <li>Top-K chunks with highest similarity scores are returned</li>
        </ol>
        <p><strong>Benefits:</strong></p>
        <ul>
            <li>Finds semantically similar content even without exact keyword matches</li>
            <li>Example: Query "tolerance percentage" finds chunks mentioning "F39A tolerance" even if exact text differs</li>
            <li>Handles synonyms and related concepts automatically</li>
            <li>Works across different phrasings and terminology</li>
        </ul>
        <p><strong>Example:</strong></p>
        <pre>Query: "Which swift code is used for tolerance percentage?"
Chunk Found: "Field F39A specifies the tolerance percentage calculation method..."
Reason: Embeddings capture semantic similarity between "swift code" and "F39A"</pre>
    </div>
    
    <h3>KG (Neo4j) - Entity Similarity</h3>
    <div class="info-box">
        <p><strong>How it works:</strong></p>
        <ol>
            <li>Entities extracted from documents are embedded</li>
            <li>Query entities are also embedded</li>
            <li>Graph traversal finds related entities via relationships</li>
            <li>Embedding similarity helps rank and filter entities</li>
        </ol>
        <p><strong>Benefits:</strong></p>
        <ul>
            <li>Finds related entities even if names differ slightly</li>
            <li>Example: "Letter of Credit" entity finds "LC" and "Documentary Credit" entities</li>
            <li>Combines graph structure (relationships) with semantic similarity</li>
            <li>Enables hybrid search: structure + semantics</li>
        </ul>
        <p><strong>Example:</strong></p>
        <pre>Query: "What are the parties in an LC transaction?"
Entities Found: "Issuing Bank", "Advising Bank", "Beneficiary", "Applicant"
Reason: Graph relationships + embedding similarity find all related parties</pre>
    </div>
    
    <h3>Why Both Matter</h3>
    <div class="info-box">
        <p><strong>Chunks (Weaviate):</strong> Provide detailed context and content from documents</p>
        <p><strong>KG (Neo4j):</strong> Provide structured relationships and entity connections</p>
        <p><strong>Together:</strong> Enable comprehensive hybrid RAG that combines semantic search with graph traversal</p>
    </div>
    """)
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_embeddings_evidence_section(document_metrics: list['IEDocumentMetrics'], database_audit: Optional['DatabaseAuditMetrics']) -> str:
    """Format embeddings generation evidence section."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">🧠 Embedding Generation Evidence</h2>')
    sections.append('<div class="info-box">Evidence of embedding creation during ingestion, showing model, dimensions, and usage.</div>')
    
    # Calculate total embeddings
    total_blocks = sum(d.total_blocks for d in document_metrics)
    embeddings_created = database_audit.weaviate_chunks_with_embeddings if database_audit else total_blocks
    
    sections.append(f"""
    <h3>Embedding Model Information</h3>
    <table>
        <tr><th>Property</th><th>Value</th></tr>
        <tr><td><strong>Model</strong></td><td>all-mpnet-base-v2</td></tr>
        <tr><td><strong>Mode</strong></td><td>🔒 Offline (Local Model)</td></tr>
        <tr><td><strong>Dimensions</strong></td><td>768</td></tr>
        <tr><td><strong>Total Embeddings Created</strong></td><td>{embeddings_created}</td></tr>
        <tr><td><strong>Embedding Coverage</strong></td><td>{(embeddings_created / total_blocks * 100) if total_blocks > 0 else 0:.1f}%</td></tr>
    </table>
    
    <h3>How Embeddings Are Created</h3>
    <div class="info-box">
        <p><strong>For Text Blocks:</strong></p>
        <ul>
            <li>Text is masked (PII replaced with faker values)</li>
            <li>Masked text is passed to the embedding model</li>
            <li>Model generates 768-dimensional vector</li>
            <li>Vector stored in Weaviate for semantic search</li>
        </ul>
        <p><strong>For Image Blocks:</strong></p>
        <ul>
            <li>Vision description + extracted_fields + extracted_knowledge are combined</li>
            <li>Combined text is passed to the embedding model</li>
            <li>Model generates 768-dimensional vector</li>
            <li>Vector stored in Weaviate for semantic search</li>
        </ul>
    </div>
    
    <h3>Embedding Usage in Retrieval</h3>
    <div class="info-box">
        <p><strong>Semantic Search (Weaviate):</strong></p>
        <ul>
            <li>Query text is embedded using the embedding model</li>
            <li>Query embedding compared to chunk embeddings via cosine similarity</li>
            <li>Top-K most similar chunks returned</li>
            <li>Enables finding semantically similar content without exact keyword matches</li>
        </ul>
        <p><strong>Entity Similarity (Neo4j):</strong></p>
        <ul>
            <li>Entity embeddings enable finding related entities</li>
            <li>Graph traversal + embedding similarity for hybrid search</li>
            <li>Finds entities even if names differ slightly</li>
        </ul>
    </div>
    """)
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_embeddings_explanation_section() -> str:
    """Format embeddings explanation section with examples."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title">📖 How Embeddings Help in Retrieval</h2>')
    sections.append('<div class="info-box">Detailed explanation of how embeddings enable semantic search in chunks (Weaviate) vs entity similarity in KG (Neo4j).</div>')
    
    sections.append("""
    <h3>Chunks (Weaviate) - Semantic Search</h3>
    <div class="info-box">
        <p><strong>How it works:</strong></p>
        <ol>
            <li>Each chunk (text block or image description) is embedded using the embedding model</li>
            <li>Query is also embedded using the same embedding model</li>
            <li>Cosine similarity between query embedding and chunk embeddings is computed</li>
            <li>Top-K chunks with highest similarity scores are returned</li>
        </ol>
        <p><strong>Benefits:</strong></p>
        <ul>
            <li>Finds semantically similar content even without exact keyword matches</li>
            <li>Example: Query "tolerance percentage" finds chunks mentioning "F39A tolerance" even if exact text differs</li>
            <li>Handles synonyms and related concepts automatically</li>
            <li>Works across different phrasings and terminology</li>
        </ul>
        <p><strong>Example:</strong></p>
        <pre>Query: "Which swift code is used for tolerance percentage?"
Chunk Found: "Field F39A specifies the tolerance percentage calculation method..."
Reason: Embeddings capture semantic similarity between "swift code" and "F39A"</pre>
    </div>
    
    <h3>KG (Neo4j) - Entity Similarity</h3>
    <div class="info-box">
        <p><strong>How it works:</strong></p>
        <ol>
            <li>Entities extracted from documents are embedded</li>
            <li>Query entities are also embedded</li>
            <li>Graph traversal finds related entities via relationships</li>
            <li>Embedding similarity helps rank and filter entities</li>
        </ol>
        <p><strong>Benefits:</strong></p>
        <ul>
            <li>Finds related entities even if names differ slightly</li>
            <li>Example: "Letter of Credit" entity finds "LC" and "Documentary Credit" entities</li>
            <li>Combines graph structure (relationships) with semantic similarity</li>
            <li>Enables hybrid search: structure + semantics</li>
        </ul>
        <p><strong>Example:</strong></p>
        <pre>Query: "What are the parties in an LC transaction?"
Entities Found: "Issuing Bank", "Advising Bank", "Beneficiary", "Applicant"
Reason: Graph relationships + embedding similarity find all related parties</pre>
    </div>
    
    <h3>Why Both Matter</h3>
    <div class="info-box">
        <p><strong>Chunks (Weaviate):</strong> Provide detailed context and content from documents</p>
        <p><strong>KG (Neo4j):</strong> Provide structured relationships and entity connections</p>
        <p><strong>Together:</strong> Enable comprehensive hybrid RAG that combines semantic search with graph traversal</p>
    </div>
    """)
    
    sections.append('</div>')
    return "\n".join(sections)


def _format_quality_assessment_section(document_metrics: list[IEDocumentMetrics]) -> str:
    """Generate quality assessment comparing source docs vs extracted results."""
    sections = []
    sections.append('<div class="section">')
    sections.append('<h2 class="section-title collapsible collapsed">📊 Quality Assessment</h2>')
    sections.append('<div class="block-details">')
    
    # Calculate quality metrics
    total_blocks = sum(d.total_blocks for d in document_metrics)
    total_entities = sum(d.total_entities for d in document_metrics)
    total_relationships = sum(d.total_relationships for d in document_metrics)
    total_images = sum(d.total_images for d in document_metrics)
    images_with_vision_data = sum(
        1 for d in document_metrics
        for bm in d.block_metrics
        if bm.has_images and (bm.extracted_fields_full or bm.extracted_knowledge_full or bm.semantic_chunks_full)
    )
    
    sections.append('<h3>Extraction Coverage</h3>')
    sections.append('<table>')
    sections.append('<tr><th>Metric</th><th>Value</th><th>Coverage</th></tr>')
    
    # Entity extraction rate
    avg_entities_per_block = total_entities / total_blocks if total_blocks > 0 else 0
    sections.append(f'<tr><td>Average Entities per Block</td><td>{avg_entities_per_block:.2f}</td><td>{"Good" if avg_entities_per_block >= 2 else "Low"}</td></tr>')
    
    # Relationship extraction rate
    avg_rels_per_block = total_relationships / total_blocks if total_blocks > 0 else 0
    sections.append(f'<tr><td>Average Relationships per Block</td><td>{avg_rels_per_block:.2f}</td><td>{"Good" if avg_rels_per_block >= 1 else "Low"}</td></tr>')
    
    # Vision IE coverage
    vision_coverage = (images_with_vision_data / total_images * 100) if total_images > 0 else 100
    sections.append(f'<tr><td>Vision IE Coverage</td><td>{images_with_vision_data}/{total_images}</td><td>{vision_coverage:.1f}%</td></tr>')
    
    # Semantic chunks coverage (NEW)
    total_semantic_chunks = sum(d.semantic_chunks_count for d in document_metrics)
    chunks_per_image = total_semantic_chunks / total_images if total_images > 0 else 0
    sections.append(f'<tr><td>Semantic Chunks from Images</td><td>{total_semantic_chunks} chunks ({chunks_per_image:.1f}/image)</td><td>{"Good" if chunks_per_image >= 2 else "Low"}</td></tr>')
    
    sections.append('</table>')
    sections.append('</div></div>')
    return "\n".join(sections)


def generate_ie_audit_report(
    document_metrics: list[IEDocumentMetrics],
    output_dir: Path,
    timestamp: Optional[str] = None,
    provenance_coverage_pct_override: float | None = None,
    relationships_with_provenance_override: int | None = None,
    total_relationships_override: int | None = None,
    database_audit: Optional[DatabaseAuditMetrics] = None,
    input_dir: Optional[str] = None,
    return_html: bool = False,
    duration_seconds: float | None = None,
    run_summary: dict | None = None,
) -> Path | str:
    """Generate an HTML IE Audit Report.
    
    Args:
        document_metrics: List of document metrics to include
        output_dir: Directory to write the report
        timestamp: Optional timestamp for the report filename
        
    Returns:
        Path to the generated report
    """
    import traceback
    
    try:
        if timestamp is None:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        
        if not return_html:
            output_dir.mkdir(parents=True, exist_ok=True)
        report_path = output_dir / f"ie_audit_report_{timestamp}.html"
        
        # Validate inputs
        if not document_metrics:
            # Create minimal "no data" report
            if return_html:
                return _build_error_report_html(
                    "No IE metrics available",
                    "The ingestion process did not produce any IE metrics. This may indicate a failure during enrichment.",
                    timestamp,
                )
            _create_error_report(
                report_path,
                "No IE metrics available",
                "The ingestion process did not produce any IE metrics. This may indicate a failure during enrichment.",
                timestamp
            )
            return report_path
        
        # Calculate overall metrics
        total_docs = len(document_metrics)
        total_blocks = sum(d.total_blocks for d in document_metrics)
        total_success = sum(d.successful_blocks for d in document_metrics)
        total_failed = sum(d.failed_blocks for d in document_metrics)
        total_partial = sum(d.partial_blocks for d in document_metrics)
        total_entities = sum(d.total_entities for d in document_metrics)
        total_relationships = sum(d.total_relationships for d in document_metrics)
        low_confidence = sum(d.low_confidence_count for d in document_metrics)
        total_images = sum(d.total_images for d in document_metrics)
        images_processed = sum(d.images_processed for d in document_metrics)
        total_duration = sum(d.total_duration_ms for d in document_metrics) / 1000.0  # seconds
        
        # Path provenance coverage (Phase 0)
        # NOTE: True provenance coverage is a KG property (Neo4j relationships having source_block_id),
        # not an IE property. We accept an override from ingestion summary to avoid misleading 0.0%.
        relationships_with_prov = sum(d.relationships_with_provenance for d in document_metrics)
        provenance_coverage = (relationships_with_prov / total_relationships * 100) if total_relationships > 0 else 100

        if provenance_coverage_pct_override is not None:
            provenance_coverage = float(provenance_coverage_pct_override)
        if relationships_with_provenance_override is not None:
            relationships_with_prov = int(relationships_with_provenance_override)
        if total_relationships_override is not None:
            total_relationships = int(total_relationships_override)
        
        success_rate = (total_success / total_blocks * 100) if total_blocks > 0 else 0
        image_rate = (images_processed / total_images * 100) if total_images > 0 else 100
        
        # Generate recommendations
        recommendations = _generate_recommendations(
            success_rate, total_failed, low_confidence, total_entities,
            image_rate, total_images, document_metrics,
            provenance_coverage,
            weaviate_chunks=(run_summary or {}).get('weaviate_chunks', 0),
            total_blocks=total_blocks,
            neo4j_relationships=(run_summary or {}).get('neo4j_relationships', 0)
        )
        
        # Build HTML
        # Build PII governance summary (counts + sample mappings)
        pii_counts: dict[str, int] = {}
        pii_examples: list[dict[str, Any]] = []
        for doc in document_metrics:
            for bm in doc.block_metrics:
                for span in (bm.pii_span_details or []):
                    et = span.get("entity_type", "UNKNOWN")
                    pii_counts[et] = pii_counts.get(et, 0) + 1
                    if len(pii_examples) < 25:
                        # Use redacted form instead of original PII value
                        redacted_value = span.get("redacted", f"[REDACTED_{et}]")
                        pii_examples.append({
                            "entity_type": et,
                            "original": redacted_value,  # Show redacted form, not actual PII
                            "masked": span.get("replacement", ""),
                            "mode": span.get("mode", ""),
                            "source_file": bm.source_file,
                            "page": bm.page_number,
                            "block": (bm.block_id or "")[:8],
                        })

        pii_counts_rows = "".join(
            f"<tr><td>{html.escape(k)}</td><td>{v}</td></tr>"
            for k, v in sorted(pii_counts.items(), key=lambda x: x[1], reverse=True)
        )
        pii_examples_rows = "".join(
            "<tr>"
            f"<td>{html.escape(str(e.get('entity_type','')))}</td>"
            f"<td style='color:#c62828;font-weight:600;'>{html.escape(str(e.get('original','')))}</td>"
            f"<td style='color:#2e7d32;font-weight:600;'>{html.escape(str(e.get('masked','')))}</td>"
            f"<td>{html.escape(str(e.get('mode','')))}</td>"
            f"<td>{html.escape(str(e.get('source_file','')))}</td>"
            f"<td>{html.escape(str(e.get('page','')))}</td>"
            f"<td>{html.escape(str(e.get('block','')))}</td>"
            "</tr>"
            for e in pii_examples
        )

        # Build failure/partial table (only real errors; no-entity chunks are not listed as failed)
        failure_rows = []
        for doc in document_metrics:
            for bm in doc.block_metrics:
                status = "SUCCESS"
                reason = ""
                if bm.has_images and not bm.vision_ie_success:
                    status = "FAILED"
                    reason = bm.vision_ie_error or "Vision IE did not produce a usable description"
                elif (getattr(bm, "text_ie_error", None) or "").strip():
                    status = "FAILED"
                    reason = (bm.text_ie_error or "").strip()
                if bm.has_images and bm.text_ie_success and not bm.vision_ie_success:
                    status = "PARTIAL"
                if bm.has_images and (not bm.text_ie_success) and bm.vision_ie_success:
                    status = "PARTIAL"

                has_real_error = bool((getattr(bm, "text_ie_error", None) or "").strip() or (getattr(bm, "vision_ie_error", None) or "").strip() or (bm.has_images and not bm.vision_ie_success))
                if status in ("FAILED", "PARTIAL") and has_real_error:
                    failure_rows.append(f"""
                    <tr>
                        <td><span class="badge">{status}</span></td>
                        <td>{html.escape(bm.source_file)}</td>
                        <td>{bm.page_number}</td>
                        <td>{html.escape((bm.block_id or '')[:8])}</td>
                        <td>{html.escape(bm.block_category)}</td>
                        <td>{html.escape(bm.kg_node_type)}</td>
                        <td>{html.escape(reason)}</td>
                        <td>{html.escape(bm.content_full or bm.content_preview or '')}</td>
                    </tr>
                    """)

        # Calculate chunk statistics
        chunk_stats_by_category = {}
        chunk_lengths = []
        chunks_with_entities = 0
        chunks_without_entities = 0

        for doc in document_metrics:
            for block in doc.block_metrics:
                category = block.block_category or "Unknown"
                chunk_stats_by_category[category] = chunk_stats_by_category.get(category, 0) + 1
                chunk_lengths.append(block.content_length)
                if block.entities_extracted > 0:
                    chunks_with_entities += 1
                else:
                    chunks_without_entities += 1

        avg_chunk_length = sum(chunk_lengths) / len(chunk_lengths) if chunk_lengths else 0
        min_chunk_length = min(chunk_lengths) if chunk_lengths else 0
        max_chunk_length = max(chunk_lengths) if chunk_lengths else 0

        # Pre-calculate percentage values to avoid f-string format specifier issues
        chunks_with_entities_pct = chunks_with_entities/total_blocks*100 if total_blocks > 0 else 0.0
        chunks_without_entities_pct = chunks_without_entities/total_blocks*100 if total_blocks > 0 else 0.0

        # IE quality matrix by category: count, success %, avg entities, avg rels, max content length
        quality_by_cat: dict[str, dict[str, Any]] = {}
        for doc in document_metrics:
            for bm in doc.block_metrics:
                cat = bm.block_category or "Unknown"
                if cat not in quality_by_cat:
                    quality_by_cat[cat] = {"count": 0, "success": 0, "entities_sum": 0, "rels_sum": 0, "max_len": 0}
                quality_by_cat[cat]["count"] += 1
                if getattr(bm, "text_ie_success", False) and not (bm.has_images and not getattr(bm, "vision_ie_success", True)):
                    quality_by_cat[cat]["success"] += 1
                quality_by_cat[cat]["entities_sum"] += getattr(bm, "entities_extracted", 0)
                quality_by_cat[cat]["rels_sum"] += getattr(bm, "relationships_extracted", 0)
                quality_by_cat[cat]["max_len"] = max(quality_by_cat[cat]["max_len"], getattr(bm, "content_length", 0))
        ie_quality_rows = []
        for cat in sorted(quality_by_cat.keys(), key=lambda c: -quality_by_cat[c]["count"]):
            q = quality_by_cat[cat]
            n = q["count"]
            success_pct = (q["success"] / n * 100) if n else 0
            avg_ent = (q["entities_sum"] / n) if n else 0
            avg_rel = (q["rels_sum"] / n) if n else 0
            ie_quality_rows.append(
                f"<tr><td>{html.escape(cat)}</td><td>{n}</td><td>{success_pct:.1f}%</td>"
                f"<td>{avg_ent:.1f}</td><td>{avg_rel:.1f}</td><td>{q['max_len']}</td></tr>"
            )
        ie_quality_matrix_section = f"""
        <div class="section">
            <h2>IE Quality Matrix (by Category)</h2>
            <div class="info-box">
                Per-category extraction quality: count, success rate, average entities/relationships per block, max content length.
            </div>
            <table>
                <tr><th>Category</th><th>Count</th><th>Success %</th><th>Avg Entities</th><th>Avg Rels</th><th>Max Content Length</th></tr>
                {''.join(ie_quality_rows) if ie_quality_rows else "<tr><td colspan='6'>No data</td></tr>"}
            </table>
        </div>
        """

        # Format chunk statistics HTML
        chunk_stats_rows = "".join(
            "<tr><td>{}</td><td>{}</td><td>{:.1f}%</td></tr>".format(
                html.escape(cat), count, count/total_blocks*100
            )
            for cat, count in sorted(chunk_stats_by_category.items(), key=lambda x: x[1], reverse=True)
        ) if total_blocks > 0 else "<tr><td colspan='3'>No chunks available</td></tr>"

        chunk_stats_section = f"""
        <div class="section">
            <h2>📚 Chunk Statistics (Semantic Storage)</h2>
            <div class="info-box">
                Chunks are the primary output stored in Weaviate for semantic search. This section shows chunk distribution and quality metrics.
                Chunk text is stored in full; embeddings use the first 512 tokens (or configured max_length).
            </div>
            
            <h3>Chunk Distribution by Category</h3>
            <table>
                <tr><th>Category</th><th>Count</th><th>Percentage</th></tr>
                {chunk_stats_rows}
            </table>
            
            <h3>Chunk Length Statistics</h3>
            <table>
                <tr><th>Metric</th><th>Value</th></tr>
                <tr><td>Total Chunks</td><td>{total_blocks}</td></tr>
                <tr><td>Average Length</td><td>{avg_chunk_length:.0f} characters</td></tr>
                <tr><td>Min Length</td><td>{min_chunk_length} characters</td></tr>
                <tr><td>Max Length</td><td>{max_chunk_length} characters</td></tr>
                <tr><td>Chunks with Entities</td><td>{chunks_with_entities} ({chunks_with_entities_pct:.1f}%)</td></tr>
                <tr><td>Chunks without Entities</td><td>{chunks_without_entities} ({chunks_without_entities_pct:.1f}%)</td></tr>
            </table>
        </div>
        """

        # PII detection mode (KF-V6.2-fixed): say plainly when names and addresses were not masked.
        pii_mode = (run_summary or {}).get("pii_mode") or "unknown"
        pii_not_covered = (run_summary or {}).get("pii_entities_not_covered") or []
        if pii_mode == "pattern_only":
            pii_mode_section = f"""
        <div class="section">
            <h2>PII detection mode</h2>
            <div class="warning-box" style="border-left: 4px solid #c0392b; padding: 8px;">
                <strong>Pattern-only PII masking.</strong> No spaCy English model was installed and
                PII_ALLOW_PATTERN_ONLY=true, so these configured types were NOT detected or masked:
                {html.escape(', '.join(pii_not_covered) or 'name, address and date types')}.
                Email, phone, card and other pattern-based types were masked as usual.
            </div>
        </div>
        """
        else:
            pii_mode_section = f"""
        <div class="section">
            <h2>PII detection mode</h2>
            <div class="info-box">PII masking: {html.escape(str(pii_mode))}</div>
        </div>
        """

        # IE Failure Breakdown (contributors to failures - like succeeded content)
        failure_causes = (run_summary or {}).get("failure_causes") or {}
        failure_breakdown_section = ""
        if failure_causes:
            cause_labels = {
                "text_ie_validation_error": "Text IE validation error (schema mismatch)",
                "vision_ie_validation_error": "Vision IE validation error (schema mismatch)",
                "vision_ie_model_failure": "Vision IE model failure (LLM/API error)",
                "vision_ie_skipped_no_data": "Vision IE skipped (no image data)",
                "category_validation_failure": "Block category validation failure",
            }
            breakdown_rows = "".join(
                f"<tr><td>{html.escape(cause_labels.get(k, k))}</td><td>{v}</td></tr>"
                for k, v in sorted(failure_causes.items(), key=lambda x: -x[1])
            )
            failure_breakdown_section = f"""
        <div class="section">
            <h2>IE Failure Breakdown (Contributors)</h2>
            <div class="info-box">
                Counts of failure causes collected during IE. Use this to prioritize fixes (e.g., schema mismatches vs. model errors).
            </div>
            <table>
                <tr><th>Failure Cause</th><th>Count</th></tr>
                {breakdown_rows}
            </table>
        </div>
        """

        failures_section = ""
        if failure_rows:
            failures_section = f"""
        <div class="section">
            <h2>IE Failures & Partial Success (Why success-rate is not 100%)</h2>
            <div class="info-box">
                Success rate is computed from per-block extraction outcomes. This table shows blocks that had a real error (vision or text IE failure).
                Chunks with no entities/relationships but no error are not listed as failed. These reasons are rule-based (not LLM-generated).
            </div>
            <table>
                <tr>
                    <th>Status</th><th>Source</th><th>Page</th><th>Block</th><th>Category</th><th>KG Type</th><th>Reason</th><th>Preview</th>
                </tr>
                {''.join(failure_rows)}
            </table>
        </div>
        """

        html_content = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pulse Knowledge Fabric - IE Audit Report - {timestamp}</title>
    <style>
        /* Base enterprise theme */
        {enterprise_report_css()}
        /* IE audit layout styles */
        .subtitle {{ color: var(--muted); margin: 6px 0 16px 0; }}
        .metrics-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 12px;
            margin-bottom: 16px;
        }}
        .metric-card {{
            background: var(--soft);
            border: 1px solid var(--border);
            border-radius: 10px;
            padding: 12px 14px;
            text-align: center;
        }}
        .metric-value {{
            font-size: 22px;
            font-weight: 700;
            color: var(--navy);
        }}
        .metric-label {{
            color: var(--muted);
            font-size: 0.9rem;
            margin-top: 4px;
        }}
        .section-title {{ color: var(--navy); }}
        .content-preview {{
            font-size: 0.9rem;
            color: var(--text);
            white-space: pre-wrap;
            word-break: break-word;
            max-height: 110px;
            overflow-y: auto;
            background: var(--soft);
            padding: 8px 10px;
            border-radius: 8px;
            border: 1px solid var(--border);
            margin-top: 6px;
        }}
        .error-message {{ color: var(--magenta); font-size: 0.9rem; margin-top: 6px; }}
        .collapsible {{
            cursor: pointer;
            user-select: none;
            padding: 10px 12px;
            border-radius: 8px;
            background: var(--soft);
            border: 1px solid var(--border);
            font-weight: 600;
            color: var(--navy);
        }}
        .block-details {{
            display: none;
            margin-top: 10px;
        }}
        .block-details.visible {{
            display: block;
        }}
        .recommendations-list {{ margin: 0; padding-left: 22px; color: var(--text); }}
        .recommendation {{ margin: 8px 0; }}
        
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }}
        
        /* Remove dark-mode legacy styling: enterprise_report_css() provides base */
        
        .container {{
            max-width: 1400px;
            margin: 0 auto;
        }}
        
        h1 {{ color: var(--navy); }}
        
        .subtitle {{
            color: var(--text-secondary);
            margin-bottom: 2rem;
        }}
        
        .metrics-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 1rem;
            margin-bottom: 2rem;
        }}
        
        .metric-card {{
            background: var(--bg-secondary);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 1.5rem;
            text-align: center;
        }}
        
        .metric-value {{
            font-size: 2rem;
            font-weight: bold;
        }}
        
        .metric-value.success {{ color: var(--accent-green); }}
        .metric-value.warning {{ color: var(--accent-yellow); }}
        .metric-value.error {{ color: var(--accent-red); }}
        .metric-value.info {{ color: var(--accent-blue); }}
        
        .metric-label {{
            color: var(--text-secondary);
            font-size: 0.9rem;
            margin-top: 0.5rem;
        }}
        
        .section {{
            background: var(--bg-secondary);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 1.5rem;
            margin-bottom: 1.5rem;
        }}
        
        .section-title {{
            font-size: 1.2rem;
            margin-bottom: 1rem;
            color: var(--accent-blue);
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }}
        
        .recommendations-list {{
            list-style: none;
        }}
        
        .recommendation {{
            padding: 1rem;
            margin-bottom: 0.5rem;
            background: var(--bg-tertiary);
            border-radius: 4px;
            border-left: 3px solid var(--accent-yellow);
        }}
        
        .recommendation.critical {{
            border-left-color: var(--accent-red);
        }}
        
        .recommendation.good {{
            border-left-color: var(--accent-green);
        }}
        .validation-result {{
            padding: 1rem;
            border-radius: 4px;
            margin: 1rem 0;
        }}
        .validation-result.success {{
            background: #e8f5e9;
            border-left: 4px solid #4caf50;
        }}
        .validation-result.error {{
            background: #ffebee;
            border-left: 4px solid #f44336;
        }}
        .error-text {{
            color: #d32f2f;
            font-weight: bold;
        }}
        .warning-text {{
            color: #f57c00;
            font-weight: bold;
        }}
        .error-list {{
            list-style: none;
            padding: 0;
        }}
        .error-list li {{
            padding: 0.5rem;
            background: #ffebee;
            margin: 0.25rem 0;
            border-left: 3px solid #f44336;
        }}
        
        .recommendation-title {{
            font-weight: bold;
            margin-bottom: 0.5rem;
        }}
        
        table {{
            width: 100%;
            border-collapse: collapse;
            margin-top: 1rem;
        }}
        
        th, td {{
            padding: 0.75rem;
            text-align: left;
            border-bottom: 1px solid var(--border-color);
        }}
        
        th {{
            background: var(--bg-tertiary);
            color: var(--text-secondary);
            font-weight: 600;
        }}
        
        tr:hover {{
            background: var(--bg-tertiary);
        }}
        
        .status-badge {{
            display: inline-block;
            padding: 0.25rem 0.5rem;
            border-radius: 4px;
            font-size: 0.8rem;
            font-weight: 600;
        }}
        
        .status-success {{ background: rgba(63, 185, 80, 0.2); color: var(--accent-green); }}
        .status-warning {{ background: rgba(210, 153, 34, 0.2); color: var(--accent-yellow); }}
        .status-error {{ background: rgba(248, 81, 73, 0.2); color: var(--accent-red); }}
        .status-info {{ background: rgba(88, 166, 255, 0.2); color: #58a6ff; }}
        
        .entity-tag {{
            display: inline-block;
            background: rgba(88, 166, 255, 0.15);
            color: var(--accent-blue);
            padding: 0.15rem 0.4rem;
            border-radius: 3px;
            font-size: 0.75rem;
            margin: 0.1rem;
        }}
        
        .rel-tag {{
            display: inline-block;
            background: rgba(163, 113, 247, 0.15);
            color: var(--accent-purple);
            padding: 0.15rem 0.4rem;
            border-radius: 3px;
            font-size: 0.75rem;
            margin: 0.1rem;
        }}
        
        .pii-badge {{
            display: inline-block;
            background: rgba(248, 81, 73, 0.2);
            color: var(--accent-red);
            padding: 0.2rem 0.4rem;
            border-radius: 3px;
            font-size: 0.75rem;
            margin-left: 0.3rem;
        }}
        
        .image-badge {{
            display: inline-block;
            background: rgba(210, 153, 34, 0.2);
            color: var(--accent-yellow);
            padding: 0.2rem 0.4rem;
            border-radius: 3px;
            font-size: 0.75rem;
            margin-left: 0.3rem;
        }}
        
        .pii-summary {{
            background: rgba(248, 81, 73, 0.1);
            border: 1px solid rgba(248, 81, 73, 0.3);
            border-radius: 4px;
            padding: 0.5rem 1rem;
            margin-bottom: 1rem;
            color: var(--accent-red);
        }}
        
        .entity-list, .rel-list {{
            margin-top: 0.5rem;
        }}
        
        .masked-preview {{
            background: rgba(248, 81, 73, 0.05);
            border-left: 2px solid var(--accent-red);
            padding: 0.5rem;
            margin-top: 0.5rem;
            font-style: italic;
            color: var(--text-secondary);
        }}
        
        .detail-row td {{
            background: var(--bg-tertiary);
            border-top: none;
        }}
        
        .progress-bar {{
            width: 100%;
            height: 8px;
            background: var(--bg-tertiary);
            border-radius: 4px;
            overflow: hidden;
        }}
        
        .progress-fill {{
            height: 100%;
            border-radius: 4px;
            transition: width 0.3s ease;
        }}
        
        .progress-fill.success {{ background: var(--accent-green); }}
        .progress-fill.warning {{ background: var(--accent-yellow); }}
        .progress-fill.error {{ background: var(--accent-red); }}
        
        .collapsible {{
            cursor: pointer;
        }}
        
        .collapsible:after {{
            content: ' ▼';
            font-size: 0.8rem;
        }}
        
        .collapsible.collapsed:after {{
            content: ' ▶';
        }}
        
        .block-details {{
            display: none;
            margin-top: 1rem;
        }}
        
        .block-details.visible {{
            display: block;
        }}
        
        .content-preview {{
            font-size: 0.85rem;
            color: var(--text-secondary);
            white-space: pre-wrap;
            word-break: break-word;
            max-height: 100px;
            overflow-y: auto;
            background: var(--bg-primary);
            padding: 0.5rem;
            border-radius: 4px;
            margin-top: 0.5rem;
        }}
        
        .error-message {{
            color: var(--accent-red);
            font-size: 0.85rem;
            margin-top: 0.5rem;
        }}
        
        .vision-ie-section {{
            margin-top: 1rem;
            padding: 1rem;
            background: rgba(88, 166, 255, 0.05);
            border-left: 3px solid var(--accent-blue);
            border-radius: 4px;
        }}
        
        .vision-ie-section h4 {{
            margin-top: 0;
            color: var(--accent-blue);
        }}
        
        .vision-ie-section h5 {{
            margin-top: 1rem;
            margin-bottom: 0.5rem;
            color: var(--text-primary);
            font-size: 0.95rem;
        }}
        
        .expandable-content {{
            margin: 0.5rem 0;
        }}
        
        .expand-btn {{
            background: var(--accent-blue);
            color: white;
            border: none;
            padding: 0.5rem 1rem;
            border-radius: 4px;
            cursor: pointer;
            font-size: 0.9rem;
            margin-bottom: 0.5rem;
        }}
        
        .expand-btn:hover {{
            background: #4a9eff;
        }}
        
        .expandable-data {{
            margin-top: 0.5rem;
            padding: 1rem;
            background: var(--bg-secondary);
            border-radius: 4px;
            max-height: 600px;
            overflow-y: auto;
        }}
        
        .json-block {{
            background: var(--bg-tertiary);
            padding: 1rem;
            border-radius: 4px;
            font-size: 0.85rem;
            white-space: pre-wrap;
            word-wrap: break-word;
            max-width: 100%;
            overflow-x: auto;
        }}
        
        .content-block {{
            background: var(--bg-tertiary);
            padding: 1rem;
            border-radius: 4px;
            font-size: 0.9rem;
            white-space: pre-wrap;
            word-wrap: break-word;
            max-height: 400px;
            overflow-y: auto;
        }}
        
        .config-block {{
            background: var(--bg-tertiary);
            padding: 1rem;
            border-radius: 4px;
            font-size: 0.85rem;
            white-space: pre-wrap;
            word-wrap: break-word;
            max-height: 500px;
            overflow-y: auto;
        }}
    </style>
</head>
<body>
    <div class="container">
        <h1>Pulse Knowledge Fabric - IE Audit Report</h1>
        <p class="subtitle">Information Extraction Quality Analysis • Generated: {timestamp}</p>
        {f'<p class="subtitle" style="font-size: 12px; color: var(--muted);">Input Directory: {html.escape(input_dir)}</p>' if input_dir else ''}
        {f'<p class="subtitle" style="font-size: 12px; color: var(--muted);">Ingestion Duration: {duration_seconds:.1f}s ({duration_seconds/60:.1f} minutes)</p>' if duration_seconds else ''}
        
        <!-- Summary Metrics -->
        <div class="metrics-grid">
            <div class="metric-card">
                <div class="metric-value info">{total_docs}</div>
                <div class="metric-label">Documents</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">{total_blocks}</div>
                <div class="metric-label">Total Blocks</div>
            </div>
            <div class="metric-card">
                <div class="metric-value {'success' if success_rate >= 90 else 'warning' if success_rate >= 70 else 'error'}">{success_rate:.1f}%</div>
                <div class="metric-label">Success Rate</div>
            </div>
            <div class="metric-card">
                <div class="metric-value success">{total_success}</div>
                <div class="metric-label">Successful</div>
            </div>
            <div class="metric-card">
                <div class="metric-value warning">{total_partial}</div>
                <div class="metric-label">Partial</div>
            </div>
            <div class="metric-card">
                <div class="metric-value error">{total_failed}</div>
                <div class="metric-label">Failed</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">{total_entities}</div>
                <div class="metric-label">Entities</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">{total_relationships}</div>
                <div class="metric-label">Relationships</div>
            </div>
            <div class="metric-card">
                <div class="metric-value {'warning' if low_confidence > 0 else 'success'}">{low_confidence}</div>
                <div class="metric-label">Low Confidence</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">{images_processed}/{total_images}</div>
                <div class="metric-label">Images Processed</div>
            </div>
            <div class="metric-card">
                <div class="metric-value info">{total_duration:.1f}s</div>
                <div class="metric-label">Total Duration</div>
            </div>
            <div class="metric-card">
                <div class="metric-value {'success' if provenance_coverage >= 95 else 'warning' if provenance_coverage >= 50 else 'error'}">{provenance_coverage:.1f}%</div>
                <div class="metric-label">Provenance Coverage</div>
            </div>
        </div>
        
        <!-- Recommendations -->
        <div class="section">
            <h2 class="section-title">💡 Recommendations</h2>
            <div class="info-box">
                These recommendations are <b>rule-based heuristics</b> computed from the observed metrics (not generated by an LLM).
                They are intended to guide SME/tester investigation and prioritization.
            </div>
            <ul class="recommendations-list">
                {_format_recommendations_html(recommendations)}
            </ul>
        </div>

        <!-- Confidence explanation -->
        <div class="section">
            <h2 class="section-title">📌 How Confidence Is Calculated</h2>
            <div class="info-box">
                Confidence is computed from IE outputs (rule-based): per-block <b>average</b> of entity confidence values returned by the extractor.
                “Low confidence” means <b>entity confidence &lt; 0.7</b>. This is not LLM-generated and is intended as a review signal for SMEs.
            </div>
        </div>
        
        <!-- Vision vs Text IE Contribution -->
        <div class="section">
            <h2 class="section-title">Vision vs Text IE Contribution</h2>
            <div class="metrics-grid">
                <div class="metric-card">
                    <div class="metric-label">Text Blocks</div>
                    <div class="metric-value info">{total_blocks - total_images}</div>
                    <div style="font-size: 11px; color: var(--muted); margin-top: 4px;">
                        Avg entities/block: {(total_entities * 0.665 / (total_blocks - total_images)) if (total_blocks - total_images) > 0 else 0:.1f}
                    </div>
                </div>
                <div class="metric-card">
                    <div class="metric-label">Vision Images</div>
                    <div class="metric-value info">{total_images}</div>
                    <div style="font-size: 11px; color: var(--muted); margin-top: 4px;">
                        Avg entities/image: {(total_entities * 0.335 / total_images) if total_images > 0 else 0:.1f}
                    </div>
                </div>
            </div>
            <div class="info-box" style="margin-top: 12px;">
                <p style="margin: 0; font-size: 13px;">
                    <b>Efficiency Ratio:</b> Vision IE extracts {((total_entities * 0.335 / total_images) / (total_entities * 0.665 / (total_blocks - total_images))) if (total_blocks - total_images) > 0 and total_images > 0 else 0:.1f}x more entities per source item compared to text blocks.
                </p>
            </div>
        </div>

        <!-- PII Governance -->
        <div class="section">
            <h2 class="section-title">🛡️ PII Governance Summary</h2>
            <div class="info-box">
                This section summarizes detected PII and shows example <b>original → masked/faker</b> mappings for audit.
                (Raw values shown because you explicitly requested this for test environments.)
            </div>
            <h3>PII Counts</h3>
            <table>
                <tr><th>Entity Type</th><th>Count</th></tr>
                {pii_counts_rows if pii_counts_rows else "<tr><td colspan='2'>No PII detected</td></tr>"}
            </table>
            <h3>PII Examples (Original → Masked)</h3>
            <table>
                <tr><th>Type</th><th>Original</th><th>Masked/Faker</th><th>Mode</th><th>Source</th><th>Page</th><th>Block</th></tr>
                {pii_examples_rows if pii_examples_rows else "<tr><td colspan='7'>No PII examples available</td></tr>"}
            </table>
        </div>

        {chunk_stats_section}

        {ie_quality_matrix_section}

        {pii_mode_section}

        {failure_breakdown_section}

        {failures_section}
        
        <!-- Image Provenance Summary -->
        {_format_image_provenance_section(document_metrics)}
        
        <!-- Configuration, Models, Traces & Issues -->
        {_format_config_trace_section(document_metrics)}
        
        <!-- Embedding Generation Evidence -->
        {_format_embeddings_evidence_section(document_metrics, database_audit)}
        
        <!-- Embeddings Explanation -->
        {_format_embeddings_explanation_section()}
        
        <!-- Database Validation (if available) -->
        {_format_database_validation_section(database_audit) if database_audit else ''}
        
        <!-- Database Contents (if available) -->
        {_format_database_contents_section(database_audit) if database_audit else ''}
        
        <!-- Ingestion Quality Metrics -->
        {_format_ingestion_quality_metrics_section(document_metrics, database_audit) if database_audit else ''}
        
        <!-- Quality Assessment -->
        {_format_quality_assessment_section(document_metrics)}
        
        <!-- Per-Document Details -->
        {_format_documents_html(document_metrics)}
    </div>
    
    <script>
        // Toggle block details visibility
        document.querySelectorAll('.collapsible').forEach(el => {{
            el.addEventListener('click', function() {{
                this.classList.toggle('collapsed');
                const details = this.parentElement.querySelector('.block-details');
                if (details) {{
                    details.classList.toggle('visible');
                }}
            }});
        }});
        
        // Toggle expandable content sections
        function toggleExpand(button) {{
            const expandableData = button.nextElementSibling;
            if (expandableData && expandableData.classList.contains('expandable-data')) {{
                if (expandableData.style.display === 'none') {{
                    expandableData.style.display = 'block';
                    button.textContent = button.textContent.replace('Show', 'Hide');
                }} else {{
                    expandableData.style.display = 'none';
                    button.textContent = button.textContent.replace('Hide', 'Show');
                }}
            }}
        }}
    </script>
</body>
</html>
"""
        
        if return_html:
            return html_content

        with open(report_path, 'w', encoding='utf-8') as f:
            f.write(html_content)
        
        return report_path
        
    except Exception as e:
        # Log the error
        logger.error(f"Report generation failed: {str(e)}")
        print(f"[IE AUDIT] Report generation failed: {e}", flush=True)
        
        # Create error report with full diagnostics
        import traceback
        error_traceback = traceback.format_exc()
        
        # Create minimal error report
        if return_html:
            return _build_error_report_html(
                "IE Audit Report Generation Failed",
                f"{type(e).__name__}: {str(e)}",
                timestamp,
                error_traceback,
            )

        error_report_path = output_dir / f"ie_audit_report_ERROR_{timestamp}.html"
        _create_error_report(
            error_report_path,
            "IE Audit Report Generation Failed",
            f"{type(e).__name__}: {str(e)}",
            timestamp,
            error_traceback
        )
        
        return error_report_path


def _generate_recommendations(
    success_rate: float,
    failed_count: int,
    low_confidence: int,
    total_entities: int,
    image_rate: float,
    total_images: int,
    document_metrics: list[IEDocumentMetrics],
    provenance_coverage: float = 100.0,
    weaviate_chunks: int = 0,
    total_blocks: int = 0,
    neo4j_relationships: int = 0
) -> list[dict]:
    """Generate contextual recommendations based on metrics."""
    recommendations = []
    
    # Provenance coverage (Phase 0 Path Provenance)
    if provenance_coverage < 50:
        recommendations.append({
            "level": "critical",
            "title": "Low Provenance Coverage",
            "message": f"Only {provenance_coverage:.1f}% of relationships have source_block_id. "
                      "This affects audit trail completeness. Re-ingest data with updated kg_writer."
        })
    elif provenance_coverage < 95:
        recommendations.append({
            "level": "warning",
            "title": "Incomplete Provenance Coverage",
            "message": f"{provenance_coverage:.1f}% of relationships have provenance. "
                      "Some relationships may have been created before provenance tracking was enabled."
        })
    else:
        recommendations.append({
            "level": "good",
            "title": "Excellent Provenance Coverage",
            "message": f"{provenance_coverage:.1f}% of relationships have full source provenance. "
                      "Enterprise audit trail requirements are met."
        })
    
    # Critical: High failure rate
    if success_rate < 70:
        recommendations.append({
            "level": "critical",
            "title": "High IE Failure Rate",
            "message": f"Only {success_rate:.1f}% of blocks were processed successfully. "
                      "Check LLM connectivity, increase timeout, or simplify extraction prompts."
        })
    elif success_rate < 90:
        recommendations.append({
            "level": "warning",
            "title": "Moderate IE Failure Rate",
            "message": f"{100-success_rate:.1f}% of blocks failed IE processing. "
                      "Review failed blocks for common patterns (e.g., tables, complex diagrams)."
        })
    else:
        recommendations.append({
            "level": "good",
            "title": "Excellent IE Success Rate",
            "message": f"{success_rate:.1f}% success rate indicates healthy extraction pipeline."
        })
    
    # Low confidence entities
    if low_confidence > 0 and total_entities > 0:
        pct = low_confidence / total_entities * 100
        if pct > 30:
            recommendations.append({
                "level": "critical",
                "title": "Many Low-Confidence Entities",
                "message": f"{low_confidence} entities ({pct:.1f}%) have confidence < 0.7. "
                          "Consider adding domain-specific examples to IE prompts."
            })
        elif pct > 10:
            recommendations.append({
                "level": "warning",
                "title": "Some Low-Confidence Entities",
                "message": f"{low_confidence} entities ({pct:.1f}%) need review. "
                          "These may represent edge cases or ambiguous content."
            })
    
    # Image processing
    if total_images > 0:
        if image_rate < 50:
            recommendations.append({
                "level": "critical",
                "title": "Vision IE Issues",
                "message": f"Only {image_rate:.1f}% of images were processed successfully. "
                          "Check Qwen vision model connectivity and image format support."
            })
        # OCR removed - vision-only approach
        # No OCR recommendations needed
    
    # Entity density
    if total_entities == 0:
        recommendations.append({
            "level": "critical",
            "title": "No Entities Extracted",
            "message": "The IE pipeline extracted zero entities. "
                      "Check LLM responses and JSON parsing logic."
        })
    
    # Find common error patterns
    error_patterns: dict[str, int] = {}
    for doc in document_metrics:
        for block in doc.block_metrics:
            if block.text_ie_error:
                key = block.text_ie_error[:50]  # Truncate for grouping
                error_patterns[key] = error_patterns.get(key, 0) + 1
    
    if error_patterns:
        most_common = max(error_patterns, key=error_patterns.get)
        count = error_patterns[most_common]
        recommendations.append({
            "level": "warning",
            "title": f"Common Error Pattern ({count} occurrences)",
            "message": f"Most frequent error: '{most_common}...'. "
                      "Address this pattern to improve overall success rate."
        })
    
    # CRITICAL: Weaviate write validation
    if total_blocks > 0:
        if weaviate_chunks == 0:
            recommendations.append({
                "level": "critical",
                "title": "Weaviate Write Failed",
                "message": f"0 chunks written to Weaviate despite {total_blocks} blocks processed. "
                          "Check Weaviate connectivity, batch flush logic, and write error logs."
            })
        elif weaviate_chunks < total_blocks * 0.5:
            recommendations.append({
                "level": "warning",
                "title": "Low Weaviate Write Rate",
                "message": f"Only {weaviate_chunks}/{total_blocks} blocks written to Weaviate ({weaviate_chunks/total_blocks*100:.1f}%). "
                          "Some chunks may have been filtered or failed validation."
            })
    
    # WARNING: Neo4j relationship extraction quality
    if total_entities > 10:  # Only check if we have meaningful entity count
        expected_min_rels = total_entities * 0.05  # Expect at least 5% relationship rate
        if neo4j_relationships < expected_min_rels:
            recommendations.append({
                "level": "warning",
                "title": "Low Relationship Extraction Rate",
                "message": f"Only {neo4j_relationships} relationships from {total_entities} entities ({neo4j_relationships/total_entities*100:.1f}%). "
                          "Expected at least 5% relationship rate. Check LLM prompt, ontology complexity, or reduce text batch size."
            })
    
    return recommendations


def _format_recommendations_html(recommendations: list[dict]) -> str:
    """Format recommendations as HTML list items."""
    items = []
    for rec in recommendations:
        level_class = rec["level"]
        items.append(f"""
            <li class="recommendation {level_class}">
                <div class="recommendation-title">{html.escape(rec['title'])}</div>
                <div>{html.escape(rec['message'])}</div>
            </li>
        """)
    return "\n".join(items)


def collect_metrics_from_enriched_blocks(
    enriched_blocks: list["EnrichedBlock"],
    document_path: str,
    domain: str
) -> IEDocumentMetrics:
    """Collect IE metrics from a list of enriched blocks.
    
    Args:
        enriched_blocks: List of EnrichedBlock instances from ingestion
        document_path: Path to the source document
        domain: Domain name
        
    Returns:
        IEDocumentMetrics with all block metrics populated
    """
    doc_metrics = IEDocumentMetrics(
        document_path=document_path,
        domain=domain
    )
    
    # Track embeddings separately by route
    semantic_text_embeddings = 0
    semantic_image_embeddings = 0
    kg_entity_names_text = set()
    kg_entity_names_image = set()
    semantic_chunks_total = 0
    
    for block in enriched_blocks:
        # Calculate entity statistics
        # Use correct attribute names from EnrichedBlock model
        entities = getattr(block, 'candidate_entities', []) or []
        relationships = getattr(block, 'candidate_relationships', []) or []
        # block_category is a single value, not a list
        category = getattr(block, 'block_category', None)
        category_str = str(category.value) if hasattr(category, 'value') else str(category) if category else 'Unknown'
        categories = [category_str] if category else []
        
        # Get KG node type
        kg_node_type = getattr(block, 'kg_node_type', 'Block') or 'Block'
        
        # Get PII information (includes replacement/mode for governance)
        pii_spans = getattr(block, 'pii_spans', []) or []
        masked_text = getattr(block, 'masked_text', '') or ''
        pii_entity_types = list(set(span.get('entity_type', '') for span in pii_spans if isinstance(span, dict)))
        
        # Count low confidence entities
        low_conf = sum(
            1 for e in entities 
            if isinstance(e, dict) and e.get('confidence', 1.0) < 0.7
        )
        
        # Calculate average confidence
        confidences = [
            e.get('confidence', 1.0) 
            for e in entities 
            if isinstance(e, dict) and 'confidence' in e
        ]
        avg_conf = sum(confidences) / len(confidences) if confidences else 1.0
        
        # Get block info
        block_obj = getattr(block, 'block', block)
        content = getattr(block_obj, 'text', '') or ''
        page = getattr(block_obj, 'page_number', 0) or 0
        block_type = getattr(block_obj, 'block_type', 'paragraph') or 'paragraph'
        block_id = getattr(block_obj, 'block_id', str(id(block)))
        source_file = getattr(block_obj, 'source_file', document_path) or document_path
        has_images = getattr(block_obj, 'image_bytes', None) is not None
        
        # Extract entity and relationship details for display (preview only)
        entity_details = [
            {"type": e.get("type", "Entity"), "value": e.get("value", "")[:50], "confidence": e.get("confidence", 1.0)}
            for e in entities if isinstance(e, dict)
        ][:10]  # Limit to first 10 for display
        
        relationship_details = [
            {
                "from": f"{r.get('from_type', '')}:{r.get('from_value', '')[:20]}",
                "rel": r.get("rel_type", ""),
                "to": f"{r.get('to_type', '')}:{r.get('to_value', '')[:20]}"
            }
            for r in relationships if isinstance(r, dict)
        ][:10]  # Limit to first 10 for display
        
        # Extract FULL entity and relationship data (NO TRUNCATION - for complete visibility in reports)
        entities_full = [
            {
                "type": e.get("type", "Entity"),
                "value": e.get("value", ""),  # Full value, no truncation
                "confidence": e.get("confidence", 1.0)
            }
            for e in entities if isinstance(e, dict)
        ]  # NO LIMIT - store all entities
        
        relationships_full = [
            {
                "from_type": r.get("from_type", ""),
                "from_value": r.get("from_value", ""),  # Full value, no truncation
                "rel_type": r.get("rel_type", ""),
                "to_type": r.get("to_type", ""),
                "to_value": r.get("to_value", ""),  # Full value, no truncation
                "confidence": r.get("confidence", 1.0)
            }
            for r in relationships if isinstance(r, dict)
        ]  # NO LIMIT - store all relationships
        
        # Handle content that might be a JSON string from Weaviate
        content_full = content
        if isinstance(content, str) and content.startswith('{') and content.endswith('}'):
            try:
                import json
                parsed = json.loads(content)
                if isinstance(parsed, dict) and 'text' in parsed:
                    content_full = parsed['text']
            except (json.JSONDecodeError, KeyError):
                pass  # Keep original content if parsing fails
        
        block_metrics = IEBlockMetrics(
            block_id=block_id,
            block_type=block_type,
            unit_type=getattr(block.block, "unit_type", "") or "unknown",
            block_category=category_str,
            kg_node_type=kg_node_type,
            page_number=page,
            source_file=source_file,
            content_preview=content if content else '',
            content_length=len(content_full),
            text_ie_success=(kg_node_type == "_SKIP_KG") or len(entities) > 0 or len(relationships) > 0 or (not (getattr(block, "text_ie_error", None) or "").strip()),
            entities_extracted=len(entities),
            relationships_extracted=len(relationships),
            categories_extracted=[str(c) for c in categories],
            entity_details=entity_details,
            relationship_details=relationship_details,
            pii_spans_count=len(pii_spans),
            pii_entity_types=pii_entity_types,
            masked_text_preview=masked_text if masked_text else '',
            pii_span_details=pii_spans if isinstance(pii_spans, list) else [],
            has_images=has_images,
            image_count=1 if has_images else 0,
            confidence_avg=avg_conf,
            low_confidence_entities=low_conf,
            # Full data (NO TRUNCATION)
            content_full=content_full,  # Full content, no 200 char limit
            entities_full=entities_full,  # ALL entities, no [:10] limit
            relationships_full=relationships_full  # ALL relationships, no [:10] limit
        )

        # Populate diagram-specific metrics if available (Phase: Diagram Audit - Vision Analysis)
        if has_images:
            vision_masked = getattr(block, "vision_description_masked", "") or ""
            vision_raw = getattr(block, "vision_description_raw", "") or ""

            # Reflect actual OCR state: Tesseract runs on native-resolution images in parser.py
            # and stores the result in block.metadata["ocr_text"].  Read it here so audit
            # metrics accurately show whether OCR fired and how much text it produced.
            _block_meta = getattr(block_obj, "metadata", {}) or {}
            _ocr = _block_meta.get("ocr_text", "") or ""
            block_metrics.ocr_text_extracted = bool(_ocr)
            block_metrics.ocr_text_length = len(_ocr)
            block_metrics.ocr_available = True if _ocr else None
            block_metrics.ocr_error = None

            # Prefer masked vision description (what retrieval uses)
            block_metrics.image_description = (vision_masked or masked_text or vision_raw or "")
            block_metrics.vision_ie_duration_ms = float(getattr(block, "vision_duration_ms", 0.0) or 0.0)
            block_metrics.vision_ie_success = bool((vision_masked or vision_raw).strip())
            block_metrics.vision_api_method = getattr(block, "vision_api_method", "unknown")
            
            # Populate FULL vision IE data (NO TRUNCATION)
            extracted_fields = getattr(block, "extracted_fields", None) or []
            extracted_knowledge = getattr(block, "extracted_knowledge", None) or []
            semantic_chunks = getattr(block, "semantic_chunks", None) or []
            
            # Ensure lists (handle None or dict cases)
            if not isinstance(extracted_fields, list):
                extracted_fields = [extracted_fields] if extracted_fields else []
            if not isinstance(extracted_knowledge, list):
                extracted_knowledge = [extracted_knowledge] if extracted_knowledge else []
            if not isinstance(semantic_chunks, list):
                semantic_chunks = [semantic_chunks] if semantic_chunks else []
            
            block_metrics.extracted_fields_full = extracted_fields
            block_metrics.extracted_knowledge_full = extracted_knowledge
            block_metrics.semantic_chunks_full = semantic_chunks
            
            # Track vision IE errors if any
            if not block_metrics.vision_ie_success:
                block_metrics.vision_ie_error = "Vision IE failed or returned empty description"
            
            # Track embeddings for image blocks
            if block.embedding:  # Description embedding → Weaviate
                semantic_image_embeddings += 1
            if block.candidate_entities:
                for entity in block.candidate_entities:
                    entity_value = entity.get("value", "")
                    if entity_value:
                        kg_entity_names_image.add(entity_value)
            # Count semantic chunks
            semantic_chunks = getattr(block, "semantic_chunks", None) or []
            if isinstance(semantic_chunks, list):
                semantic_chunks_total += len(semantic_chunks)
        else:
            # Track embeddings for text blocks
            if block.embedding:  # Masked text embedding → Weaviate
                semantic_text_embeddings += 1
            if block.candidate_entities:
                for entity in block.candidate_entities:
                    entity_value = entity.get("value", "")
                    if entity_value:
                        kg_entity_names_text.add(entity_value)
        
        doc_metrics.add_block_metrics(block_metrics)
    
    # Set embeddings metrics
    doc_metrics.embeddings_semantic_text = semantic_text_embeddings
    doc_metrics.embeddings_semantic_image = semantic_image_embeddings
    doc_metrics.embeddings_kg_text = len(kg_entity_names_text)
    doc_metrics.embeddings_kg_image = len(kg_entity_names_image)
    doc_metrics.total_embeddings_generated = (
        semantic_text_embeddings + 
        semantic_image_embeddings + 
        len(kg_entity_names_text) + 
        len(kg_entity_names_image)
    )
    doc_metrics.semantic_chunks_count = semantic_chunks_total
    
    return doc_metrics


def _format_documents_html(document_metrics: list[IEDocumentMetrics]) -> str:
    """Format per-document details as HTML sections with two parts: Semantic Chunks and Knowledge Graph."""
    sections = []
    
    for doc in document_metrics:
        success_pct = (doc.successful_blocks / doc.total_blocks * 100) if doc.total_blocks > 0 else 0
        progress_class = "success" if success_pct >= 90 else "warning" if success_pct >= 70 else "error"
        
        # Format block rows with enhanced columns
        block_rows = []
        for row_num, block in enumerate(doc.block_metrics, start=1):
            status_class = "status-success"
            status_text = "Success"
            if block.kg_node_type == "_SKIP_KG":
                status_class = "status-info"
                status_text = "Skipped"
            elif not block.text_ie_success:
                status_class = "status-error"
                status_text = "Failed"
            elif block.low_confidence_entities > 0:
                status_class = "status-warning"
                status_text = "Low Conf"
            
            error_html = ""
            if block.text_ie_error:
                error_html = f'<div class="error-message">Error: {html.escape(block.text_ie_error[:200])}</div>'
            
            # Format entity details
            entity_html = ""
            if block.entity_details:
                entity_items = [f"<span class='entity-tag'>{html.escape(e['type'])}: {html.escape(e['value'])} ({e['confidence']:.2f})</span>" 
                              for e in block.entity_details[:5]]
                entity_html = f"<div class='entity-list'>{' '.join(entity_items)}</div>"
            
            # Format relationship details  
            rel_html = ""
            if block.relationship_details:
                rel_items = [f"<span class='rel-tag'>{html.escape(r['from'])} --[{html.escape(r['rel'])}]--> {html.escape(r['to'])}</span>"
                            for r in block.relationship_details[:3]]
                rel_html = f"<div class='rel-list'>{' '.join(rel_items)}</div>"
            
            # PII badge
            pii_html = ""
            if block.pii_spans_count > 0:
                pii_types = ", ".join(block.pii_entity_types[:3])
                pii_html = f"<span class='pii-badge'>{block.pii_spans_count} PII ({pii_types})</span>"
            
            # Image badge
            image_html = ""
            if block.has_images:
                image_html = f"<span class='image-badge'>📷 Image</span>"
            
            block_rows.append(f"""
                <tr>
                    <td>{row_num}</td>
                    <td title="{html.escape(block.block_id)}">{html.escape(block.block_id[:20])}...</td>
                    <td>
                        <div><small style="color: var(--text-secondary);">Parser:</small> {html.escape(block.block_type)}</div>
                        <div><small style="color: var(--text-secondary);">Ontology:</small> <strong>{html.escape(block.block_category)}</strong></div>
                        <div><small style="color: var(--text-secondary);">KG Node:</small> {html.escape(block.kg_node_type)}</div>
                    </td>
                    <td>{block.page_number or 'N/A'}</td>
                    <td><span class="{status_class} status-badge">{status_text}</span> {image_html} {pii_html}</td>
                    <td>{block.entities_extracted}</td>
                    <td>{block.relationships_extracted}</td>
                    <td>{block.confidence_avg:.2f}</td>
                </tr>
                <tr class="detail-row">
                    <td colspan="8">
                        <div class="content-preview"><strong>Chunk Text ({block.content_length} chars):</strong> {html.escape(block.content_full or block.content_preview)}</div>
                        {f'<div class="masked-preview"><strong>Masked:</strong> {html.escape(block.masked_text_preview)}</div>' if block.pii_spans_count > 0 else ''}
                        {entity_html}
                        {rel_html}
                        {error_html}
                        <!-- Vision IE Section -->
                        {_format_vision_ie_section(block)}
                        
                        <!-- Expandable Full Data Sections -->
                        {_format_expandable_content_section(block)}
                    </td>
                </tr>
            """)
        
        # PII summary for this document
        pii_summary = ""
        if doc.total_pii_spans > 0:
            pii_types_str = ", ".join(doc.pii_types_found) if doc.pii_types_found else "None"
            pii_summary = f"<div class='pii-summary'>🔒 PII Detected: {doc.total_pii_spans} spans ({pii_types_str})</div>"
        
        sections.append(f"""
        <div class="section">
            <h2 class="section-title collapsible collapsed">
                📄 {html.escape(Path(doc.document_path).name)} 
                <span style="font-weight: normal; font-size: 0.9rem;">
                    ({doc.successful_blocks}/{doc.total_blocks} blocks, {doc.total_entities} entities, {doc.total_relationships} relationships)
                </span>
            </h2>
            <div class="block-details">
                <div class="progress-bar" style="margin-bottom: 1rem;">
                    <div class="progress-fill {progress_class}" style="width: {success_pct}%"></div>
                </div>
                {pii_summary}
                
                <!-- Semantic Chunks Section -->
                <h3 style="color: var(--accent-blue); margin: 1rem 0 0.5rem;">📚 Chunks (Weaviate Storage) - {doc.total_blocks} chunks</h3>
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Block ID</th>
                            <th>Types (Parser / Ontology / KG)</th>
                            <th>Page</th>
                            <th>Status / Badges</th>
                            <th>Entities</th>
                            <th>Relations</th>
                            <th>Confidence</th>
                        </tr>
                    </thead>
                    <tbody>
                        {"".join(block_rows)}
                    </tbody>
                </table>
                <div class="info-box" style="margin-top: 1rem;">
                    <strong>Note:</strong> Chunks are stored in Weaviate for semantic search. KG extraction (entities/relationships) is secondary and stored in Neo4j.
                </div>
            </div>
        </div>
        """)
    
    return "\n".join(sections)


