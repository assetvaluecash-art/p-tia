"""Lane 3 OpenAPI — priority extract path."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any


def parse_openapi(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    data: Any = {}
    stripped = text.strip()
    if stripped.startswith("{"):
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = {}
    elif (
        stripped.startswith("openapi:")
        or stripped.startswith("swagger:")
        or path.suffix.lower() in {".yaml", ".yml"}
    ):
        try:
            import yaml

            loaded = yaml.safe_load(text)
            data = loaded if isinstance(loaded, dict) else {}
        except Exception:
            data = {}
    entities: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    paths = (data or {}).get("paths") or {}
    system_name = ((data or {}).get("info") or {}).get("title") or path.stem or "API"
    ext = ((data or {}).get("info") or {}).get("x-kf-system")
    if ext:
        system_name = str(ext).strip() or system_name
    api_version = str(((data or {}).get("info") or {}).get("version") or "default").strip() or "default"
    schemas = ((data or {}).get("components") or {}).get("schemas") or {}
    if paths or (isinstance(schemas, dict) and schemas):
        entities.append(
            {
                "type": "System",
                "name": system_name,
                "properties": {"systemKind": "API"},
                "ieMethod": "rules",
                "ieConfidence": 1.0,
                "interestBlockText": f"OpenAPI system {system_name}",
                "sectionPath": "info",
            }
        )
    for pth, methods in paths.items():
        if not isinstance(methods, dict):
            continue
        for method, op in methods.items():
            if method.startswith("x-") or not isinstance(op, dict):
                continue
            op_id = op.get("operationId") or f"{method.upper()} {pth}"
            summary = (op.get("summary") or op.get("description") or op_id)[:2000]
            entities.append(
                {
                    "type": "ApiEndpoint",
                    "name": op_id,
                    "properties": {
                        "method": method.upper(),
                        "path": pth,
                        "operationId": op.get("operationId") or op_id,
                        "protocol": "REST",
                        "systemName": system_name,
                        "apiVersion": api_version,
                    },
                    "ieMethod": "rules",
                    "ieConfidence": 1.0,
                    "sectionPath": f"paths.{pth}.{method}",
                    "interestBlockText": summary,
                }
            )
            # GraphDB-only evidence: same text becomes chunk individual + leaf literal
            chunks.append(
                {
                    "text": f"{method.upper()} {pth}: {summary}",
                    "section_path": f"paths.{pth}.{method}",
                    "entity_name": op_id,
                }
            )
    # L3-OA-02: components.schemas → DataEntity
    if isinstance(schemas, dict):
        for sname, schema in schemas.items():
            if not sname or str(sname).startswith("x-"):
                continue
            if not isinstance(schema, dict):
                continue
            desc = (schema.get("description") or schema.get("title") or sname)[:2000]
            entities.append(
                {
                    "type": "DataEntity",
                    "name": str(sname),
                    "properties": {
                        "schemaName": str(sname),
                        "systemName": system_name,
                        "apiVersion": api_version,
                        "schemaKind": schema.get("type") or "object",
                    },
                    "ieMethod": "rules",
                    "ieConfidence": 1.0,
                    "sectionPath": f"components.schemas.{sname}",
                    "interestBlockText": str(desc),
                }
            )
            chunks.append(
                {
                    "text": f"schema {sname}: {desc}",
                    "section_path": f"components.schemas.{sname}",
                    "entity_name": str(sname),
                }
            )
    if not entities:
        return {
            "entities": [],
            "chunks": [],
            "rels": [],
            "quality": {"empty_openapi": True},
        }
    rels = []
    systems = [e["name"] for e in entities if e.get("type") == "System"]
    for ep in entities:
        if ep.get("type") != "ApiEndpoint":
            continue
        for sname in systems:
            rels.append({"predicate": "exposes", "from_name": sname, "to_name": ep["name"]})
    for de in entities:
        if de.get("type") != "DataEntity":
            continue
        for sname in systems:
            rels.append({"predicate": "partOf", "from_name": de["name"], "to_name": sname})
    return {"entities": entities, "chunks": chunks, "rels": rels}


def entity_iri(
    etype: str,
    name: str,
    source_file: str,
    properties: dict[str, Any] | None = None,
) -> str:
    from kf_ingest.iris import entity_iri as canonical_iri

    return canonical_iri(etype, name, source_file, properties=properties)
