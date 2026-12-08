"""Independent read-back of KF's stores over plain HTTP (no KF code): Weaviate and Neo4j.

The harness audits what KF actually stored; it never trusts KF's own reports.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import requests

_WV_FIELDS = ("block_id customer_id tenant_id domain masked_text source_file source_block_ids "
              "semantic_unit_id block_category kg_node_type block_type document_id")


@dataclass
class StoreConfig:
    weaviate_url: str = "http://localhost:28080"
    neo4j_http: str = "http://localhost:27474"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "kfeval_local"
    neo4j_db: str = "neo4j"


class Stores:
    def __init__(self, cfg: StoreConfig) -> None:
        self.cfg = cfg
        self.http = requests.Session()

    # -- Weaviate -----------------------------------------------------------------------
    def weaviate_objects(self, class_name: str) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        after = None
        while True:
            args = "limit: 500" + (f', after: "{after}"' if after else "")
            q = {"query": f"{{ Get {{ {class_name}({args}) {{ {_WV_FIELDS} _additional {{ id }} }} }} }}"}
            r = self.http.post(f"{self.cfg.weaviate_url}/v1/graphql", json=q, timeout=60)
            r.raise_for_status()
            data = r.json()
            if data.get("errors"):
                raise RuntimeError(f"Weaviate GraphQL error: {data['errors']}")
            rows = (data.get("data") or {}).get("Get", {}).get(class_name) or []
            for row in rows:
                row["uuid"] = row.pop("_additional", {}).get("id")
            out.extend(rows)
            if len(rows) < 500:
                return out
            after = rows[-1]["uuid"]

    # -- Neo4j --------------------------------------------------------------------------
    def cypher(self, statement: str, **params: Any) -> list[dict[str, Any]]:
        r = self.http.post(f"{self.cfg.neo4j_http}/db/{self.cfg.neo4j_db}/tx/commit",
                           auth=(self.cfg.neo4j_user, self.cfg.neo4j_password),
                           json={"statements": [{"statement": statement, "parameters": params}]}, timeout=120)
        r.raise_for_status()
        body = r.json()
        if body.get("errors"):
            raise RuntimeError(f"Neo4j error: {body['errors']}")
        res = body["results"][0]
        cols = res["columns"]
        return [dict(zip(cols, row["row"])) for row in res["data"]]

    def graph_nodes(self, customer_id: str) -> list[dict[str, Any]]:
        return self.cypher(
            "MATCH (n) WHERE n.customer_id = $c RETURN labels(n) AS labels, n.entity_id AS entity_id, "
            "n.name AS name, n.name_display AS name_display, n.domain AS domain", c=customer_id)

    def graph_edges(self, customer_id: str) -> list[dict[str, Any]]:
        return self.cypher(
            "MATCH (a)-[r]->(b) WHERE a.customer_id = $c OR b.customer_id = $c "
            "RETURN labels(a) AS a_labels, a.name AS a_name, a.customer_id AS a_customer, type(r) AS rel, "
            "labels(b) AS b_labels, b.name AS b_name, b.customer_id AS b_customer", c=customer_id)

    def block_mentions(self, customer_id: str) -> list[dict[str, Any]]:
        return self.cypher(
            "MATCH (b:Block)-[:BLOCK_MENTIONS_ENTITY]->(e) WHERE e.customer_id = $c "
            "RETURN b.block_id AS block_id, labels(e) AS labels, e.name AS name", c=customer_id)

    def indexes(self) -> list[dict[str, Any]]:
        return self.cypher("SHOW INDEXES YIELD name, type, labelsOrTypes, properties "
                           "RETURN name, type, labelsOrTypes, properties")
