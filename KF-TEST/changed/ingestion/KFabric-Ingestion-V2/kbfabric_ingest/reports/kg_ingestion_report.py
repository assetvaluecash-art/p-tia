"""Knowledge Graph ingestion report generator with interactive visualization."""

import html
import json
from datetime import datetime
from pathlib import Path
from typing import Any

from kbfabric_ingest._common.logger import get_logger
from kbfabric_ingest.ingest.config import get_app_config, get_ontology
from kbfabric_ingest.reports.theme import enterprise_report_css

logger = get_logger(__name__)


class KGIngestionReportGenerator:
    """Generator for interactive Knowledge Graph visualization reports using pyvis."""

    def __init__(self):
        """Initialize KG report generator."""
        self.logger = get_logger(__name__)

    def generate(self, neo4j_driver: Any, domain: str, stats: dict[str, Any], timestamp: str | None = None) -> str:
        """
        Generate a KG ingestion report with interactive graph visualization.
        
        Args:
            neo4j_driver: Neo4j driver instance
            domain: Domain name being ingested
            stats: Statistics dictionary with neo4j_nodes, neo4j_relationships
            
        Returns:
            Path to generated HTML report
        """
        html_content = self.generate_html_content(
            neo4j_driver=neo4j_driver,
            domain=domain,
            stats=stats,
            timestamp=timestamp,
        )
        reports_dir = Path("reports/kg_ingestion")
        reports_dir.mkdir(parents=True, exist_ok=True)
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        report_path = reports_dir / f"kg_report_{domain}_{timestamp}.html"
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(html_content)
        self.logger.info(f"Generated KG report: {report_path}")
        return str(report_path)

    def generate_html_content(self, neo4j_driver: Any, domain: str, stats: dict[str, Any], timestamp: str | None = None) -> str:
        """Generate KG report HTML without writing to disk."""
        try:
            from pyvis.network import Network
        except ImportError:
            self.logger.warning("pyvis not available, generating text-only report")
            return self._build_text_report_html(
                domain, stats, timestamp=timestamp, show_pyvis_install_hint=True
            )

        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        try:
            with neo4j_driver.session() as session:
                # Gather summary statistics
                summary_stats = self._get_summary_stats(session, domain)
                key_issues = self._detect_key_issues(session, domain)
                cypher_sections = self._run_cypher_sections(session, domain)
                focus_subgraphs = self._get_focus_subgraphs(session, domain, summary_stats)
                spine_hierarchy = self._get_spine_hierarchy_visual(session, domain)
                fact_check_rows = self._get_fact_check_sample(session, domain)

                # Query graph for visualization
                result = session.run("""
                    MATCH (n)
                    WHERE n.domain = $domain
                    WITH n, size([(n)-[]-() | 1]) as degree
                    ORDER BY degree DESC
                    LIMIT 50
                    MATCH (n)-[r]-(m)
                    WHERE m.domain = $domain
                    RETURN n, r, m
                    LIMIT 200
                """, domain=domain)

                # Create network visualization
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

                nodes_seen = set()
                edges_seen = set()

                for record in result:
                    n = record["n"]
                    m = record["m"]
                    r = record["r"]

                    # Add nodes
                    for node in [n, m]:
                        node_id = node.element_id if hasattr(node, 'element_id') else node.id
                        if node_id not in nodes_seen:
                            labels = list(node.labels)
                            kg_type = node.get("kg_node_type", labels[0] if labels else "Node")
                            name = node.get("name", node.get("masked_text", "")[:30])
                            title = f"{kg_type}\n{name}"
                            net.add_node(node_id, label=kg_type[:15], title=title,
                                       color=self._get_node_color(kg_type))
                            nodes_seen.add(node_id)

                    # Add edge
                    start_id = r.start_node.element_id if hasattr(r.start_node, 'element_id') else r.start_node.id
                    end_id = r.end_node.element_id if hasattr(r.end_node, 'element_id') else r.end_node.id
                    edge_key = (start_id, end_id, r.type)
                    if edge_key not in edges_seen:
                        net.add_edge(start_id, end_id,
                                   label=r.type[:15], title=r.type)
                        edges_seen.add(edge_key)

                # Generate pyvis HTML
                net_html = net.generate_html()

                # Extract body content
                import re
                body_match = re.search(r'<body>(.*?)</body>', net_html, re.DOTALL)
                body_content = body_match.group(1) if body_match else ""

                # Build complete report
                return self._build_complete_report(
                    domain=domain,
                    net_html=body_content,
                    summary_stats=summary_stats,
                    key_issues=key_issues,
                    node_count=len(nodes_seen),
                    edge_count=len(edges_seen),
                    stats=stats,
                    cypher_sections=cypher_sections,
                    focus_subgraphs=focus_subgraphs,
                    fact_check_rows=fact_check_rows,
                    spine_hierarchy=spine_hierarchy,
                )

        except Exception as e:
            self.logger.exception(f"Failed to generate KG report: {e}")
            msg = str(e).strip() or e.__class__.__name__
            if len(msg) > 800:
                msg = msg[:800] + "…"
            return self._build_text_report_html(
                domain, stats, timestamp=timestamp, fallback_reason=msg
            )

    def _get_summary_stats(self, session: Any, domain: str) -> dict[str, Any]:
        """Gather summary statistics for the domain graph."""
        stats = {}
        
        try:
            # Node counts by type
            node_counts = session.run("""
                MATCH (n)
                WHERE n.domain = $domain
                WITH COALESCE(n.kg_node_type, labels(n)[0]) as node_type
                RETURN node_type, count(*) as count
                ORDER BY count DESC
            """, domain=domain)
            stats["node_types"] = {r["node_type"]: r["count"] for r in node_counts}
            stats["total_nodes"] = sum(stats["node_types"].values())
            
            # Node names per type (for SME search/validation in report)
            try:
                report_cfg = (get_app_config().get("ingestion", {}) or {}).get("reports", {}) or {}
                names_limit = int(report_cfg.get("node_names_per_type", 50))
            except Exception:
                names_limit = 50
            node_names_result = session.run("""
                MATCH (n)
                WHERE n.domain = $domain AND NOT n:DomainRoot
                WITH coalesce(n.kg_node_type, labels(n)[0]) as node_type,
                     collect(COALESCE(n.name_display, n.name, labels(n)[0])) as names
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
            
            # Relationship counts by type
            rel_counts = session.run("""
                MATCH (a)-[r]->(b)
                WHERE a.domain = $domain OR b.domain = $domain
                RETURN type(r) as rel_type, count(*) as count
                ORDER BY count DESC
            """, domain=domain)
            stats["relationship_types"] = {r["rel_type"]: r["count"] for r in rel_counts}
            stats["total_relationships"] = sum(stats["relationship_types"].values())
            
            # NEW: Semantic relationships (excluding scaffolding)
            semantic_rels = session.run("""
                MATCH ()-[r]->()
                WHERE r.domain = $domain
                  AND NOT type(r) IN ['NODE_IN_DOMAIN', 'BLOCK_BELONGS_TO_DOCUMENT', 'DOCUMENT_IN_DOMAIN', 'BLOCK_MENTIONS_ENTITY']
                RETURN type(r) as rel_type, count(*) as count
                ORDER BY count DESC
            """, domain=domain)
            stats["semantic_relationships"] = {r["rel_type"]: r["count"] for r in semantic_rels}
            stats["total_semantic_relationships"] = sum(stats["semantic_relationships"].values())

            # Key facts: counts for all ontology-defined node types (excluding pre-seeded spine)
            ontology = get_ontology()
            key_types = [
                nt["name"]
                for nt in ontology.get("node_types", [])
                if isinstance(nt, dict)
                and nt.get("name")
                and nt.get("layer") != "domain_structure"
            ]
            key_counts = session.run("""
                MATCH (n)
                WHERE n.domain = $domain
                  AND (coalesce(n.kg_node_type, labels(n)[0]) IN $types OR any(t IN $types WHERE t IN labels(n)))
                RETURN coalesce(n.kg_node_type, labels(n)[0]) as node_type, count(*) as count
            """, domain=domain, types=key_types)
            stats["key_facts"] = {t: 0 for t in key_types}
            for r in key_counts:
                if r["node_type"] in stats["key_facts"]:
                    stats["key_facts"][r["node_type"]] = r["count"]

            # Spine coverage: which Functions/SubFunctions have content linked via PART_OF
            spine_coverage_rows = session.run("""
                MATCH (fn)-[:PART_OF]->(parent)
                WHERE fn.kg_node_type IN ['Function', 'SubFunction']
                OPTIONAL MATCH (content)-[:PART_OF]->(fn)
                WHERE content.kg_node_type IS NOT NULL
                  AND NOT content.kg_node_type IN ['Function', 'SubFunction', 'ProductLine', 'DomainRoot']
                WITH fn, parent,
                     count(DISTINCT content) AS content_count,
                     collect(DISTINCT content.kg_node_type) AS content_types
                RETURN fn.name AS name, fn.kg_node_type AS spine_type,
                       parent.name AS parent_name, parent.kg_node_type AS parent_type,
                       content_count, content_types
                ORDER BY fn.kg_node_type, parent.name, fn.name
            """)
            stats["spine_coverage"] = []
            for r in spine_coverage_rows:
                stats["spine_coverage"].append({
                    "name": r["name"], "spine_type": r["spine_type"],
                    "parent_name": r["parent_name"], "parent_type": r["parent_type"],
                    "content_count": r["content_count"],
                    "content_types": r["content_types"] or [],
                })

            # Top 10 Hubs by PageRank (with quantified neighbour breakdown)
            pagerank_hubs = session.run("""
                MATCH (n) WHERE n.domain = $domain AND n.pagerank IS NOT NULL
                  AND NOT n:Block AND NOT n:Document
                RETURN elementId(n) as node_id,
                       COALESCE(n.name_display, n.name, labels(n)[0]) as name,
                       coalesce(n.kg_node_type, labels(n)[0]) as type,
                       n.pagerank as pagerank,
                       n.degree   as degree
                ORDER BY n.pagerank DESC LIMIT 10
            """, domain=domain)
            stats["pagerank_hubs"] = []
            for r in pagerank_hubs:
                why = self._build_why_detail(session, r["node_id"], domain)
                stats["pagerank_hubs"].append({
                    "node_id": r["node_id"], "name": r["name"], "type": r["type"],
                    "pagerank": round(r["pagerank"], 6),
                    "degree": int(r["degree"]) if r["degree"] is not None else 0,
                    "why": why,
                })

            # Top 10 Hubs by Degree (with quantified neighbour breakdown)
            degree_hubs = session.run("""
                MATCH (n) WHERE n.domain = $domain AND n.degree IS NOT NULL
                  AND NOT n:Block AND NOT n:Document
                RETURN elementId(n) as node_id,
                       COALESCE(n.name_display, n.name, labels(n)[0]) as name,
                       coalesce(n.kg_node_type, labels(n)[0]) as type,
                       n.degree   as degree,
                       n.pagerank as pagerank
                ORDER BY n.degree DESC LIMIT 10
            """, domain=domain)
            stats["degree_hubs"] = []
            for r in degree_hubs:
                why = self._build_why_detail(session, r["node_id"], domain)
                stats["degree_hubs"].append({
                    "node_id": r["node_id"], "name": r["name"], "type": r["type"],
                    "degree": int(r["degree"]) if r["degree"] is not None else 0,
                    "pagerank": round(r["pagerank"], 6) if r["pagerank"] is not None else None,
                    "why": why,
                })
            
            # NEW: Provenance coverage %
            provenance_result = session.run("""
                MATCH (n) WHERE n.domain = $domain AND NOT n:DomainRoot
                WITH count(n) as total,
                     sum(CASE WHEN n.source_blocks IS NOT NULL THEN 1 ELSE 0 END) as with_provenance
                RETURN total, with_provenance, 
                       CASE WHEN total > 0 THEN toFloat(with_provenance) / total * 100 ELSE 0 END as pct
            """, domain=domain)
            prov_record = provenance_result.single()
            if prov_record:
                stats["provenance_total"] = prov_record["total"]
                stats["provenance_with"] = prov_record["with_provenance"]
                stats["provenance_pct"] = round(prov_record["pct"], 1)
            
            # NEW: Embedding coverage %
            embedding_result = session.run("""
                MATCH (n) WHERE n.domain = $domain AND NOT n:DomainRoot
                WITH count(n) as total,
                     sum(CASE WHEN n.embedding IS NOT NULL AND size(n.embedding) > 0 THEN 1 ELSE 0 END) as with_embedding
                RETURN total, with_embedding,
                       CASE WHEN total > 0 THEN toFloat(with_embedding) / total * 100 ELSE 0 END as pct
            """, domain=domain)
            emb_record = embedding_result.single()
            if emb_record:
                stats["embedding_total"] = emb_record["total"]
                stats["embedding_with"] = emb_record["with_embedding"]
                stats["embedding_pct"] = round(emb_record["pct"], 1)

            # NEW: Per-file summary (nodes + relationships + top node types)
            file_nodes = session.run("""
                MATCH (n)
                WHERE n.domain = $domain AND NOT n:Block AND NOT n:Document AND NOT n:DomainRoot
                UNWIND coalesce(n.source_files, [n.source_file]) AS src
                WITH src, count(DISTINCT n) as node_count
                RETURN src as source_file, node_count
                ORDER BY node_count DESC
            """, domain=domain)
            file_rels = session.run("""
                MATCH ()-[r]->()
                WHERE r.domain = $domain
                RETURN r.source_file as source_file, count(*) as rel_count
                ORDER BY rel_count DESC
            """, domain=domain)
            file_types = session.run("""
                MATCH (n)
                WHERE n.domain = $domain AND NOT n:Block AND NOT n:Document AND NOT n:DomainRoot
                UNWIND coalesce(n.source_files, [n.source_file]) AS src
                WITH src, coalesce(n.kg_node_type, labels(n)[0]) as node_type, count(*) as count
                RETURN src as source_file, node_type, count
                ORDER BY count DESC
            """, domain=domain)
            file_stats: dict[str, dict[str, Any]] = {}
            for r in file_nodes:
                src = r["source_file"] or "Spine (pre-seeded)"
                file_stats.setdefault(src, {})["node_count"] = r["node_count"]
            for r in file_rels:
                src = r["source_file"] or "Spine (pre-seeded)"
                file_stats.setdefault(src, {})["rel_count"] = r["rel_count"]
            type_map: dict[str, list[tuple[str, int]]] = {}
            for r in file_types:
                src = r["source_file"] or "Spine (pre-seeded)"
                type_map.setdefault(src, []).append((r["node_type"], r["count"]))
            per_file = []
            for src, stats_row in file_stats.items():
                types = type_map.get(src, [])
                top_types = ", ".join([f"{t} ({c})" for t, c in types[:5]])
                per_file.append({
                    "source_file": src,
                    "node_count": stats_row.get("node_count", 0),
                    "rel_count": stats_row.get("rel_count", 0),
                    "top_node_types": top_types
                })
            stats["per_file_summary"] = per_file
            
        except Exception as e:
            self.logger.warning(f"Failed to get summary stats: {e}")
            stats = {"error": str(e)}
        
        return stats

    def _detect_key_issues(self, session: Any, domain: str) -> list[dict[str, str]]:
        """Detect potential issues in the graph structure."""
        issues = []
        
        try:
            # Disconnected nodes
            disconnected = session.run("""
                MATCH (n)
                WHERE n.domain = $domain
                  AND NOT n:Block AND NOT n:Document AND NOT n:DomainRoot
                  AND COUNT { (n)--() } = 0
                RETURN labels(n)[0] as node_type, count(*) as count
            """, domain=domain)
            for r in disconnected:
                if r["count"] > 0:
                    issues.append({
                        "type": "Disconnected Nodes",
                        "severity": "Warning",
                        "description": f"{r['count']} {r['node_type']} node(s) have no relationships"
                    })
        except Exception as e:
            issues.append({"type": "Error", "severity": "Error", "description": str(e)})
        
        if not issues:
            issues.append({
                "type": "No Issues",
                "severity": "Success",
                "description": "No structural issues detected"
            })
        
        return issues

    def _get_node_color(self, label: str) -> str:
        """Get color for node type."""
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
            "TechnicalSpec": "#74B9FF",
            "TechnicalOps": "#576574",
            "Rule": "#F8A5C2",
            "System": "#6BCB77",
            "DataEntity": "#FD79A8",
            "Actor": "#E17055",
            "Reference": "#DFE6E9",
        }
        return color_map.get(label, "#95A5A6")

    def _build_why_detail(self, session: Any, node_id: str, domain: str) -> str:
        """Build a quantified 'why' string for a hub node, e.g. '3 SubFunction via PART_OF, 2 Process via IMPACTS'."""
        scaffolding = ['BLOCK_MENTIONS_ENTITY', 'BLOCK_BELONGS_TO_DOCUMENT',
                        'NODE_IN_DOMAIN', 'DOCUMENT_IN_DOMAIN']
        try:
            result = session.run("""
                MATCH (n) WHERE elementId(n) = $nid
                OPTIONAL MATCH (n)-[r]->(out)
                  WHERE NOT type(r) IN $scaffolding
                WITH n, type(r) AS rt, labels(out)[0] AS lt, count(*) AS cnt
                WHERE rt IS NOT NULL
                RETURN 'out' AS dir, rt, lt, cnt
                ORDER BY cnt DESC
                UNION ALL
                MATCH (n) WHERE elementId(n) = $nid
                OPTIONAL MATCH (inc)-[ri]->(n)
                  WHERE NOT type(ri) IN $scaffolding
                WITH n, type(ri) AS rt, labels(inc)[0] AS lt, count(*) AS cnt
                WHERE rt IS NOT NULL
                RETURN 'in' AS dir, rt, lt, cnt
                ORDER BY cnt DESC
            """, nid=node_id, scaffolding=scaffolding)
            out_parts: list[str] = []
            in_parts: list[str] = []
            for rec in result:
                label = f"{rec['cnt']}x {rec['lt']}" if rec['cnt'] > 1 else rec['lt']
                entry = f"{label} via {rec['rt']}"
                if rec['dir'] == 'out':
                    out_parts.append(entry)
                else:
                    in_parts.append(entry)
            parts: list[str] = []
            if in_parts:
                parts.append("Receives: " + ", ".join(in_parts[:3]))
            if out_parts:
                parts.append("Connects to: " + ", ".join(out_parts[:3]))
            return "; ".join(parts) if parts else "leaf node"
        except Exception:
            return ""

    def _build_complete_report(
        self,
        domain: str,
        net_html: str,
        summary_stats: dict[str, Any],
        key_issues: list[dict[str, str]],
        node_count: int,
        edge_count: int,
        stats: dict[str, Any],
        cypher_sections: list[dict[str, Any]] | None = None,
        focus_subgraphs: list[dict[str, Any]] | None = None,
        fact_check_rows: list[dict[str, Any]] | None = None,
        spine_hierarchy: dict[str, Any] | None = None,
    ) -> str:
        """Build the complete HTML report."""
        domain_title = domain.replace('_', ' ').title()
        
        # Build node types table + mini chart (with node names for SME search)
        node_type_names = summary_stats.get("node_type_names", {})
        node_types_html = ""
        for node_type, count in summary_stats.get("node_types", {}).items():
            sample, total = node_type_names.get(node_type, ([], 0))
            names_str = ", ".join(html.escape(str(n)) for n in sample) if sample else ""
            if total > len(sample):
                names_str += f" … (+{total - len(sample)} more)"
            names_cell = f'<td class="node-names-cell" title="{total} total">{names_str}</td>' if names_str else "<td></td>"
            node_types_html += f"<tr><td>{node_type}</td><td>{count}</td>{names_cell}</tr>\n"
        node_types_bars = self._bar_chart_html("Node Label Distribution (Top 10)", list(summary_stats.get("node_types", {}).items())[:10])
        
        # Build relationship types table + mini chart
        rel_types_html = ""
        for rel_type, count in list(summary_stats.get("relationship_types", {}).items())[:10]:
            rel_types_html += f"<tr><td>{rel_type}</td><td>{count}</td></tr>\n"
        rel_types_bars = self._bar_chart_html("Relationship Type Distribution (Top 10)", list(summary_stats.get("relationship_types", {}).items())[:10])
        
        # Build semantic relationship types table + mini chart
        semantic_rels_html = ""
        for rel_type, count in list(summary_stats.get("semantic_relationships", {}).items())[:10]:
            semantic_rels_html += f"<tr><td>{rel_type}</td><td>{count}</td></tr>\n"
        semantic_rels_bars = self._bar_chart_html("Semantic Relationship Types (Top 10)", list(summary_stats.get("semantic_relationships", {}).items())[:10])
        
        # Build PageRank hubs table with Why column
        pagerank_hubs_html = ""
        for hub in summary_stats.get("pagerank_hubs", []):
            why_escaped = html.escape(hub.get("why", ""))
            deg_str = str(hub.get("degree", "")) if hub.get("degree") else ""
            hub_name = hub.get("name") or hub.get("entity") or "Unknown"
            pagerank_hubs_html += (
                f"<tr><td>{html.escape(str(hub_name))}</td>"
                f"<td>{html.escape(str(hub.get('type') or ''))}</td>"
                f"<td><b>{hub['pagerank']}</b></td>"
                f"<td>{deg_str}</td>"
                f"<td style='font-size:0.85em;color:#555;'>{why_escaped}</td></tr>\n"
            )
        
        # Build Degree hubs table with Why column
        degree_hubs_html = ""
        for hub in summary_stats.get("degree_hubs", []):
            why_escaped = html.escape(hub.get("why", ""))
            pr_str = f"{hub['pagerank']:.6f}" if hub.get("pagerank") is not None else ""
            hub_name = hub.get("name") or hub.get("entity") or "Unknown"
            degree_hubs_html += (
                f"<tr><td>{html.escape(str(hub_name))}</td>"
                f"<td>{html.escape(str(hub.get('type') or ''))}</td>"
                f"<td><b>{hub['degree']}</b></td>"
                f"<td>{pr_str}</td>"
                f"<td style='font-size:0.85em;color:#555;'>{why_escaped}</td></tr>\n"
            )

        # Build spine coverage table
        spine_coverage_data = summary_stats.get("spine_coverage", [])
        spine_populated = sum(1 for r in spine_coverage_data if r["content_count"] > 0)
        spine_empty = sum(1 for r in spine_coverage_data if r["content_count"] == 0)
        spine_coverage_html = ""
        for r in spine_coverage_data:
            bg = "#e8f5e9" if r["content_count"] > 0 else "#fff3e0"
            status = "POPULATED" if r["content_count"] > 0 else "EMPTY"
            status_color = "green" if status == "POPULATED" else "#e65100"
            ct = r.get("content_types") or []
            types_str = ", ".join(html.escape(str(x)) for x in ct[:5]) if ct else "-"
            stype = html.escape(str(r.get("spine_type") or ""))
            sname = html.escape(str(r.get("name") or ""))
            pn = r.get("parent_name")
            pt = r.get("parent_type")
            parent_cell = html.escape(str(pn or ""))
            if pt is not None and str(pt).strip():
                parent_cell += f" ({html.escape(str(pt))})"
            elif not (pn and str(pn).strip()):
                parent_cell = "—"
            spine_coverage_html += (
                f"<tr style='background:{bg}'>"
                f"<td>{stype}</td>"
                f"<td><b>{sname}</b></td>"
                f"<td>{parent_cell}</td>"
                f"<td style='text-align:center'><b>{r['content_count']}</b></td>"
                f"<td>{types_str}</td>"
                f"<td><span style='color:{status_color};font-weight:bold'>{status}</span></td></tr>\n"
            )

        # Build key facts table
        key_facts_html = ""
        for node_type, count in summary_stats.get("key_facts", {}).items():
            key_facts_html += f"<tr><td>{node_type}</td><td>{count}</td></tr>\n"

        # Build per-file summary table
        per_file_html = ""
        per_file_rows = summary_stats.get("per_file_summary", []) or []
        for row in per_file_rows:
            per_file_html += (
                f"<tr><td>{row.get('source_file')}</td>"
                f"<td>{row.get('node_count', 0)}</td>"
                f"<td>{row.get('rel_count', 0)}</td>"
                f"<td>{row.get('top_node_types', '')}</td></tr>\n"
            )
        
        # Build issues HTML
        issues_html = ""
        for issue in key_issues:
            severity = issue.get("severity", "Info").lower()
            issues_html += f"""
            <li class="issue-item issue-{severity}">
                <span class="issue-type">{issue.get('type', 'Unknown')}:</span>
                <span>{issue.get('description', '')}</span>
            </li>
            """
        
        # Build Cypher section HTML
        cypher_html = ""
        if cypher_sections:
            items = []
            for sec in cypher_sections:
                title = sec.get("title", "Query")
                cypher = sec.get("cypher", "")
                rows = sec.get("rows", []) or []
                columns = sec.get("columns", []) or []
                note = sec.get("note", "")

                # Render table
                header = "".join([f"<th>{c}</th>" for c in columns]) if columns else ""
                body_rows = []
                name_cols = {"entity", "name", "from_entity", "to_entity", "from_name", "to_name", "requirement", "process", "test_asset", "covered_process"}
                for r in rows:
                    if isinstance(r, dict) and columns:
                        cells = []
                        for c in columns:
                            val = r.get(c, "")
                            if c in name_cols and (val is None or val == ""):
                                val = r.get("entity") or r.get("name") or "Unknown"
                            cells.append(f"<td>{html.escape(str(val) if val is not None else '')}</td>")
                        body_rows.append("<tr>" + "".join(cells) + "</tr>")
                    else:
                        body_rows.append(f'<tr><td colspan="{max(1,len(columns))}">{r}</td></tr>')

                table_html = ""
                if columns:
                    # Extract nested f-string to avoid backslash in f-string expression
                    no_rows_html = f'<tr><td colspan="{len(columns)}">No rows</td></tr>'
                    table_html = f"""
                    <table>
                        <tr>{header}</tr>
                        {''.join(body_rows) if body_rows else no_rows_html}
                    </table>
                    """
                else:
                    table_html = "<div style=\"color:#666;\">No structured rows</div>"

                note_html = f"<div style=\"color:#666; margin-top:8px;\"><i>{note}</i></div>" if note else ""

                items.append(f"""
                <details style="margin: 12px 0; background: #fafafa; padding: 10px 12px; border-radius: 6px; border: 1px solid #e5e7eb;">
                    <summary style="cursor:pointer; font-weight: 600;">{title}</summary>
                    <pre style="background:#0b1020; color:#e6e6ff; padding:10px; border-radius:6px; overflow:auto; margin-top:10px;">{cypher}</pre>
                    {table_html}
                    {note_html}
                </details>
                """)

            cypher_html = f"""
            <h2>Cypher Queries (Post-Ingestion Diagnostics)</h2>
            <p style="color:#666;">
                Below are standard SME/tester queries executed against Neo4j <b>after ingestion</b>, with the exact Cypher and returned results.
            </p>
            {''.join(items)}
            """

        # Focused subgraphs (mini visuals)
        mini_graphs_html = ""
        if focus_subgraphs:
            blocks = []
            for i, sg in enumerate(focus_subgraphs):
                div_id = f"mini_graph_{i}"
                nodes_json = json.dumps(sg.get("nodes", []), ensure_ascii=False)
                edges_json = json.dumps(sg.get("edges", []), ensure_ascii=False)
                title = sg.get("title", f"Neighborhood {i+1}")
                note = sg.get("note", "")
                blocks.append(f"""
                <div class="section">
                  <h3>{title}</h3>
                  <p>{note}</p>
                  <div id="{div_id}" class="mini-network"></div>
                  <script>
                    (function() {{
                      var nodes = new vis.DataSet({nodes_json});
                      var edges = new vis.DataSet({edges_json});
                      var container = document.getElementById('{div_id}');
                      if (!container) return;
                      var data = {{ nodes: nodes, edges: edges }};
                      var options = {{
                        physics: {{ enabled: true, barnesHut: {{ gravitationalConstant: -1200, springLength: 140 }} }},
                        interaction: {{ hover: true }},
                        edges: {{ arrows: {{ to: false }}, color: {{ color: '#9CA3AF' }}, font: {{ size: 10 }} }},
                        nodes: {{ shape: 'dot', font: {{ size: 11 }} }}
                      }};
                      new vis.Network(container, data, options);
                    }})();
                  </script>
                </div>
                """)
            mini_graphs_html = f"""
            <h2>Mini Visuals (Targeted)</h2>
            <div class="info-box">
              These small, focused neighborhood graphs help SMEs/testers spot hubs and verify that key entities connect meaningfully.\n
              They are intentionally limited in size for readability.\n
            </div>
            {''.join(blocks)}
            """

        spine_hierarchy_html = ""
        if spine_hierarchy and spine_hierarchy.get("nodes"):
            sh_nodes = json.dumps(spine_hierarchy["nodes"], ensure_ascii=False)
            sh_edges = json.dumps(spine_hierarchy.get("edges", []), ensure_ascii=False)
            sh_cypher = html.escape(spine_hierarchy.get("cypher_snippet", ""))
            sh_note = spine_hierarchy.get("note", "")
            spine_hierarchy_html = f"""
        <div class="section">
          <h3>Spine hierarchy + sample content (PART_OF only)</h3>
          <p>{html.escape(sh_note)}</p>
          <div id="mini_graph_spine_hierarchy" class="mini-network"></div>
          <p style="color:#666;font-size:0.9em;margin-top:8px;">Copy into Neo4j Browser (set <code>:param domain</code> or replace the domain literal).</p>
          <pre style="background:#0b1020; color:#e6e6ff; padding:12px; border-radius:8px; overflow:auto; white-space:pre-wrap; user-select:all;">{sh_cypher}</pre>
          <script>
            (function() {{
              var nodes = new vis.DataSet({sh_nodes});
              var edges = new vis.DataSet({sh_edges});
              var container = document.getElementById('mini_graph_spine_hierarchy');
              if (!container) return;
              var data = {{ nodes: nodes, edges: edges }};
              var options = {{
                physics: {{ enabled: true, barnesHut: {{ gravitationalConstant: -1800, springLength: 160 }} }},
                interaction: {{ hover: true, tooltipDelay: 120 }},
                edges: {{ arrows: {{ to: true }}, color: {{ color: '#6B7280' }}, font: {{ size: 9 }} }},
                nodes: {{ shape: 'dot', font: {{ size: 11 }} }}
              }};
              new vis.Network(container, data, options);
            }})();
          </script>
        </div>
        """

        return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>KG Ingestion Report - {domain_title}</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/vis-network/9.1.2/dist/vis-network.min.js"></script>
    <style>
        {enterprise_report_css()}
        .mini-network {{ width: 100%; height: 320px; border: 1px solid var(--border); border-radius: 10px; background: var(--soft); }}
        .issues-list {{ list-style: none; padding: 0; }}
        .issue-item {{ padding: 10px 12px; margin: 8px 0; border-radius: 8px; border: 1px solid var(--border); background: var(--soft); }}
        .issue-type {{ font-weight: 700; color: var(--navy); margin-right: 8px; }}
        .collapsible {{ cursor: pointer; user-select: none; padding: 10px 12px; border-radius: 8px; background: var(--soft); border: 1px solid var(--border); font-weight: 600; color: var(--navy); }}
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
        <p>Generated: {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}</p>
        
        <h2>Summary</h2>
        <div class="stats">
            <div class="stat-card">
                <div class="stat-label">Nodes Written (this run)</div>
                <div class="stat-value">{stats.get('neo4j_nodes', 0)}</div>
                <div class="stat-note">Extracted entities only</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Nodes in Store</div>
                <div class="stat-value">{summary_stats.get('total_nodes', 0)}</div>
                <div class="stat-note">Includes pre-seeded spine</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Relationships</div>
                <div class="stat-value">{stats.get('neo4j_relationships', summary_stats.get('total_relationships', 0))}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Visualized Nodes</div>
                <div class="stat-value">{node_count}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Visualized Relationships</div>
                <div class="stat-value">{edge_count}</div>
                <div class="stat-note">Edges = Relationships (graph terminology)</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Semantic Relationships</div>
                <div class="stat-value">{summary_stats.get('total_semantic_relationships', 0)}</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Provenance Coverage</div>
                <div class="stat-value">{summary_stats.get('provenance_pct', 0)}%</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Embedding Coverage</div>
                <div class="stat-value">{summary_stats.get('embedding_pct', 0)}%</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Relationship Rate (edges per node, %)</div>
                <div class="stat-value">{(summary_stats.get('total_relationships', 0) / summary_stats.get('total_nodes', 1) * 100) if summary_stats.get('total_nodes', 0) > 0 else 0:.1f}%</div>
            </div>
        </div>
        <p class="glossary-note"><strong>Note:</strong> Edges = Relationships. Relationship rate = (relationships / nodes) × 100.</p>

        <div class="section-collapsible">
            <h2 class="collapsible">Spine Coverage (Function & SubFunction)</h2>
            <div class="block-details">
                <p style="color:#666;margin-bottom:12px;">
                    Shows which spine nodes (Functions, SubFunctions) have content entities linked via PART_OF.
                    <b>Populated</b> = has content anchored under it. <b>Empty</b> = pre-seeded but no content linked yet.
                    <br><b>Summary:</b> {spine_populated} populated, {spine_empty} empty out of {len(spine_coverage_data)} spine nodes.
                </p>
                <table>
                    <tr><th>Spine Type</th><th>Name</th><th>Parent</th><th>Content Nodes</th><th>Content Types</th><th>Status</th></tr>
                    {spine_coverage_html}
                </table>
            </div>
        </div>

        <div class="section-collapsible">
            <h2 class="collapsible">Key Facts (Ontology Entity Counts)</h2>
            <div class="block-details">
                <table>
                    <tr><th>Node Type</th><th>Count</th></tr>
                    {key_facts_html}
                </table>
            </div>
        </div>

        <div class="section-collapsible">
            <h2 class="collapsible">Per-File Summary</h2>
            <div class="block-details">
                <table>
                    <tr><th>Source File</th><th>Nodes</th><th>Relationships</th><th>Top Node Types</th></tr>
                    {per_file_html if per_file_html else '<tr><td colspan="4">No rows</td></tr>'}
                </table>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h2 class="collapsible">Node Types & Names (searchable)</h2>
            <div class="block-details">
                <p style="color:#666;">Node names shown for SME validation. Use Ctrl+F to search for specific entities.</p>
                {node_types_bars}
                <table>
                    <tr><th>Type</th><th>Count</th><th>Node Names (sample)</th></tr>
                    {node_types_html}
                </table>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h2 class="collapsible">All Relationship Types (Top 10)</h2>
            <div class="block-details">
                {rel_types_bars}
                <table>
                    <tr><th>Type</th><th>Count</th></tr>
                    {rel_types_html}
                </table>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h2 class="collapsible">Semantic Relationships (Entity-to-Entity)</h2>
            <div class="block-details">
                <p>Excludes scaffolding relationships (NODE_IN_DOMAIN, BLOCK_BELONGS_TO_DOCUMENT, etc.)</p>
                {semantic_rels_bars}
                <table>
                    <tr><th>Relationship Type</th><th>Count</th></tr>
                    {semantic_rels_html}
                </table>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h2 class="collapsible">Graph Importance Hubs</h2>
            <div class="block-details">
                <p style="color:#666;margin-bottom:12px;">
                    <b>PageRank</b> measures <i>recursive importance</i> — a node ranks high when nodes that are themselves
                    well-connected (i.e., hubs with many inbound links) link to it, creating a cascade of influence.
                    <b>Degree</b> simply counts direct connections regardless of neighbour importance.
                    When these two diverge, it reveals structural insight
                    (e.g., a ProductLine may have fewer edges but higher PageRank because many Functions and SubFunctions funnel through it).
                    Values sum to 1.0; average&nbsp;=&nbsp;1/N. A score &gt;3× average signals a meaningful hub.
                </p>
                <h3>Top 10 by PageRank</h3>
                <table>
                    <tr><th>Entity</th><th>Type</th><th>PageRank</th><th>Degree</th><th>Why it ranks high</th></tr>
                    {pagerank_hubs_html}
                </table>
                <h3 style="margin-top:24px;">Top 10 by Degree</h3>
                <table>
                    <tr><th>Entity</th><th>Type</th><th>Degree</th><th>PageRank</th><th>Why it ranks high</th></tr>
                    {degree_hubs_html}
                </table>
                <div class="info-box" style="margin-top:18px; background:rgba(11,31,59,0.04); border-left:4px solid #0B1F3B;">
                    <h4>How the Retriever Uses These Metrics</h4>
                    <p>When an agent sends a query with <code>topk_paths=10</code>, the hybrid retriever:</p>
                    <ol style="margin:8px 0 0 18px;">
                        <li><b>Semantic search</b> (Weaviate) returns candidate chunks ranked by embedding similarity.</li>
                        <li><b>Graph expansion</b> (Neo4j) walks relationships from entities mentioned in those chunks.</li>
                        <li><b>Path ranking</b> multiplies each path's relevance score by the <b>PageRank</b> of the nodes it traverses — paths through high-PageRank hubs surface first.</li>
                        <li><b>Degree</b> is used as a tie-breaker and to flag bridge nodes (high degree + low PageRank = connector; high PageRank + low degree = authority).</li>
                    </ol>
                    <p style="margin-top:8px;">Result: agents automatically see the most structurally important knowledge paths without needing domain expertise.</p>
                </div>
            </div>
        </div>
        
        <div class="section-collapsible">
            <h2 class="collapsible">Graph Quality</h2>
            <div class="block-details">
                <ul class="issues-list">
                    {issues_html}
                </ul>
            </div>
        </div>
        
        <h2>Graph Visualization</h2>
        <p>Interactive visualization - drag to rearrange, scroll to zoom.</p>
        
        {spine_hierarchy_html}

        {net_html}

        {mini_graphs_html}

        {cypher_html}

        {self._build_fact_check_section(fact_check_rows or [])}
        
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

    def _bar_chart_html(self, title: str, items: list[tuple[str, Any]], max_rows: int = 10) -> str:
        """Render a simple inline bar chart (no external JS) using the shared theme CSS."""
        if not items:
            return ""
        # Normalize counts and compute max
        rows = []
        normalized: list[tuple[str, float]] = []
        for k, v in items[:max_rows]:
            try:
                normalized.append((str(k), float(v)))
            except Exception:
                continue
        if not normalized:
            return ""
        max_val = max(v for _, v in normalized) or 1.0
        for k, v in normalized:
            pct = max(0.0, min(100.0, (v / max_val) * 100.0))
            rows.append(f"""
              <div class="bar-row">
                <div class="bar-label">{k}</div>
                <div class="bar-track"><div class="bar-fill" style="width:{pct:.1f}%"></div></div>
                <div class="bar-value">{int(v) if v.is_integer() else round(v, 3)}</div>
              </div>
            """)
        return f"""
          <div class="section">
            <h3>{title}</h3>
            {''.join(rows)}
          </div>
        """

    def _get_focus_subgraphs(self, session: Any, domain: str, summary_stats: dict[str, Any]) -> list[dict[str, Any]]:
        """
        Build a couple of small neighborhood subgraphs around top hubs (PageRank/Degree).
        These are meant to be readable mini-visuals, not a full ocean graph.
        """
        hubs: list[dict[str, Any]] = []
        hubs.extend((summary_stats.get("pagerank_hubs") or [])[:2])
        hubs.extend((summary_stats.get("degree_hubs") or [])[:2])

        subgraphs: list[dict[str, Any]] = []
        seen = set()
        for hub in hubs:
            node_id = hub.get("node_id")
            if not node_id or node_id in seen:
                continue
            seen.add(node_id)
            name = hub.get("name") or "Hub"
            hub_type = hub.get("type") or "Entity"

            # Neighborhood query (limit for readability)
            res = session.run(
                """
MATCH (n) WHERE elementId(n) = $node_id
MATCH (n)-[r]-(m)
WHERE m.domain = $domain
RETURN
  elementId(n) as n_id,
  coalesce(n.name_display, n.name, labels(n)[0]) as n_name,
  coalesce(n.kg_node_type, labels(n)[0], 'Node') as n_type,
  elementId(m) as m_id,
  coalesce(m.name_display, m.name, labels(m)[0]) as m_name,
  coalesce(m.kg_node_type, labels(m)[0], 'Node') as m_type,
  type(r) as rel_type
LIMIT 80
                """,
                node_id=node_id,
                domain=domain,
            )

            nodes: dict[str, dict[str, Any]] = {}
            edges: list[dict[str, Any]] = []
            for rec in res:
                nid = rec.get("n_id")
                mid = rec.get("m_id")
                if nid and nid not in nodes:
                    n_name_short = str(rec.get("n_name") or "Hub")[:28]
                    n_title_text = f"{rec.get('n_type')}: {rec.get('n_name')}"
                    nodes[nid] = {"id": nid, "label": n_name_short, "title": n_title_text, "color": "#0B1F3B", "font": {"color": "#0B1F3B", "size": 12}}
                if mid and mid not in nodes:
                    m_name_short = str(rec.get("m_name") or rec.get("m_type") or "Node")[:28]
                    m_title_text = f"{rec.get('m_type')}: {rec.get('m_name')}"
                    nodes[mid] = {"id": mid, "label": m_name_short, "title": m_title_text, "color": "#B0006D", "font": {"color": "#4A0038", "size": 11}}
                if nid and mid:
                    edges.append({"from": nid, "to": mid, "label": str(rec.get("rel_type") or "")[:18]})

            if len(nodes) >= 2 and edges:
                subgraphs.append({
                    "title": f"Neighborhood: {name} ({hub_type})",
                    "note": "Immediate neighbors (limited) to validate connectivity and provenance density.",
                    "nodes": list(nodes.values()),
                    "edges": edges,
                })

        return subgraphs

    def _spine_hierarchy_cypher_snippet(self, domain: str) -> str:
        """Copy-paste Cypher for Neo4j Browser: spine PART_OF tree + top content per anchor."""
        # Literal domain in comments for quick runs; queries use $domain for app parity.
        return (
            f"// --- Spine + content (PART_OF only; NODE_IN_DOMAIN omitted) ---\n"
            f"// Domain: {domain}\n"
            f":param domain => '{domain}';\n\n"
            f"// 1) Pre-seeded spine toward DomainRoot\n"
            f"MATCH (dom:DomainRoot {{domain: $domain}})\n"
            f"MATCH (child)-[r:PART_OF]->(parent)\n"
            f"WHERE child.domain = $domain AND parent.domain = $domain\n"
            f"  AND child.kg_node_type IN ['ProductLine', 'Function', 'SubFunction']\n"
            f"  AND (parent = dom OR parent.kg_node_type IN ['ProductLine', 'Function'])\n"
            f"RETURN child, r, parent;\n\n"
            f"// 2) Top 5 content nodes per spine anchor (by PageRank)\n"
            f"MATCH (c)-[:PART_OF]->(s)\n"
            f"WHERE c.domain = $domain AND s.domain = $domain\n"
            f"  AND s.kg_node_type IN ['SubFunction', 'Function', 'ProductLine']\n"
            f"  AND NOT c:DomainRoot AND NOT c:Block AND NOT c:Document\n"
            f"  AND NOT c:ProductLine AND NOT c:Function AND NOT c:SubFunction\n"
            f"WITH s, c, coalesce(c.pagerank, 0.0) AS pr\n"
            f"ORDER BY pr DESC\n"
            f"WITH s, collect(c)[0..4] AS topc\n"
            f"UNWIND topc AS c\n"
            f"MATCH (c)-[r2:PART_OF]->(s)\n"
            f"RETURN c, r2, s;\n"
        )

    def _get_spine_hierarchy_visual(
        self, session: Any, domain: str, content_per_anchor: int = 5
    ) -> dict[str, Any] | None:
        """
        Mini vis-network payload: spine PART_OF hierarchy + a few highest-PageRank
        content nodes per spine anchor. Omits NODE_IN_DOMAIN for a readable tree.
        """
        spine_colors = {
            "DomainRoot": "#8E44AD",
            "ProductLine": "#C0392B",
            "Function": "#B7950B",
            "SubFunction": "#1E8449",
        }
        content_color = "#2874A6"
        nodes: dict[str, dict[str, Any]] = {}
        edges: list[dict[str, Any]] = []
        edge_keys: set[tuple[str, str, str]] = set()

        def add_node(nid: str, label_short: str, title: str, kg_type: str) -> None:
            if not nid or nid in nodes:
                if nid and nid in nodes and title:
                    nodes[nid]["title"] = title
                return
            color = spine_colors.get(kg_type, content_color)
            nodes[nid] = {
                "id": nid,
                "label": (label_short or "?")[:26],
                "title": title,
                "color": color,
                "font": {"color": "#1a1a1a", "size": 11},
            }

        def add_edge(frm: str, to: str, label: str) -> None:
            key = (frm, to, label)
            if key in edge_keys or not frm or not to:
                return
            edge_keys.add(key)
            edges.append({"from": frm, "to": to, "label": label[:14]})

        def _domain_label_short(domain_key: str, max_len: int = 22) -> str:
            pretty = domain_key.replace("_", " ").strip()
            if len(pretty) <= max_len:
                return pretty
            return pretty[: max_len - 1] + "…"

        def _domain_root_tooltip(props: dict[str, Any]) -> str:
            lines = [
                "DomainRoot",
                f"domain: {props.get('d_domain') or '—'}",
            ]
            nm = props.get("name_display") or props.get("name")
            if nm:
                lines.append(f"name: {nm}")
            tid = props.get("tenant_id")
            if tid is not None and str(tid).strip():
                lines.append(f"tenant_id: {tid}")
            kgt = props.get("kg_type")
            if kgt:
                lines.append(f"kg_node_type: {kgt}")
            lbs = props.get("lbs") or []
            if lbs:
                lines.append(f"labels: {', '.join(str(x) for x in lbs)}")
            eid = props.get("entity_id")
            if eid:
                lines.append(f"entity_id: {eid}")
            return "\n".join(lines)

        try:
            dom_id: str | None = None
            dom_row = session.run(
                """
                MATCH (dom:DomainRoot {domain: $domain})
                RETURN elementId(dom) AS id,
                       dom.domain AS d_domain,
                       dom.tenant_id AS tenant_id,
                       dom.kg_node_type AS kg_type,
                       dom.name AS name,
                       dom.name_display AS name_display,
                       dom.entity_id AS entity_id,
                       labels(dom) AS lbs
                LIMIT 1
                """,
                domain=domain,
            ).single()
            if dom_row and dom_row.get("id"):
                dom_id = str(dom_row["id"])
                dkey = str(dom_row.get("d_domain") or domain)
                dlabel = _domain_label_short(dkey)
                dtitle = _domain_root_tooltip(dict(dom_row))
                add_node(dom_id, dlabel, dtitle, "DomainRoot")

            spine_rels = session.run(
                """
                MATCH (dom:DomainRoot {domain: $domain})
                MATCH (child)-[r:PART_OF]->(parent)
                WHERE child.domain = $domain AND parent.domain = $domain
                  AND child.kg_node_type IN ['ProductLine', 'Function', 'SubFunction']
                  AND (parent = dom OR parent.kg_node_type IN ['ProductLine', 'Function'])
                RETURN elementId(child) AS cid,
                       coalesce(child.name_display, child.name, labels(child)[0]) AS cname,
                       coalesce(child.kg_node_type, labels(child)[0]) AS ctype,
                       elementId(parent) AS pid,
                       coalesce(parent.name_display, parent.name, labels(parent)[0]) AS pname,
                       coalesce(parent.kg_node_type, labels(parent)[0]) AS ptype
                """,
                domain=domain,
            )
            for rec in spine_rels:
                cid, pid = rec.get("cid"), rec.get("pid")
                cname = rec.get("cname") or ""
                ctype = rec.get("ctype") or "Node"
                pname = rec.get("pname") or ""
                ptype = rec.get("ptype") or "Node"
                add_node(str(cid), str(cname)[:26], f"{ctype}: {cname}", str(ctype))
                if dom_id is None or str(pid) != dom_id:
                    add_node(str(pid), str(pname)[:26], f"{ptype}: {pname}", str(ptype))
                add_edge(str(cid), str(pid), "PART_OF")

            cap = max(1, min(int(content_per_anchor), 20))
            content_rels = session.run(
                """
                MATCH (c)-[:PART_OF]->(s)
                WHERE c.domain = $domain AND s.domain = $domain
                  AND s.kg_node_type IN ['SubFunction', 'Function', 'ProductLine']
                  AND NOT c:DomainRoot AND NOT c:Block AND NOT c:Document
                  AND NOT c:ProductLine AND NOT c:Function AND NOT c:SubFunction
                WITH s, c, coalesce(c.pagerank, 0.0) AS pr
                ORDER BY pr DESC
                WITH s, collect(c)[0..$cap] AS topc
                UNWIND topc AS c
                RETURN DISTINCT elementId(s) AS sid,
                       elementId(c) AS cid,
                       coalesce(c.name_display, c.name, labels(c)[0]) AS cname,
                       coalesce(c.kg_node_type, labels(c)[0]) AS ctype,
                       coalesce(c.pagerank, 0.0) AS pr
                """,
                domain=domain,
                cap=cap - 1,
            )
            for rec in content_rels:
                sid, cid = rec.get("sid"), rec.get("cid")
                if not sid or not cid:
                    continue
                cname = rec.get("cname") or ""
                ctype = rec.get("ctype") or "Content"
                pr_val = rec.get("pr")
                ctip = f"{ctype}: {cname}"
                if isinstance(pr_val, (int, float)):
                    ctip += f"\npagerank: {float(pr_val):.6f}"
                add_node(str(cid), str(cname)[:26], ctip, str(ctype))
                add_edge(str(cid), str(sid), "PART_OF")

        except Exception as e:
            self.logger.warning("Spine hierarchy visual query failed", error=str(e), domain=domain)
            return None

        if len(nodes) < 2:
            return None

        return {
            "nodes": list(nodes.values()),
            "edges": edges,
            "cypher_snippet": self._spine_hierarchy_cypher_snippet(domain),
            "note": (
                "Tree uses only PART_OF (child → parent). Content nodes are the top "
                f"{content_per_anchor} by PageRank per spine anchor. "
                "NODE_IN_DOMAIN is omitted so the layout matches the business hierarchy."
            ),
        }

    def _get_fact_check_sample(self, session: Any, domain: str, limit: int = 20) -> list[dict[str, Any]]:
        """
        Sample semantic relationships with provenance for manual fact-check against source docs.
        Generic: works for any domain/ingestion; no hardcoding.
        """
        scaffolding = ['NODE_IN_DOMAIN', 'BLOCK_BELONGS_TO_DOCUMENT', 'DOCUMENT_IN_DOMAIN', 'BLOCK_MENTIONS_ENTITY']
        try:
            result = session.run(
                """
                MATCH (a)-[r]->(b)
                WHERE r.domain = $domain
                  AND NOT type(r) IN $scaffolding
                RETURN coalesce(a.name_display, a.name, labels(a)[0]) as from_name,
                       type(r) as rel_type,
                       coalesce(b.name_display, b.name, labels(b)[0]) as to_name,
                       r.source_file as source_file,
                       r.source_block_id as source_block_id,
                       r.source_page as source_page
                ORDER BY rand()
                LIMIT $limit
                """,
                domain=domain,
                scaffolding=scaffolding,
                limit=limit
            )
            return [dict(rec) for rec in result]
        except Exception as e:
            self.logger.warning("Fact-check sample query failed", error=str(e), domain=domain)
            return []

    def _build_fact_check_section(self, rows: list[dict[str, Any]]) -> str:
        """Build Fact-Check section: sample relationships with provenance for manual verification."""
        if not rows:
            return ""
        import html as html_module
        body = []
        for r in rows:
            from_name = html_module.escape(str(r.get("from_name") or r.get("from_entity") or r.get("name") or "Unknown"))
            rel_type = html_module.escape(str(r.get("rel_type", "")))
            to_name = html_module.escape(str(r.get("to_name") or r.get("to_entity") or r.get("name") or "Unknown"))
            source_file = html_module.escape(str(r.get("source_file") or ""))
            source_block_id = html_module.escape(str(r.get("source_block_id") or ""))
            source_page = r.get("source_page")
            page_str = str(source_page) if source_page is not None else ""
            body.append(
                f"<tr><td>{from_name}</td><td>{rel_type}</td><td>{to_name}</td>"
                f"<td>{source_file}</td><td>{source_block_id}</td><td>{page_str}</td></tr>"
            )
        return f"""
        <h2>Fact-Check: Sample Relationships with Provenance</h2>
        <p style="color:#666; margin-bottom:12px;">
            Random sample of entity-to-entity relationships for manual verification against source documents.
            Use source_file and source_block_id to locate the originating content.
            <strong>Note:</strong> When Source File shows "unknown", the block had no source_file at ingestion time.
        </p>
        <table>
            <tr><th>From</th><th>Relationship</th><th>To</th><th>Source File</th><th>Source Block ID</th><th>Page</th></tr>
            {''.join(body)}
        </table>
        """

    def _run_cypher_sections(self, session: Any, domain: str) -> list[dict[str, Any]]:
        """Run a curated set of Cypher queries and capture results for the KG report."""
        scaffolding = ['NODE_IN_DOMAIN', 'BLOCK_BELONGS_TO_DOCUMENT', 'DOCUMENT_IN_DOMAIN', 'BLOCK_MENTIONS_ENTITY']

        sections: list[dict[str, Any]] = []

        def run(title: str, cypher: str, params: dict[str, Any] | None = None, limit_rows: int = 50, note: str = ""):
            try:
                res = session.run(cypher, **(params or {}))
                keys = list(res.keys())
                rows = []
                for i, rec in enumerate(res):
                    if i >= limit_rows:
                        break
                    row = {k: rec.get(k) for k in keys}
                    rows.append(row)
                sections.append({"title": title, "cypher": cypher.strip(), "columns": keys, "rows": rows, "note": note})
            except Exception as e:
                sections.append({"title": title, "cypher": cypher.strip(), "columns": ["error"], "rows": [{"error": str(e)}]})

        # 1) Schema
        run(
            "1) Graph Schema (Visualization)",
            "CALL db.schema.visualization()",
            note="Returns schema graph elements (nodes/relationships). Some environments restrict schema procedures."
        )

        # 2) Node labels
        run(
            "2) Node Label Distribution",
            """
MATCH (n)
WHERE n.domain = $domain
RETURN labels(n)[0] as label, count(*) as count
ORDER BY count DESC
""",
            params={"domain": domain}
        )

        # 3) Relationship type distribution
        run(
            "3) Relationship Type Distribution",
            """
MATCH ()-[r]->()
WHERE r.domain = $domain
RETURN type(r) as relationship, count(*) as count
ORDER BY count DESC
""",
            params={"domain": domain}
        )

        # 4) Entity nodes only
        run(
            "4) Entity Nodes Only (Exclude Scaffolding)",
            """
MATCH (n)
WHERE n.domain = $domain
  AND NOT n:Block AND NOT n:Document AND NOT n:DomainRoot
RETURN labels(n)[0] as entity_type, count(*) as count
ORDER BY count DESC
""",
            params={"domain": domain}
        )

        # 5) Entity-to-Entity relationships only
        run(
            "5) Entity-to-Entity Relationships Only",
            """
MATCH (a)-[r]->(b)
WHERE r.domain = $domain
  AND NOT a:Block AND NOT a:Document AND NOT a:DomainRoot
  AND NOT b:Block AND NOT b:Document AND NOT b:DomainRoot
  AND NOT type(r) IN $scaffolding
RETURN type(r) as rel_type,
       labels(a)[0] as from_type,
       labels(b)[0] as to_type,
       count(*) as count
ORDER BY count DESC
""",
            params={"domain": domain, "scaffolding": scaffolding}
        )

        # 6) Sample entity-to-entity paths
        run(
            "6) Sample Entity-to-Entity Paths (What Agents Would Use)",
            """
MATCH (a)-[r]->(b)
WHERE r.domain = $domain
  AND NOT a:Block AND NOT a:Document AND NOT a:DomainRoot
  AND NOT b:Block AND NOT b:Document AND NOT b:DomainRoot
  AND NOT type(r) IN $scaffolding
RETURN COALESCE(a.name_display, a.name, labels(a)[0]) as from_entity,
       type(r) as relationship,
       COALESCE(b.name_display, b.name, labels(b)[0]) as to_entity,
       r.source_file as source,
       r.source_page as page
LIMIT 20
""",
            params={"domain": domain, "scaffolding": scaffolding},
            limit_rows=20
        )

        # 7) Process flow chains
        run(
            "7) Process Flow Chains (NEXT_STEP)",
            """
MATCH path = (p1:Process)-[:NEXT_STEP*1..5]->(p2:Process)
WHERE p1.domain = $domain AND p2.domain = $domain
RETURN [n IN nodes(path) | COALESCE(n.name_display, n.name, labels(n)[0])] as process_chain,
       length(path) as steps
LIMIT 10
""",
            params={"domain": domain},
            limit_rows=10
        )

        # 8) Requirements supporting processes
        run(
            "8) Requirements Supporting Processes",
            """
MATCH (req:Requirement)-[r:REQUIREMENT_SUPPORTS_PROCESS]->(proc:Process)
WHERE r.domain = $domain
RETURN COALESCE(req.name_display, req.name, labels(req)[0]) as requirement,
       COALESCE(proc.name_display, proc.name, labels(proc)[0]) as process,
       r.source_file as source
LIMIT 50
""",
            params={"domain": domain}
        )

        # 9) Test coverage mapping
        run(
            "9) Test Coverage Mapping",
            """
MATCH (qe:QEAsset)-[r:QE_ASSET_COVERS_PROCESS]->(proc:Process)
WHERE r.domain = $domain
RETURN COALESCE(qe.name_display, qe.name, labels(qe)[0]) as test_asset,
       COALESCE(proc.name_display, proc.name, labels(proc)[0]) as covered_process,
       r.source_file as source
LIMIT 50
""",
            params={"domain": domain}
        )

        # 10) Hub nodes (by connections)
        run(
            "10) Entities Most Connected (Hub Nodes)",
            """
MATCH (n)
WHERE n.domain = $domain
  AND NOT n:Block AND NOT n:Document AND NOT n:DomainRoot
OPTIONAL MATCH (n)-[r]-()
RETURN labels(n)[0] as type,
       COALESCE(n.name_display, n.name, labels(n)[0]) as entity,
       n.degree as degree,
       count(r) as connections
ORDER BY connections DESC
LIMIT 20
""",
            params={"domain": domain},
            limit_rows=20
        )

        # 11) PageRank hubs
        run(
            "11) PageRank Top Entities",
            """
MATCH (n)
WHERE n.domain = $domain AND n.pagerank IS NOT NULL
RETURN labels(n)[0] as type,
       COALESCE(n.name_display, n.name, labels(n)[0]) as entity,
       n.pagerank as pagerank
ORDER BY pagerank DESC
LIMIT 20
""",
            params={"domain": domain},
            limit_rows=20,
            note="Requires pagerank values to be populated (some deployments compute this offline)."
        )

        # 12) Scaffolding vs semantic relationship ratio
        run(
            "12) Scaffolding vs Semantic Relationship Ratio",
            """
MATCH ()-[r]->()
WHERE r.domain = $domain
WITH
  sum(CASE WHEN type(r) IN $scaffolding THEN 1 ELSE 0 END) as scaffolding_count,
  sum(CASE WHEN NOT type(r) IN $scaffolding THEN 1 ELSE 0 END) as semantic_count
RETURN scaffolding_count, semantic_count,
       CASE WHEN (scaffolding_count + semantic_count) > 0
            THEN toFloat(semantic_count) / (scaffolding_count + semantic_count) * 100
            ELSE 0 END as semantic_pct
""",
            params={"domain": domain, "scaffolding": scaffolding},
            limit_rows=5
        )

        # Removed orphan node query - focus on relationship quality metrics instead

        # 14) Provenance coverage on relationships
        run(
            "14) Relationship Provenance Coverage (source_block_id)",
            """
MATCH ()-[r]->()
WHERE r.domain = $domain
WITH count(r) as total,
     sum(CASE WHEN r.source_block_id IS NOT NULL THEN 1 ELSE 0 END) as with_source_block
RETURN total, with_source_block,
       CASE WHEN total > 0 THEN toFloat(with_source_block) / total * 100 ELSE 0 END as pct
""",
            params={"domain": domain},
            limit_rows=5
        )

        # 15) Ontology path_format preview (render a handful of relationships with provenance)
        try:
            from kbfabric_ingest.reports.graph_path_renderer import format_path_from_ontology
            rels = session.run(
                """
MATCH (a)-[r]->(b)
WHERE r.domain = $domain AND NOT type(r) IN $scaffolding
RETURN coalesce(a.name_display, a.name, labels(a)[0]) as from_name,
       coalesce(a.kg_node_type, labels(a)[0]) as from_type,
       type(r) as rel_type,
       coalesce(b.name_display, b.name, labels(b)[0]) as to_name,
       coalesce(b.kg_node_type, labels(b)[0]) as to_type,
       r.source_file as source_file,
       r.source_page as source_page,
       r.source_block_id as source_block_id
LIMIT 10
""",
                domain=domain,
                scaffolding=scaffolding
            )
            rendered = []
            for rec in rels:
                rendered.append({
                    "rendered_path": format_path_from_ontology(
                        from_name=rec.get("from_name"),
                        from_type=rec.get("from_type"),
                        rel_type=rec.get("rel_type"),
                        to_name=rec.get("to_name"),
                        to_type=rec.get("to_type"),
                        source_evidence=None,
                        source_file=rec.get("source_file"),
                        source_page=rec.get("source_page"),
                        source_block_id=rec.get("source_block_id"),
                    )
                })
            sections.append({
                "title": "15) Ontology Path Format Preview (Rendered Relationships)",
                "cypher": "-- Rendered in Python using ontology path_format.template (see enterprise_banking_ontology.yaml)\n" + "MATCH (a)-[r]->(b) ...",
                "columns": ["rendered_path"],
                "rows": rendered,
                "note": "This shows how agents/SMEs will see paths after applying ontology-driven rendering."
            })
        except Exception as e:
            sections.append({
                "title": "15) Ontology Path Format Preview (Rendered Relationships)",
                "cypher": "MATCH (a)-[r]->(b) ...",
                "columns": ["error"],
                "rows": [{"error": str(e)}]
            })

        return sections

    def _generate_text_report(self, domain: str, stats: dict[str, Any], timestamp: str | None = None) -> str:
        """Generate a simple text-based report when pyvis is not available."""
        reports_dir = Path("reports/kg_ingestion")
        reports_dir.mkdir(parents=True, exist_ok=True)
        
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        report_path = reports_dir / f"kg_report_{domain}_{timestamp}.html"
        
        html = self._build_text_report_html(
            domain, stats, timestamp=timestamp, show_pyvis_install_hint=True
        )
        
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(html)
        
        return str(report_path)

    def _build_text_report_html(
        self,
        domain: str,
        stats: dict[str, Any],
        timestamp: str | None = None,
        *,
        fallback_reason: str | None = None,
        show_pyvis_install_hint: bool = False,
    ) -> str:
        """Build a simple text-based report when the full KG HTML cannot be produced."""
        domain_title = domain.replace('_', ' ').title()
        if not timestamp:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        if fallback_reason:
            err_block = f"""
        <div class="stat" style="border-left-color:#c0392b;background:#fdedec;">
            <strong>KG report generation failed</strong>
            <pre style="white-space:pre-wrap;word-break:break-word;font-size:13px;margin:10px 0 0 0;">{html.escape(fallback_reason)}</pre>
            <p style="margin:12px 0 0 0;color:#555;">See ingestion logs for the full traceback.</p>
        </div>"""
        else:
            err_block = ""

        if show_pyvis_install_hint:
            hint_block = (
                "<p><em>Note: Install pyvis for interactive graph visualization: "
                "<code>pip install pyvis</code></em></p>"
            )
        elif not fallback_reason:
            hint_block = (
                "<p><em>Limited statistics-only view. "
                "Install pyvis in the ingestion environment for the full interactive report.</em></p>"
            )
        else:
            hint_block = ""

        return f"""<!DOCTYPE html>
<html>
<head>
    <title>KG Ingestion Report - {domain_title}</title>
    <style>
        body {{ font-family: Arial, sans-serif; margin: 20px; background-color: #f5f5f5; }}
        .container {{ max-width: 800px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; }}
        h1 {{ color: #333; border-bottom: 3px solid #4CAF50; padding-bottom: 10px; }}
        .stat {{ margin: 10px 0; padding: 15px; background: #f9f9f9; border-left: 4px solid #4CAF50; }}
    </style>
</head>
<body>
    <div class="container">
        <h1>Knowledge Graph Report - {domain_title}</h1>
        <p>Generated: {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}</p>
        
        <div class="stat">
            <strong>Neo4j Nodes:</strong> {stats.get('neo4j_nodes', 0)}
        </div>
        <div class="stat">
            <strong>Neo4j Relationships:</strong> {stats.get('neo4j_relationships', 0)}
        </div>
        {err_block}
        {hint_block}
    </div>
</body>
</html>"""

