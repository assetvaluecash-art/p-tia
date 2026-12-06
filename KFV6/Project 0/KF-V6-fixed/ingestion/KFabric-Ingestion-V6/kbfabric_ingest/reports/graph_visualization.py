"""Graph visualization generator for Neo4j knowledge graphs."""

import html
from datetime import datetime
from pathlib import Path
from typing import Any

from kbfabric_ingest.ingest.config import get_app_config
from kbfabric_ingest.utils.logger import get_logger

logger = get_logger(__name__)


class GraphVisualizationGenerator:
    """Generator for interactive graph visualizations using pyvis."""

    def __init__(self):
        """Initialize graph visualization generator."""
        self.logger = get_logger(__name__)

    def generate(self, session: Any, domains: dict[str, int]) -> dict[str, str]:
        """
        Generate a single consolidated graph visualization for each domain.
        
        Args:
            session: Neo4j session object
            domains: Dictionary mapping domain names to node counts
            
        Returns:
            Dictionary mapping domain names to visualization file paths
        """
        try:
            from pyvis.network import Network
        except ImportError:
            self.logger.warning("pyvis not available, skipping graph visualization")
            return {}
        
        visualization_paths = {}
        
        # Create reports/kg_ingestion directory
        reports_dir = Path("reports/kg_ingestion")
        reports_dir.mkdir(parents=True, exist_ok=True)
        
        for domain in domains.keys():
            try:
                # Gather summary statistics first
                summary_stats = self._get_summary_stats(session, domain)
                key_issues = self._detect_key_issues(session, domain)
                
                # Query graph for top connected nodes (subgraph approach)
                top_nodes_result = session.run("""
                    MATCH (root:DomainRoot {domain: $domain})
                    MATCH (n)
                    WHERE n.domain = $domain OR (root)-[*1..3]-(n)
                    WITH n, size([(n)-[]-() | 1]) as degree
                    ORDER BY degree DESC
                    LIMIT 30
                    RETURN n, degree
                """, domain=domain)
                
                top_node_ids = []
                for record in top_nodes_result:
                    node = record["n"]
                    top_node_ids.append(node.element_id if hasattr(node, 'element_id') else node.id)
                
                if not top_node_ids:
                    self.logger.warning(f"No nodes found for domain {domain}")
                    visualization_paths[domain] = f"Error: No nodes found"
                    continue
                
                # Query paths for all levels (1-2 hops)
                result_all = session.run("""
                    MATCH (root:DomainRoot {domain: $domain})
                    MATCH path = (root)-[*1..2]-(n)
                    WHERE n.domain = $domain
                    RETURN path
                    LIMIT 100
                """, domain=domain)
                
                # Create single network object for visualization
                net = Network(height="600px", width="100%", directed=True, notebook=False)
                
                network_options = """
                {
                    "physics": {
                        "enabled": true,
                        "barnesHut": {
                            "gravitationalConstant": -2000,
                            "centralGravity": 0.1,
                            "springLength": 200,
                            "springConstant": 0.04
                        }
                    }
                }
                """
                net.set_options(network_options)
                
                # Add paths to network
                nodes_seen = set()
                edges_seen = set()
                path_count = 0
                
                for record in result_all:
                    path = record["path"]
                    if not path:
                        continue
                    path_count += 1
                    
                    # Add nodes
                    for node in path.nodes:
                        node_id = node.element_id if hasattr(node, 'element_id') else node.id
                        if node_id not in nodes_seen:
                            labels = list(node.labels)
                            kg_node_type = node.get("kg_node_type")
                            node_type = kg_node_type if kg_node_type else (labels[0] if labels else "Node")
                            node_name = node.get("name_display") or node.get("name") or node_type
                            title = f"{node_type}\\nName: {node_name}\\nID: {node_id}"
                            net.add_node(node_id, label=node_name[:20], title=title, color=self._get_node_color(node_type))
                            nodes_seen.add(node_id)
                    
                    # Add edges
                    for rel in path.relationships:
                        start_id = rel.start_node.element_id if hasattr(rel.start_node, 'element_id') else rel.start_node.id
                        end_id = rel.end_node.element_id if hasattr(rel.end_node, 'element_id') else rel.end_node.id
                        edge_key = (start_id, end_id, rel.type)
                        if edge_key not in edges_seen:
                            net.add_edge(start_id, end_id, label=rel.type[:20], title=rel.type)
                            edges_seen.add(edge_key)
                
                # Generate Cypher examples
                cypher_examples = self._generate_cypher_examples(session, domain)
                
                # Generate the network HTML
                net_html = net.generate_html()
                
                # Create comprehensive single report
                timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
                report_path = reports_dir / f"graph_{domain}_{timestamp}.html"
                
                # Build complete HTML with summary, visualization, and Cypher examples
                complete_html = self._build_complete_report(
                    domain=domain,
                    net_html=net_html,
                    summary_stats=summary_stats,
                    key_issues=key_issues,
                    cypher_examples=cypher_examples,
                    path_count=path_count,
                    node_count=len(nodes_seen),
                    edge_count=len(edges_seen)
                )
                
                with open(report_path, "w", encoding="utf-8") as f:
                    f.write(complete_html)
                
                visualization_paths[domain] = str(report_path)
                self.logger.info(f"Generated graph visualization for {domain}: {report_path}")
                
            except Exception as e:
                self.logger.warning(f"Failed to generate graph visualization for {domain}", error=str(e))
                visualization_paths[domain] = f"Error: {str(e)}"
        
        return visualization_paths

    def _get_summary_stats(self, session: Any, domain: str) -> dict[str, Any]:
        """Gather summary statistics for the domain graph."""
        stats = {}
        
        try:
            # Total nodes by type
            node_counts = session.run("""
                MATCH (n)
                WHERE n.domain = $domain
                RETURN labels(n)[0] as node_type, count(*) as count
                ORDER BY count DESC
            """, domain=domain)
            stats["node_types"] = {r["node_type"]: r["count"] for r in node_counts}
            stats["total_nodes"] = sum(stats["node_types"].values())
            
            # Node names per type (for SME search/validation)
            try:
                report_cfg = (get_app_config().get("ingestion", {}) or {}).get("reports", {}) or {}
                names_limit = int(report_cfg.get("node_names_per_type", 50))
            except Exception:
                names_limit = 50
            node_names_result = session.run("""
                MATCH (n)
                WHERE n.domain = $domain AND NOT n:DomainRoot AND NOT n:Block AND NOT n:Document
                WITH labels(n)[0] as node_type, collect(COALESCE(n.name_display, n.name, labels(n)[0])) as names
                RETURN node_type, names
                ORDER BY size(names) DESC
            """, domain=domain)
            node_type_names: dict[str, tuple[list[str], int]] = {}
            for r in node_names_result:
                names = [str(x) for x in (r["names"] or []) if x]
                total = len(names)
                sample = names[:names_limit]
                node_type_names[r["node_type"]] = (sample, total)
            stats["node_type_names"] = node_type_names
            
            # Total relationships by type
            rel_counts = session.run("""
                MATCH (a)-[r]->(b)
                WHERE a.domain = $domain OR b.domain = $domain
                RETURN type(r) as rel_type, count(*) as count
                ORDER BY count DESC
            """, domain=domain)
            stats["relationship_types"] = {r["rel_type"]: r["count"] for r in rel_counts}
            stats["total_relationships"] = sum(stats["relationship_types"].values())
            
            # Entity count (non-Block, non-Document nodes)
            entity_count = session.run("""
                MATCH (n)
                WHERE n.domain = $domain 
                  AND NOT 'Block' IN labels(n) 
                  AND NOT 'Document' IN labels(n)
                  AND NOT 'DomainRoot' IN labels(n)
                RETURN count(n) as count
            """, domain=domain)
            stats["entity_count"] = entity_count.single()["count"]
            
        except Exception as e:
            self.logger.warning(f"Failed to get summary stats for {domain}", error=str(e))
            stats = {"error": str(e)}
        
        return stats

    def _detect_key_issues(self, session: Any, domain: str) -> list[dict[str, str]]:
        """Detect potential issues in the graph structure."""
        issues = []
        
        try:
            # Disconnected nodes (nodes with no relationships)
            disconnected = session.run("""
                MATCH (n)
                WHERE n.domain = $domain 
                  AND NOT (n)-[]-()
                  AND NOT 'DomainRoot' IN labels(n)
                RETURN labels(n)[0] as node_type, count(*) as count
            """, domain=domain)
            for r in disconnected:
                if r["count"] > 0:
                    issues.append({
                        "type": "Disconnected Nodes",
                        "severity": "Warning",
                        "description": f"{r['count']} {r['node_type']} node(s) have no relationships"
                    })
            
            # Blocks without chunk_id (missing Weaviate link)
            missing_chunk = session.run("""
                MATCH (b:Block)
                WHERE b.domain = $domain AND (b.chunk_id IS NULL OR b.chunk_id = '')
                RETURN count(b) as count
            """, domain=domain)
            count = missing_chunk.single()["count"]
            if count > 0:
                issues.append({
                    "type": "Missing Weaviate Link",
                    "severity": "Info",
                    "description": f"{count} Block(s) missing chunk_id for Weaviate traceability"
                })
            
            # Entities without embeddings
            no_embedding = session.run("""
                MATCH (n)
                WHERE n.domain = $domain 
                  AND NOT 'Block' IN labels(n)
                  AND NOT 'Document' IN labels(n)
                  AND NOT 'DomainRoot' IN labels(n)
                  AND (n.embedding IS NULL OR size(n.embedding) = 0)
                RETURN count(n) as count
            """, domain=domain)
            count = no_embedding.single()["count"]
            if count > 0:
                issues.append({
                    "type": "Missing Embeddings",
                    "severity": "Info",
                    "description": f"{count} Entity node(s) without embeddings (affects semantic search)"
                })
                
        except Exception as e:
            self.logger.warning(f"Failed to detect issues for {domain}", error=str(e))
            issues.append({"type": "Error", "severity": "Error", "description": str(e)})
        
        if not issues:
            issues.append({
                "type": "No Issues",
                "severity": "Success",
                "description": "No structural issues detected in the graph"
            })
        
        return issues

    def _build_complete_report(
        self,
        domain: str,
        net_html: str,
        summary_stats: dict[str, Any],
        key_issues: list[dict[str, str]],
        cypher_examples: str,
        path_count: int,
        node_count: int,
        edge_count: int
    ) -> str:
        """Build the complete HTML report with all sections."""
        
        # Extract network div and script from pyvis HTML
        import re
        
        # Find the body content
        body_match = re.search(r'<body>(.*?)</body>', net_html, re.DOTALL)
        body_content = body_match.group(1) if body_match else ""
        
        # Build summary table HTML
        summary_html = self._build_summary_section(summary_stats, path_count, node_count, edge_count)
        
        # Build issues section HTML
        issues_html = self._build_issues_section(key_issues)
        
        domain_title = domain.replace('_', ' ').title()
        
        return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Knowledge Graph Report - {domain_title}</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/vis-network/9.1.2/dist/vis-network.min.js"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/vis-network/9.1.2/dist/dist/vis-network.min.css">
    <style>
        body {{ font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 20px; background-color: #f5f5f5; }}
        .container {{ max-width: 1600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }}
        h1 {{ color: #333; border-bottom: 3px solid #4CAF50; padding-bottom: 10px; margin-top: 0; }}
        h2 {{ color: #555; margin-top: 30px; border-bottom: 1px solid #ddd; padding-bottom: 8px; }}
        h3 {{ color: #666; margin-top: 20px; }}
        .summary-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin: 20px 0; }}
        .stat-card {{ background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%); padding: 15px; border-radius: 8px; border-left: 4px solid #4CAF50; }}
        .stat-label {{ font-size: 12px; color: #666; text-transform: uppercase; font-weight: 600; }}
        .stat-value {{ font-size: 24px; font-weight: bold; color: #333; margin-top: 5px; }}
        .issues-list {{ list-style: none; padding: 0; }}
        .issue-item {{ padding: 12px; margin: 8px 0; border-radius: 5px; display: flex; align-items: flex-start; gap: 10px; }}
        .issue-warning {{ background-color: #fff3cd; border-left: 4px solid #ffc107; }}
        .issue-info {{ background-color: #d1ecf1; border-left: 4px solid #17a2b8; }}
        .issue-success {{ background-color: #d4edda; border-left: 4px solid #28a745; }}
        .issue-error {{ background-color: #f8d7da; border-left: 4px solid #dc3545; }}
        .issue-type {{ font-weight: 600; min-width: 150px; }}
        .network-container {{ border: 1px solid #ddd; border-radius: 5px; margin: 20px 0; }}
        #mynetwork {{ width: 100%; height: 600px; }}
        table {{ width: 100%; border-collapse: collapse; margin: 15px 0; }}
        th, td {{ padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }}
        th {{ background-color: #4CAF50; color: white; }}
        tr:hover {{ background-color: #f5f5f5; }}
        pre {{ background-color: #f8f9fa; padding: 15px; border-radius: 5px; overflow-x: auto; border-left: 4px solid #4CAF50; }}
        .scrollable {{ max-height: 400px; overflow-y: auto; background-color: #f8f9fa; padding: 15px; border-radius: 5px; font-family: monospace; font-size: 12px; }}
        .collapsible {{ cursor: pointer; user-select: none; padding: 10px 12px; border-radius: 8px; background: #f8f9fa; border: 1px solid #ddd; font-weight: 600; color: #333; }}
        .collapsible:after {{ content: " ▼"; font-size: 0.8em; opacity: 0.7; }}
        .collapsible.collapsed:after {{ content: " ▶"; }}
        .section-collapsible .block-details {{ display: block; margin-top: 10px; }}
        .section-collapsible .collapsible.collapsed + .block-details {{ display: none; }}
        .node-names-cell {{ max-width: 400px; font-size: 0.9em; word-break: break-word; }}
    </style>
</head>
<body>
    <div class="container">
        <h1>Knowledge Graph Report - {domain_title}</h1>
        <p style="color: #666;">Generated: {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}</p>
        
        {summary_html}
        
        {issues_html}
        
        <h2>Graph Visualization</h2>
        <p style="color: #666;">Interactive visualization showing {path_count} paths, {node_count} nodes, {edge_count} edges. Drag to rearrange, scroll to zoom.</p>
        
        {body_content}
        
        <h2>Analysis and Queries</h2>
        {cypher_examples}
    </div>
    <script>
        document.querySelectorAll('.collapsible').forEach(el => {{
            el.addEventListener('click', function() {{
                this.classList.toggle('collapsed');
            }});
        }});
    </script>
</body>
</html>"""

    def _build_summary_section(self, stats: dict[str, Any], path_count: int, node_count: int, edge_count: int) -> str:
        """Build the summary statistics section."""
        if "error" in stats:
            return f'<div class="issue-item issue-error"><span class="issue-type">Error:</span> {stats["error"]}</div>'
        
        # Build node type breakdown with node names
        node_type_names = stats.get("node_type_names", {})
        node_types_html = ""
        for node_type, count in stats.get("node_types", {}).items():
            sample, total = node_type_names.get(node_type, ([], 0))
            names_str = ", ".join(html.escape(str(n)) for n in sample) if sample else ""
            if total > len(sample):
                names_str += f" … (+{total - len(sample)} more)"
            names_cell = f'<td class="node-names-cell" title="{total} total">{names_str}</td>' if names_str else "<td></td>"
            node_types_html += f"<tr><td>{node_type}</td><td>{count}</td>{names_cell}</tr>\n"
        
        # Build relationship type breakdown
        rel_types_html = ""
        for rel_type, count in list(stats.get("relationship_types", {}).items())[:10]:
            rel_types_html += f"<tr><td>{rel_type}</td><td>{count}</td></tr>\n"
        
        return f"""
        <h2>Summary</h2>
        <div class="summary-grid">
            <div class="stat-card">
                <div class="stat-label">Total Nodes</div>
                <div class="stat-value">{stats.get('total_nodes', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Relationships</div>
                <div class="stat-value">{stats.get('total_relationships', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Entity Nodes</div>
                <div class="stat-value">{stats.get('entity_count', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Visualized Paths</div>
                <div class="stat-value">{path_count}</div>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h3 class="collapsible">Node Types & Names (searchable)</h3>
            <div class="block-details">
                <p style="color:#666;">Use Ctrl+F to search for specific entities.</p>
                <table>
                    <tr><th>Type</th><th>Count</th><th>Node Names (sample)</th></tr>
                    {node_types_html}
                </table>
            </div>
        </div>
        <div class="section-collapsible">
            <h3 class="collapsible">Relationship Types (Top 10)</h3>
            <div class="block-details">
                <table>
                    <tr><th>Type</th><th>Count</th></tr>
                    {rel_types_html}
                </table>
            </div>
        </div>
        """

    def _build_issues_section(self, issues: list[dict[str, str]]) -> str:
        """Build the key issues section."""
        issues_html = ""
        for issue in issues:
            severity = issue.get("severity", "Info").lower()
            css_class = f"issue-{severity}"
            issues_html += f"""
            <li class="issue-item {css_class}">
                <span class="issue-type">{issue.get('type', 'Unknown')}:</span>
                <span>{issue.get('description', '')}</span>
            </li>
            """
        
        return f"""
        <h2>Key Issues</h2>
        <ul class="issues-list">
            {issues_html}
        </ul>
        """

    def _get_node_color(self, label: str) -> str:
        """Get color for node label."""
        color_map = {
            "DomainRoot": "#FF6B6B",
            "Block": "#4ECDC4",
            "Document": "#95E1D3",
            "Process": "#F38181",
            "Requirement": "#AA96DA",
            "TestCase": "#FCBAD3",
            "Defect": "#FFD93D",
            "Incident": "#FF6B9D",
            "Control": "#C44569",
            "Regulation": "#48DBFB",
            "UserStory": "#FDCB6E",
            "AcceptanceCriteria": "#A29BFE",
            "Rule": "#F8A5C2",
            "System": "#6BCB77",
            "DataEntity": "#FD79A8",
            "Actor": "#E17055",
            "ProcessDiagram": "#4D96FF",
            "ArchitectureDiagram": "#9B59B6",
        }
        return color_map.get(label, "#95A5A6")
    
    def _generate_cypher_examples(self, session: Any, domain: str) -> str:
        """Generate Cypher query examples and results for the domain."""
        examples_html = []
        
        # Example 1: Top connected nodes
        try:
            result = session.run("""
                MATCH (n)
                WHERE n.domain = $domain
                WITH n, size([(n)-[]-() | 1]) as degree
                ORDER BY degree DESC
                LIMIT 10
                RETURN labels(n) as labels, degree, n.kg_node_type as node_type, 
                       COALESCE(n.name_display, n.name, n.masked_text, 
                                CASE WHEN 'Document' IN labels(n) THEN n.source_file ELSE labels(n)[0] END) as name, 
                       COALESCE(n.source_file, 
                                CASE WHEN n.kg_node_type IS NOT NULL AND NOT 'Document' IN labels(n) AND NOT 'Block' IN labels(n) 
                                     THEN 'Extracted Entity' ELSE 'N/A' END) as source_file
            """, domain=domain)
            
            top_nodes = []
            for record in result:
                labels_list = record.get("labels", [])
                node_type = record.get("node_type")
                display_label = node_type if node_type else (labels_list[0] if labels_list else "Node")
                top_nodes.append({
                    "label": display_label,
                    "degree": record["degree"],
                    "name": (record.get("name") or record.get("entity") or "Unknown")[:50],
                    "source_file": record.get("source_file", "N/A")
                })
            
            if top_nodes:
                examples_html.append(f"""
        <h3>Top Connected Nodes</h3>
        <pre>MATCH (n) WHERE n.domain = '{domain}'
WITH n, size([(n)-[]-() | 1]) as degree
ORDER BY degree DESC LIMIT 10
RETURN n.name, labels(n), degree</pre>
        <table>
            <tr><th>Name</th><th>Type</th><th>Source</th><th>Connections</th></tr>
""")
                for node in top_nodes:
                    examples_html.append(f"            <tr><td>{node['name']}</td><td>{node['label']}</td><td>{node['source_file']}</td><td>{node['degree']}</td></tr>\n")
                examples_html.append("        </table>")
        except Exception as e:
            self.logger.warning(f"Failed to generate top nodes example: {e}")
        
        # Example 2: 2-Level paths listing (entity-to-entity only, no scaffolding)
        try:
            from kbfabric_ingest.reports.graph_path_renderer import SCAFFOLDING_RELATIONSHIPS, get_relationship_verb
            
            result_2level = session.run("""
                MATCH (a)-[r]->(b)
                WHERE (a.domain = $domain OR b.domain = $domain)
                  AND NOT 'Block' IN labels(a) AND NOT 'Block' IN labels(b)
                  AND NOT 'Document' IN labels(a) AND NOT 'Document' IN labels(b)
                  AND NOT 'DomainRoot' IN labels(a) AND NOT 'DomainRoot' IN labels(b)
                  AND (a.name IS NOT NULL OR a.name_display IS NOT NULL OR labels(a)[0] IS NOT NULL)
                  AND (b.name IS NOT NULL OR b.name_display IS NOT NULL OR labels(b)[0] IS NOT NULL)
                  AND NOT type(r) IN $scaffolding_rels
                RETURN 
                    COALESCE(a.name_display, a.name, labels(a)[0], 'Unnamed') as from_name,
                    COALESCE(a.kg_node_type, labels(a)[0]) as from_type,
                    type(r) as rel_type,
                    COALESCE(b.name_display, b.name, labels(b)[0], 'Unnamed') as to_name,
                    COALESCE(b.kg_node_type, labels(b)[0]) as to_type
                LIMIT 30
            """, domain=domain, scaffolding_rels=list(SCAFFOLDING_RELATIONSHIPS))
            
            paths_2level = []
            domain_display = domain.replace('_', ' ')
            for record in result_2level:
                from_name = (record.get("from_name") or record.get("from_entity") or record.get("name") or "Unnamed")[:50]
                to_name = (record.get("to_name") or record.get("to_entity") or record.get("name") or "Unnamed")[:50]
                from_type = record["from_type"] or "Entity"
                to_type = record["to_type"] or "Entity"
                rel_type = record["rel_type"]
                
                # Use sentence-like format with verbs
                verb = get_relationship_verb(rel_type)
                path_text = f'[{domain_display}] {from_type} "{from_name}" {verb} {to_type.lower()} "{to_name}".'
                paths_2level.append(path_text)
            
            if paths_2level:
                examples_html.append("""
        <h3>Entity Relationships (2-Level Paths)</h3>
        <p style="color: #666; font-size: 13px;">Format: [domain] EntityType "Name" verb EntityType "Name". (Scaffolding filtered out)</p>
        <div class="scrollable">
            <ol style="margin: 0; padding-left: 25px;">
""")
                for path in paths_2level:
                    examples_html.append(f"                <li>{path}</li>\n")
                examples_html.append("            </ol>\n        </div>")
            else:
                examples_html.append("""
        <h3>Entity Relationships (2-Level Paths)</h3>
        <p style="color: #999; font-size: 13px;">No entity-to-entity relationships found (only scaffolding paths exist).</p>
""")
        except Exception as e:
            self.logger.warning(f"Failed to generate 2-level path listing: {e}")
        
        # Example 3: 3-Level paths listing (entity-to-entity only, no scaffolding)
        try:
            result_3level = session.run("""
                MATCH (a)-[r1]->(b)-[r2]->(c)
                WHERE (a.domain = $domain OR b.domain = $domain OR c.domain = $domain)
                  AND NOT 'Block' IN labels(a) AND NOT 'Block' IN labels(b) AND NOT 'Block' IN labels(c)
                  AND NOT 'Document' IN labels(a) AND NOT 'Document' IN labels(b) AND NOT 'Document' IN labels(c)
                  AND NOT 'DomainRoot' IN labels(a) AND NOT 'DomainRoot' IN labels(b) AND NOT 'DomainRoot' IN labels(c)
                  AND (a.name IS NOT NULL OR a.name_display IS NOT NULL OR labels(a)[0] IS NOT NULL)
                  AND (b.name IS NOT NULL OR b.name_display IS NOT NULL OR labels(b)[0] IS NOT NULL)
                  AND (c.name IS NOT NULL OR c.name_display IS NOT NULL OR labels(c)[0] IS NOT NULL)
                  AND NOT type(r1) IN $scaffolding_rels
                  AND NOT type(r2) IN $scaffolding_rels
                RETURN 
                    COALESCE(a.name_display, a.name, labels(a)[0], 'Unnamed') as from_name,
                    COALESCE(a.kg_node_type, labels(a)[0]) as from_type,
                    type(r1) as rel_type_1,
                    COALESCE(b.name_display, b.name, labels(b)[0], 'Unnamed') as mid_name,
                    COALESCE(b.kg_node_type, labels(b)[0]) as mid_type,
                    type(r2) as rel_type_2,
                    COALESCE(c.name_display, c.name, labels(c)[0], 'Unnamed') as to_name,
                    COALESCE(c.kg_node_type, labels(c)[0]) as to_type
                LIMIT 30
            """, domain=domain, scaffolding_rels=list(SCAFFOLDING_RELATIONSHIPS))
            
            paths_3level = []
            for record in result_3level:
                from_name = (record.get("from_name") or record.get("from_entity") or record.get("name") or "Unnamed")[:40]
                mid_name = (record.get("mid_name") or record.get("mid_entity") or record.get("name") or "Unnamed")[:40]
                to_name = (record.get("to_name") or record.get("to_entity") or record.get("name") or "Unnamed")[:40]
                from_type = record["from_type"] or "Entity"
                mid_type = record["mid_type"] or "Entity"
                to_type = record["to_type"] or "Entity"
                
                # Use verbs for each relationship
                verb1 = get_relationship_verb(record["rel_type_1"])
                verb2 = get_relationship_verb(record["rel_type_2"])
                
                path_text = (f'[{domain_display}] {from_type} "{from_name}" {verb1} {mid_type.lower()} '
                           f'"{mid_name}", which {verb2} {to_type.lower()} "{to_name}".')
                paths_3level.append(path_text)
            
            if paths_3level:
                examples_html.append("""
        <h3>Entity Relationship Chains (3-Level Paths)</h3>
        <p style="color: #666; font-size: 13px;">Format: [domain] A verb B, which verb C. (Scaffolding filtered out)</p>
        <div class="scrollable">
            <ol style="margin: 0; padding-left: 25px;">
""")
                for path in paths_3level:
                    examples_html.append(f"                <li>{path}</li>\n")
                examples_html.append("            </ol>\n        </div>")
            else:
                examples_html.append("""
        <h3>Entity Relationship Chains (3-Level Paths)</h3>
        <p style="color: #999; font-size: 13px;">No 3-level entity chains found (only scaffolding paths exist).</p>
""")
        except Exception as e:
            self.logger.warning(f"Failed to generate 3-level path listing: {e}")
        
        # Cypher query reference
        examples_html.append(f"""
        <h3>Cypher Queries for Neo4j Browser</h3>
        <p style="color: #666; font-size: 13px;">Copy-paste ready queries for exploring this domain</p>
        <pre>-- All 2-Level Paths
MATCH (a)-[r]->(b)
WHERE a.domain = '{domain}' OR b.domain = '{domain}'
RETURN a.name, type(r), b.name
LIMIT 50</pre>
        <pre>-- All 3-Level Paths
MATCH (a)-[r1]->(b)-[r2]->(c)
WHERE a.domain = '{domain}'
RETURN a.name, type(r1), b.name, type(r2), c.name
LIMIT 50</pre>
        <pre>-- Entity Relationships Only (excludes Blocks/Documents)
MATCH (a)-[r]->(b)
WHERE a.domain = '{domain}'
  AND NOT 'Block' IN labels(a) AND NOT 'Block' IN labels(b)
  AND NOT 'Document' IN labels(a) AND NOT 'Document' IN labels(b)
RETURN a.name, labels(a), type(r), b.name, labels(b)
LIMIT 50</pre>
        """)
        
        return "\n".join(examples_html) if examples_html else "<p>No Cypher examples available for this domain.</p>"

