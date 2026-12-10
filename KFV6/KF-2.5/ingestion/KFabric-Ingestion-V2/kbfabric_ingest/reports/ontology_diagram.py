"""Ontology architecture diagram generator for KBFabricKB."""

from datetime import datetime
from pathlib import Path
from typing import Any

from kbfabric_ingest.ingest.config import get_ontology
from kbfabric_ingest.utils.logger import get_logger

logger = get_logger(__name__)


class OntologyDiagramGenerator:
    """Generator for interactive ontology architecture diagrams using pyvis."""

    def __init__(self):
        """Initialize ontology diagram generator."""
        self.logger = get_logger(__name__)
        self.ontology = get_ontology()

    def generate(self) -> str:
        """
        Generate ontology architecture diagram.
        
        Returns:
            Path to generated HTML visualization file
        """
        try:
            from pyvis.network import Network
        except ImportError:
            self.logger.warning("pyvis not available, skipping ontology diagram")
            return ""

        # Create reports/ontology directory
        reports_dir = Path("reports/ontology")
        reports_dir.mkdir(parents=True, exist_ok=True)

        # Create network
        net = Network(height="800px", width="100%", directed=True, bgcolor="#ffffff", font_color="black")
        net.set_options("""
        {
            "physics": {
                "enabled": true,
                "hierarchicalRepulsion": {
                    "centralGravity": 0.0,
                    "springLength": 200,
                    "springConstant": 0.01,
                    "nodeDistance": 150,
                    "damping": 0.09
                },
                "solver": "hierarchicalRepulsion"
            },
            "nodes": {
                "font": {
                    "size": 14,
                    "face": "Arial"
                },
                "borderWidth": 2
            },
            "edges": {
                "arrows": {
                    "to": {
                        "enabled": true,
                        "scaleFactor": 1.2
                    }
                },
                "font": {
                    "size": 12
                },
                "smooth": {
                    "type": "curvedCW",
                    "roundness": 0.2
                }
            }
        }
        """)

        # Get ontology statistics
        block_categories = self.ontology.get("block_categories", [])
        node_types = self.ontology.get("node_types", [])
        relationship_types = self.ontology.get("relationship_types", [])
        block_category_to_node = self.ontology.get("block_category_to_node", {})

        # Define nodes with their properties
        nodes_data = [
            {
                "id": "ontology",
                "label": "enterprise_banking_ontology.yaml",
                "title": self._get_ontology_tooltip(block_categories, node_types, relationship_types),
                "color": "#FFA500",  # Orange
                "shape": "box",
                "size": 40,
                "font": {"size": 16, "bold": True}
            },
            {
                "id": "config",
                "label": "config.py\nget_ontology()",
                "title": self._get_config_tooltip(),
                "color": "#4A90E2",  # Blue
                "shape": "box",
                "size": 30
            },
            {
                "id": "models",
                "label": "models.py\nBlockCategory enum",
                "title": self._get_models_tooltip(block_categories, block_category_to_node),
                "color": "#4A90E2",  # Blue
                "shape": "box",
                "size": 30
            },
            {
                "id": "ingestion_service",
                "label": "IngestionService\n(service.py)",
                "title": self._get_ingestion_service_tooltip(),
                "color": "#50C878",  # Green
                "shape": "box",
                "size": 35
            },
            {
                "id": "ie_client",
                "label": "IEClient\n(ie_client.py)",
                "title": self._get_ie_client_tooltip(block_categories, node_types, relationship_types),
                "color": "#50C878",  # Green
                "shape": "box",
                "size": 30
            },
            {
                "id": "kg_writer",
                "label": "KGWriter\n(kg_writer.py)",
                "title": self._get_kg_writer_tooltip(node_types, relationship_types),
                "color": "#9B59B6",  # Purple
                "shape": "box",
                "size": 30
            },
            {
                "id": "weaviate_writer",
                "label": "WeaviateWriter\n(weaviate_writer.py)",
                "title": self._get_weaviate_writer_tooltip(),
                "color": "#9B59B6",  # Purple
                "shape": "box",
                "size": 30
            }
        ]

        # Add nodes to network
        for node in nodes_data:
            net.add_node(
                node["id"],
                label=node["label"],
                title=node["title"],
                color=node["color"],
                shape=node["shape"],
                size=node["size"],
                font=node.get("font", {})
            )

        # Define edges (data flow)
        edges_data = [
            {
                "from": "ontology",
                "to": "config",
                "label": "loads",
                "title": "YAML file loaded via get_ontology()",
                "color": {"color": "#FFA500", "highlight": "#FF8C00"}
            },
            {
                "from": "config",
                "to": "models",
                "label": "provides",
                "title": "Ontology dict used to generate BlockCategory enum",
                "color": {"color": "#4A90E2", "highlight": "#357ABD"}
            },
            {
                "from": "ontology",
                "to": "ingestion_service",
                "label": "loads",
                "title": "IngestionService loads ontology at initialization",
                "color": {"color": "#FFA500", "highlight": "#FF8C00"}
            },
            {
                "from": "ingestion_service",
                "to": "ie_client",
                "label": "passes",
                "title": "Ontology passed to IEClient for categorization",
                "color": {"color": "#50C878", "highlight": "#3FAF6B"}
            },
            {
                "from": "ingestion_service",
                "to": "kg_writer",
                "label": "passes",
                "title": "Ontology passed to KGWriter for node/relationship validation",
                "color": {"color": "#50C878", "highlight": "#3FAF6B"}
            },
            {
                "from": "models",
                "to": "ie_client",
                "label": "uses",
                "title": "IEClient validates block_category against BlockCategory enum",
                "color": {"color": "#4A90E2", "highlight": "#357ABD"}
            },
            {
                "from": "ie_client",
                "to": "kg_writer",
                "label": "enriched blocks",
                "title": "EnrichedBlock with kg_node_type and relationships",
                "color": {"color": "#50C878", "highlight": "#3FAF6B"}
            },
            {
                "from": "ie_client",
                "to": "weaviate_writer",
                "label": "enriched blocks",
                "title": "EnrichedBlock with block_category for domain-specific classes",
                "color": {"color": "#50C878", "highlight": "#3FAF6B"}
            }
        ]

        # Add edges to network
        for edge in edges_data:
            net.add_edge(
                edge["from"],
                edge["to"],
                label=edge["label"],
                title=edge["title"],
                color=edge["color"]["color"],
                width=2
            )

        # Generate HTML
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        viz_path = reports_dir / f"ontology_architecture_{timestamp}.html"

        # Generate HTML content
        html_content = net.generate_html()

        # Add legend and ontology summary
        legend_html = self._generate_legend_and_summary(
            len(block_categories),
            len(node_types),
            len(relationship_types)
        )

        # Insert legend before closing body tag
        html_content = html_content.replace(
            "</body>",
            f"""
    <div style="margin: 20px; padding: 20px; background-color: #f9f9f9; border-radius: 8px; font-family: Arial, sans-serif;">
        {legend_html}
    </div>
</body>
"""
        )

        # Write HTML file
        with open(viz_path, "w", encoding="utf-8") as f:
            f.write(html_content)

        self.logger.info(f"Generated ontology architecture diagram: {viz_path}")
        return str(viz_path)

    def _get_ontology_tooltip(self, block_categories: list, node_types: list, relationship_types: list) -> str:
        """Generate tooltip for ontology node."""
        sample_categories = [cat["name"] for cat in block_categories[:5]]
        sample_nodes = node_types[:5]
        sample_rels = [rel["name"] for rel in relationship_types[:5]]
        
        return f"""<b>enterprise_banking_ontology.yaml</b><br/>
<b>Version:</b> {self.ontology.get('version', 'N/A')}<br/><br/>
<b>Block Categories:</b> {len(block_categories)}<br/>
Examples: {', '.join(sample_categories)}...<br/><br/>
<b>Node Types:</b> {len(node_types)}<br/>
Examples: {', '.join(sample_nodes)}...<br/><br/>
<b>Relationship Types:</b> {len(relationship_types)}<br/>
Examples: {', '.join(sample_rels)}...<br/><br/>
<b>block_category_to_node:</b> {len(self.ontology.get('block_category_to_node', {}))} mappings"""

    def _get_config_tooltip(self) -> str:
        """Generate tooltip for config.py."""
        return """<b>config.py</b><br/><br/>
<b>Function:</b> get_ontology()<br/><br/>
<b>Purpose:</b><br/>
• Loads enterprise_banking_ontology.yaml<br/>
• Returns ontology dictionary<br/>
• Provides ontology to all components<br/><br/>
<b>Key Method:</b><br/>
get_ontology() -> Dict[str, Any]"""

    def _get_models_tooltip(self, block_categories: list, block_category_to_node: dict) -> str:
        """Generate tooltip for models.py."""
        sample_mappings = list(block_category_to_node.items())[:3]
        mappings_str = ", ".join([f"{k}→{v}" for k, v in sample_mappings])
        
        return f"""<b>models.py</b><br/><br/>
<b>Classes:</b><br/>
• BlockCategory (Enum)<br/>
• CanonicalBlock<br/>
• EnrichedBlock<br/><br/>
<b>Functions:</b><br/>
• get_block_category_to_node_mapping()<br/>
• _validate_block_category_enum()<br/><br/>
<b>BlockCategory Enum:</b><br/>
{len(block_categories)} values from ontology<br/><br/>
<b>Sample Mappings:</b><br/>
{mappings_str}..."""

    def _get_ingestion_service_tooltip(self) -> str:
        """Generate tooltip for IngestionService."""
        return """<b>IngestionService</b><br/>
<b>File:</b> kbfabric/ingest/service.py<br/><br/>
<b>Initialization:</b><br/>
• Loads ontology via get_ontology()<br/>
• Creates IEClient (passes ontology)<br/>
• Creates KGWriter (passes ontology)<br/><br/>
<b>Key Method:</b><br/>
run_ingestion() - Orchestrates pipeline<br/><br/>
<b>Orchestrates:</b><br/>
1. DocumentParser<br/>
2. IEClient (with ontology)<br/>
3. WeaviateWriter<br/>
4. KGWriter (with ontology)<br/>
5. ReportGenerator"""

    def _get_ie_client_tooltip(self, block_categories: list, node_types: list, relationship_types: list) -> str:
        """Generate tooltip for IEClient."""
        return f"""<b>IEClient</b><br/>
<b>File:</b> kbfabric/ingest/ie_client.py<br/><br/>
<b>Uses Ontology For:</b><br/>
• Block categorization validation<br/>
• Entity extraction (node_types)<br/>
• Relationship extraction (relationship_types)<br/><br/>
<b>Key Methods:</b><br/>
• enrich_blocks()<br/>
• _batch_text_ie()<br/><br/>
<b>Validates Against:</b><br/>
• BlockCategory enum ({len(block_categories)} categories)<br/>
• Node types ({len(node_types)} types)<br/>
• Relationship types ({len(relationship_types)} types)<br/><br/>
<b>Output:</b><br/>
EnrichedBlock with:<br/>
• block_category (from ontology)<br/>
• kg_node_type (from ontology)<br/>
• candidate_entities<br/>
• candidate_relationships"""

    def _get_kg_writer_tooltip(self, node_types: list, relationship_types: list) -> str:
        """Generate tooltip for KGWriter."""
        return f"""<b>KGWriter</b><br/>
<b>File:</b> kbfabric/ingest/kg_writer.py<br/><br/>
<b>Uses Ontology For:</b><br/>
• Node type validation ({len(node_types)} types)<br/>
• Relationship type validation ({len(relationship_types)} types)<br/>
• Vector index creation<br/><br/>
<b>Key Methods:</b><br/>
• ensure_indexes()<br/>
• write_blocks()<br/><br/>
<b>Creates Neo4j:</b><br/>
• DomainRoot nodes<br/>
• Block nodes (with kg_node_type)<br/>
• Entity nodes (from ontology.node_types)<br/>
• Relationships (from ontology.relationship_types)<br/><br/>
<b>Vector Indexes:</b><br/>
Created for Block, Requirement, TestCase,<br/>
Defect, Incident, Control, Process"""

    def _get_weaviate_writer_tooltip(self) -> str:
        """Generate tooltip for WeaviateWriter."""
        return """<b>WeaviateWriter</b><br/>
<b>File:</b> kbfabric/ingest/weaviate_writer.py<br/><br/>
<b>Uses Ontology Indirectly:</b><br/>
• Domain-specific classes based on domain<br/>
• Block category influences storage<br/><br/>
<b>Key Methods:</b><br/>
• ensure_schema()<br/>
• write_blocks()<br/><br/>
<b>Domain Classes:</b><br/>
• KBChunk_WealthPortfolio<br/>
• KBChunk_TradeFinance<br/>
• KBChunk_ConsumerPayments<br/><br/>
<b>Stores:</b><br/>
• EnrichedBlock text<br/>
• Embedding vectors (768-dim)<br/>
• Block metadata<br/>
• Domain information"""

    def _generate_legend_and_summary(
        self,
        block_categories_count: int,
        node_types_count: int,
        relationship_types_count: int
    ) -> str:
        """Generate legend and ontology summary HTML."""
        return f"""
        <h2 style="color: #333; margin-top: 0;">Ontology Architecture Overview</h2>
        
        <div style="display: flex; gap: 30px; margin-top: 20px;">
            <div style="flex: 1;">
                <h3 style="color: #555; border-bottom: 2px solid #ddd; padding-bottom: 5px;">Component Types</h3>
                <div style="margin-top: 10px;">
                    <div style="display: flex; align-items: center; margin: 8px 0;">
                        <div style="width: 20px; height: 20px; background-color: #FFA500; border: 2px solid #333; margin-right: 10px;"></div>
                        <span><b>Ontology Source</b> - Central definition file</span>
                    </div>
                    <div style="display: flex; align-items: center; margin: 8px 0;">
                        <div style="width: 20px; height: 20px; background-color: #4A90E2; border: 2px solid #333; margin-right: 10px;"></div>
                        <span><b>Config/Models</b> - Configuration and data models</span>
                    </div>
                    <div style="display: flex; align-items: center; margin: 8px 0;">
                        <div style="width: 20px; height: 20px; background-color: #50C878; border: 2px solid #333; margin-right: 10px;"></div>
                        <span><b>Services</b> - Business logic and orchestration</span>
                    </div>
                    <div style="display: flex; align-items: center; margin: 8px 0;">
                        <div style="width: 20px; height: 20px; background-color: #9B59B6; border: 2px solid #333; margin-right: 10px;"></div>
                        <span><b>Writers</b> - Data persistence components</span>
                    </div>
                </div>
            </div>
            
            <div style="flex: 1;">
                <h3 style="color: #555; border-bottom: 2px solid #ddd; padding-bottom: 5px;">Ontology Statistics</h3>
                <div style="margin-top: 10px;">
                    <div style="margin: 8px 0;">
                        <b>Block Categories:</b> {block_categories_count}
                    </div>
                    <div style="margin: 8px 0;">
                        <b>Node Types:</b> {node_types_count}
                    </div>
                    <div style="margin: 8px 0;">
                        <b>Relationship Types:</b> {relationship_types_count}
                    </div>
                    <div style="margin: 8px 0;">
                        <b>Category-to-Node Mappings:</b> {len(self.ontology.get('block_category_to_node', {}))}
                    </div>
                </div>
            </div>
        </div>
        
        <div style="margin-top: 20px; padding: 15px; background-color: #e8f4f8; border-left: 4px solid #4A90E2; border-radius: 4px;">
            <h3 style="color: #555; margin-top: 0;">How It Works</h3>
            <ol style="margin: 10px 0; padding-left: 20px;">
                <li><b>enterprise_banking_ontology.yaml</b> defines the domain model (block categories, node types, relationships)</li>
                <li><b>config.py</b> loads the ontology and provides it to all components</li>
                <li><b>models.py</b> generates the BlockCategory enum from ontology and validates consistency</li>
                <li><b>IngestionService</b> orchestrates the pipeline and passes ontology to downstream components</li>
                <li><b>IEClient</b> uses ontology to categorize blocks and extract entities/relationships</li>
                <li><b>KGWriter</b> uses ontology to validate node types and create Neo4j graph structure</li>
                <li><b>WeaviateWriter</b> stores enriched blocks with domain-specific classes</li>
            </ol>
        </div>
        
        <div style="margin-top: 20px; padding: 15px; background-color: #fff3cd; border-left: 4px solid #FFA500; border-radius: 4px;">
            <h3 style="color: #555; margin-top: 0;">Key Features</h3>
            <ul style="margin: 10px 0; padding-left: 20px;">
                <li>Single source of truth: All domain knowledge comes from <code>enterprise_banking_ontology.yaml</code></li>
                <li>Type safety: BlockCategory enum ensures only valid categories are used</li>
                <li>Validation: Components validate against ontology at runtime</li>
                <li>Extensibility: Add new categories/types by updating the ontology file</li>
            </ul>
        </div>
        """


