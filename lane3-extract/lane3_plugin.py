"""Lane 3 — system extract / API / structured data (not OpenAPI-only)."""
from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path
from typing import Any

from kf_ingest.openapi_plugin import parse_openapi
from kf_ingest.text_extract import xlsx_rows


def _looks_like_bpmn(text: str) -> bool:
    from kf_ingest.lane3_bpmn import looks_like_bpmn

    return looks_like_bpmn(text)

L3_ENTITY_TYPES = frozenset(
    {
        "System",
        "ApiEndpoint",
        "DataEntity",
        "BusinessProcess",
        "Actor",
        "Rule",
        "Control",
        "Permission",
        "Regulation",
    }
)


def detect_source(file_path: str | None, raw_text: str | None = None, hint: str | None = None) -> str:
    if hint in (
        "openapi",
        "api_catalog",
        "structured",
        "bpm_rules",
        "kong_gateway",
        "apigee_gateway",
        "drools_rules",
        "rbac_matrix",
        "security_matrix",
    ):
        return hint
    path = Path(file_path or "")
    name = path.name.lower()
    text = (raw_text or "")[:5000]
    low = text.lower()
    if "schemaversion" in low and ("systems" in low or "endpoints" in low):
        return "structured"
    if '"systems"' in low and ("endpoints" in low or "dataentities" in low):
        return "structured"
    if (
        "openapi" in name
        or name.endswith(".openapi.json")
        or '"openapi"' in low
        or '"swagger"' in low
        or ("paths" in low and ("info" in low or "components" in low))
    ):
        return "openapi"
    if any(k in name for k in ("api_catalog", "api-xlsx", "endpoints", "api_inventory")):
        return "api_catalog"
    if any(k in name for k in ("kong", "deck", "konnect")):
        return "kong_gateway"
    if any(k in name for k in ("apigee", "proxy_bundle", "api_proxy")):
        return "apigee_gateway"
    if any(k in name for k in ("rbac", "entitlement", "permission_matrix")):
        return "rbac_matrix"
    if "security_matrix" in name or "access_matrix" in name:
        return "security_matrix"
    if path.suffix.lower() in {".xlsx", ".xlsm"} and (
        "api" in name or "endpoint" in name
    ) and "factsheet" not in name:
        # Content check: Method + URL/Op columns → catalog; Factsheet status sheets quarantine
        try:
            from kf_ingest.extract_packs import is_quarantine_document
            from kf_ingest.structure_extract import extract_structure, is_api_table

            q, _ = is_quarantine_document(filename=name)
            if q:
                return "quarantine"
            struct = extract_structure(path)
            for b in struct.get("block_objs") or []:
                hm = getattr(b, "header_map", None) or {}
                if is_api_table(hm):
                    return "api_catalog"
        except Exception:
            if "api" in name or "endpoint" in name:
                return "api_catalog"
        return "openapi"
    if "factsheet" in name:
        return "quarantine"
    if path.suffix.lower() in {".csv", ".tsv"} and any(
        h in low for h in ("method", "path", "endpoint", "operation")
    ):
        return "api_catalog"
    if path.suffix.lower() == ".drl":
        return "drools_rules"
    if path.suffix.lower() in {".bpmn", ".bpmn20.xml"} or any(
        k in name for k in ("bpm", "bpmn", "camunda")
    ):
        return "bpm_rules"
    if raw_text and _looks_like_bpmn(raw_text):
        return "bpm_rules"
    if any(k in name for k in ("rule", "drools")) and path.suffix.lower() != ".drl":
        return "bpm_rules"
    if path.suffix.lower() in {".json", ".csv", ".tsv"} or "extract" in name:
        return "structured"
    return "openapi"


def _sys(name: str, kind: str, block: str, section: str) -> dict[str, Any]:
    return {
        "type": "System",
        "name": name,
        "properties": {"systemKind": kind},
        "ieMethod": "rules",
        "ieConfidence": 0.9,
        "sectionPath": section,
        "interestBlockText": block[:2000],
    }


def _ep(
    name: str,
    method: str,
    path: str,
    block: str,
    section: str,
    *,
    system_name: str | None = None,
    api_version: str | None = None,
) -> dict[str, Any]:
    props: dict[str, Any] = {
        "method": method.upper(),
        "path": path,
        "protocol": "REST",
        "operationId": name,
    }
    if system_name:
        props["systemName"] = system_name
    if api_version:
        props["apiVersion"] = api_version
    return {
        "type": "ApiEndpoint",
        "name": name,
        "properties": props,
        "ieMethod": "rules",
        "ieConfidence": 0.9,
        "sectionPath": section,
        "interestBlockText": block[:2000],
    }


def _entity(etype: str, name: str, block: str, section: str) -> dict[str, Any]:
    return {
        "type": etype,
        "name": name,
        "properties": {},
        "ieMethod": "rules",
        "ieConfidence": 0.7,
        "sectionPath": section,
        "interestBlockText": block[:2000],
    }


def _chunk(text: str, section: str, entity_name: str | None = None) -> dict[str, Any]:
    c: dict[str, Any] = {"text": text[:8000], "section_path": section}
    if entity_name:
        c["entity_name"] = entity_name
    return c


def parse_api_catalog(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    path = Path(file_path or "")
    text = raw_text or ""
    entities: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    system_name = path.stem or "API Catalog"
    rows: list[dict[str, Any]] = []

    if path.suffix.lower() in {".xlsx", ".xlsm"} and path.is_file():
        rows = xlsx_rows(str(path))
    elif path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")

    if not rows and text.strip().startswith(("[", "{")):
        try:
            data = json.loads(text)
            if isinstance(data, dict):
                system_name = data.get("system") or data.get("name") or system_name
                rows = data.get("endpoints") or data.get("apis") or data.get("rows") or []
            elif isinstance(data, list):
                rows = data
        except json.JSONDecodeError:
            rows = []
    elif not rows and text:
        first = (text.splitlines() or [""])[0]
        dialect = csv.excel_tab if "\t" in first else csv.excel
        rows = [dict(r) for r in csv.DictReader(io.StringIO(text), dialect=dialect)]

    entities.append(_sys(system_name, "API", f"API catalog {system_name}", "catalog/system"))
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            continue
        lower = {str(k).lower().strip(): v for k, v in row.items() if k is not None}
        method = str(
            lower.get("method")
            or lower.get("http_method")
            or lower.get("http method")
            or "GET"
        )
        pth = str(
            lower.get("path")
            or lower.get("url")
            or lower.get("endpoint")
            or lower.get("end point")
            or f"/op-{i}"
        )
        op = str(
            lower.get("operationid")
            or lower.get("operation_id")
            or lower.get("operation id")
            or lower.get("name")
            or f"{method.upper()} {pth}"
        )
        summary = str(
            lower.get("summary")
            or lower.get("description")
            or lower.get("operation description")
            or op
        )
        entities.append(_ep(op, method, pth, summary, f"catalog/{op}", system_name=system_name))
        chunks.append(_chunk(f"{method.upper()} {pth}: {summary}", f"catalog/{op}", op))
    return {
        "entities": entities,
        "chunks": chunks,
        "rels": [],
        "plugin_id": "lane3_api_catalog",
        "source": "api_catalog",
    }


def _ingest_endpoint_row(
    ep: dict[str, Any],
    *,
    system_name: str | None,
    entities: list[dict[str, Any]],
    chunks: list[dict[str, Any]],
) -> None:
    method = str(ep.get("method") or "GET")
    pth = str(ep.get("path") or "/")
    op = str(ep.get("operationId") or ep.get("name") or f"{method} {pth}")
    block = str(ep.get("summary") or ep.get("description") or op)
    entities.append(_ep(op, method, pth, block, f"extract/api/{op}", system_name=system_name))
    chunks.append(_chunk(block, f"extract/api/{op}", op))


def _ingest_named_list(
    items: Any,
    etype: str,
    prefix: str,
    entities: list[dict[str, Any]],
    chunks: list[dict[str, Any]],
) -> None:
    for item in items or []:
        if isinstance(item, str):
            name, block = item, item
        elif isinstance(item, dict):
            name = str(item.get("name") or item.get("id") or etype)
            block = str(item.get("description") or name)
        else:
            continue
        entities.append(_entity(etype, name, block, f"{prefix}/{etype}/{name}"))
        chunks.append(_chunk(block, f"{prefix}/{etype}/{name}", name))


def parse_structured_extract(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    from kf_ingest.cia_rels import rels_from_declared
    from kf_ingest.extract_schema import validate_system_extract

    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    entities: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    data: Any = {}
    if text.strip().startswith(("{", "[")):
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = {}
    elif path.suffix.lower() in {".csv", ".tsv"}:
        return parse_api_catalog(file_path=file_path, raw_text=text)
    if isinstance(data, list):
        data = {"items": data}
    schema_warns = validate_system_extract(data if isinstance(data, dict) else {})
    declared: list[dict[str, str]] = list(rels_from_declared(data.get("relations") or data.get("links")))

    for s in data.get("systems") or []:
        if not isinstance(s, dict):
            continue
        name = str(s.get("name") or s.get("id") or "System")
        block = str(s.get("description") or name)
        entities.append(_sys(name, str(s.get("kind") or "Application"), block, f"extract/system/{name}"))
        chunks.append(_chunk(block, f"extract/system/{name}", name))
        nested_de = s.get("dataEntities") or s.get("entities") or []
        before = len(entities)
        _ingest_named_list(nested_de, "DataEntity", f"extract/{name}", entities, chunks)
        for ent in entities[before:]:
            if ent.get("type") == "DataEntity" and ent.get("name"):
                declared.append({"predicate": "partOf", "from_name": ent["name"], "to_name": name})
        _ingest_named_list(s.get("actors"), "Actor", f"extract/{name}", entities, chunks)
        _ingest_named_list(
            s.get("processes") or s.get("businessProcesses"),
            "BusinessProcess",
            f"extract/{name}",
            entities,
            chunks,
        )
        for ep in s.get("endpoints") or s.get("apis") or []:
            if isinstance(ep, dict):
                _ingest_endpoint_row(ep, system_name=name, entities=entities, chunks=chunks)
        declared.extend(rels_from_declared(s.get("relations")))

    for key, etype in (
        ("dataEntities", "DataEntity"),
        ("entities", "DataEntity"),
        ("actors", "Actor"),
        ("processes", "BusinessProcess"),
        ("businessProcesses", "BusinessProcess"),
    ):
        _ingest_named_list(data.get(key), etype, "extract", entities, chunks)
    for ep in data.get("endpoints") or data.get("apis") or []:
        if not isinstance(ep, dict):
            continue
        sys_name = str(ep.get("system") or ep.get("systemName") or "")
        _ingest_endpoint_row(ep, system_name=sys_name or None, entities=entities, chunks=chunks)

    quality: dict[str, Any] = {}
    if schema_warns:
        quality["schema_warnings"] = schema_warns
    if not entities:
        quality["empty_extract"] = True
    return {
        "entities": entities,
        "chunks": chunks,
        "rels": declared,
        "plugin_id": "lane3_structured",
        "source": "structured",
        "quality": quality,
    }


def parse_bpm_rules(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """BPM text export or BPMN/Camunda XML → BusinessProcess (+ tasks when BPMN)."""
    from kf_ingest.lane3_bpmn import enrich_bpm_text_heuristics, looks_like_bpmn, parse_bpmn_xml

    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")

    if path.suffix.lower() in {".bpmn", ".bpmn20.xml"} or looks_like_bpmn(text):
        draft = parse_bpmn_xml(file_path=file_path, raw_text=text)
        draft["plugin_id"] = "lane3_bpm_rules"
        draft["source"] = "bpm_rules"
        return draft

    draft = parse_structured_extract(file_path=file_path, raw_text=text)
    draft = enrich_bpm_text_heuristics(draft, text)
    draft["plugin_id"] = "lane3_bpm_rules"
    draft["source"] = "bpm_rules"
    return draft


def parse_kong_gateway(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """Kong Admin API/decK export -> System + ApiEndpoint entities."""
    base = parse_structured_extract(file_path=file_path, raw_text=raw_text)
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    data: Any = {}
    if text.strip().startswith(("{", "[")):
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = {}
    services = data.get("services") if isinstance(data, dict) else []
    routes = data.get("routes") if isinstance(data, dict) else []
    entities: list[dict[str, Any]] = [
        _sys(
            "Kong Gateway",
            "Gateway",
            "Kong gateway export",
            "gateway/kong/system",
        )
    ]
    entities[0]["properties"]["gatewayKind"] = "kong"
    chunks = [_chunk("Kong gateway export", "gateway/kong/system", "Kong Gateway")]
    rels: list[dict[str, Any]] = []
    # Optional top-level upstream system for join (same ApiEndpoint as OpenAPI/code)
    default_upstream = ""
    if isinstance(data, dict):
        default_upstream = str(
            data.get("x-kf-system") or data.get("upstream_system") or ""
        ).strip()
    for svc in services or []:
        if not isinstance(svc, dict):
            continue
        sname = str(svc.get("name") or svc.get("id") or "kong-service")
        entities.append(_entity("System", sname, f"Kong service {sname}", f"gateway/kong/service/{sname}"))
        entities[-1]["properties"] = {"systemKind": "Service", "gatewayKind": "kong"}
        chunks.append(_chunk(f"Kong service: {sname}", f"gateway/kong/service/{sname}", sname))
    for idx, r in enumerate(routes or []):
        if not isinstance(r, dict):
            continue
        methods = r.get("methods") or ["GET"]
        paths = r.get("paths") or ["/"]
        route_name = str(r.get("name") or f"kong-route-{idx+1}")
        # Prefer route/service x-kf-system so Kong joins the canonical ApiEndpoint
        upstream = str(
            r.get("x-kf-system")
            or r.get("upstream_system")
            or default_upstream
            or ""
        ).strip() or "Kong Gateway"
        api_ver = str(r.get("x-kf-api-version") or r.get("apiVersion") or "default").strip()
        for m in methods:
            for pth in paths:
                op = f"{route_name}:{str(m).upper()} {pth}"
                entities.append(
                    _ep(
                        op,
                        str(m),
                        str(pth),
                        f"Kong route {route_name}",
                        f"gateway/kong/route/{route_name}",
                        system_name=upstream,
                        api_version=api_ver,
                    )
                )
                chunks.append(
                    _chunk(f"{m} {pth} route={route_name}", f"gateway/kong/route/{route_name}", op)
                )
                # Topology: gateway exposes the same canonical endpoint
                rels.append({"predicate": "exposes", "from_name": "Kong Gateway", "to_name": op})
    if len(entities) <= 1:
        return base
    draft = {
        "entities": entities,
        "chunks": chunks,
        "rels": rels,
        "plugin_id": "lane3_kong_gateway",
        "source": "kong_gateway",
    }
    oas_urls: list[str] = []
    if isinstance(data, dict):
        top = data.get("openapi_url") or data.get("x-openapi-url")
        if isinstance(top, str) and top.strip():
            oas_urls.append(top.strip())
    for svc in services or []:
        if not isinstance(svc, dict):
            continue
        for key in ("openapi_url", "x-openapi-url", "openapiUrl"):
            u = svc.get(key)
            if isinstance(u, str) and u.strip():
                oas_urls.append(u.strip())
        surl = svc.get("url")
        if isinstance(surl, str) and surl.strip().lower().endswith((".json", ".yaml", ".yml")):
            oas_urls.append(surl.strip())
    if oas_urls:
        try:
            from kf_core.config_loader import load_config
            from kf_ingest.oas_fetch import fetch_openapi_draft, merge_entity_drafts

            providers = (load_config().get("lane3") or {}).get("providers") or {}
            allow = list(providers.get("allow_hosts") or [])
            timeout = float(providers.get("timeout_sec") or 15)
            for url in dict.fromkeys(oas_urls):
                oas = fetch_openapi_draft(url, allow_hosts=allow, timeout=timeout)
                if oas and oas.get("entities"):
                    draft = merge_entity_drafts(draft, oas)
        except Exception as exc:
            draft.setdefault("quality", {}).setdefault("warnings", []).append(
                {"title": "catalog_openapi_fetch", "detail": str(exc)[:400]}
            )
    return draft


def parse_apigee_gateway(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """Apigee export/management payload -> System + ApiEndpoint entities."""
    base = parse_structured_extract(file_path=file_path, raw_text=raw_text)
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    data: Any = {}
    if text.strip().startswith(("{", "[")):
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = {}
    entities: list[dict[str, Any]] = [
        _sys(
            "Apigee Gateway",
            "Gateway",
            "Apigee gateway export",
            "gateway/apigee/system",
        )
    ]
    entities[0]["properties"]["gatewayKind"] = "apigee"
    chunks = [_chunk("Apigee gateway export", "gateway/apigee/system", "Apigee Gateway")]
    rels: list[dict[str, Any]] = []
    default_upstream = ""
    if isinstance(data, dict):
        default_upstream = str(
            data.get("x-kf-system") or data.get("upstream_system") or ""
        ).strip()
    apis = []
    if isinstance(data, dict):
        if isinstance(data.get("apis"), list):
            apis = data.get("apis") or []
        elif isinstance(data.get("proxies"), list):
            apis = data.get("proxies") or []
        elif data.get("name"):
            apis = [data]
    for api in apis:
        if isinstance(api, str):
            api = {"name": api}
        if not isinstance(api, dict):
            continue
        name = str(api.get("name") or "apigee-proxy")
        entities.append(_entity("System", name, f"Apigee proxy {name}", f"gateway/apigee/proxy/{name}"))
        entities[-1]["properties"] = {"systemKind": "ApiProxy", "gatewayKind": "apigee"}
        chunks.append(_chunk(f"Apigee proxy: {name}", f"gateway/apigee/proxy/{name}", name))
        basepaths = api.get("basepaths") or api.get("basePaths") or ["/"]
        methods = api.get("methods") or ["GET"]
        upstream = str(
            api.get("x-kf-system") or api.get("upstream_system") or default_upstream or ""
        ).strip() or "Apigee Gateway"
        api_ver = str(api.get("x-kf-api-version") or api.get("apiVersion") or "default").strip()
        for bp in basepaths:
            for m in methods:
                op = f"{name}:{str(m).upper()} {bp}"
                entities.append(
                    _ep(
                        op,
                        str(m),
                        str(bp),
                        f"Apigee basepath {bp}",
                        f"gateway/apigee/proxy/{name}",
                        system_name=upstream,
                        api_version=api_ver,
                    )
                )
                chunks.append(_chunk(f"{m} {bp} proxy={name}", f"gateway/apigee/proxy/{name}", op))
                rels.append({"predicate": "exposes", "from_name": "Apigee Gateway", "to_name": op})
    if len(entities) <= 1:
        return base
    return {
        "entities": entities,
        "chunks": chunks,
        "rels": rels,
        "plugin_id": "lane3_apigee_gateway",
        "source": "apigee_gateway",
    }


def parse_drools_rules(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """Drools .drl (or text export) -> Rule + BusinessProcess entities."""
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    entities: list[dict[str, Any]] = [
        _sys("Drools Rule Engine", "RuleEngine", "Drools rule source", "rules/drools/system")
    ]
    chunks = [_chunk("Drools rule source", "rules/drools/system", "Drools Rule Engine")]
    for m in re.finditer(r'(?im)^\s*rule\s+"([^"]+)"', text):
        name = m.group(1).strip()
        entities.append(_entity("Rule", name, m.group(0), f"rules/drools/{name}"))
        chunks.append(_chunk(m.group(0), f"rules/drools/{name}", name))
    for m in re.finditer(r'(?im)^\s*(?:agenda-group|ruleflow-group)\s+"([^"]+)"', text):
        pname = m.group(1).strip()
        entities.append(_entity("BusinessProcess", pname, m.group(0), f"rules/drools/process/{pname}"))
        chunks.append(_chunk(m.group(0), f"rules/drools/process/{pname}", pname))
    if len(entities) == 1:
        bpm = parse_bpm_rules(file_path=file_path, raw_text=text)
        bpm["plugin_id"] = "lane3_drools_rules"
        bpm["source"] = "drools_rules"
        return bpm
    return {
        "entities": entities,
        "chunks": chunks,
        "rels": [],
        "plugin_id": "lane3_drools_rules",
        "source": "drools_rules",
    }


def parse_security_matrix(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    """RBAC/ABAC/Security matrix export -> Actor, Rule, Control, ApiEndpoint."""
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    entities: list[dict[str, Any]] = [
        _sys("Security Matrix", "SecurityPolicy", "Authorization matrix source", "security/matrix/system")
    ]
    chunks = [_chunk("Authorization matrix source", "security/matrix/system", "Security Matrix")]
    warnings: list[dict[str, str]] = []

    # CSV RBAC matrix: role,permission,resource,action,control_id
    first = (text.splitlines() or [""])[0].lower()
    if path.suffix.lower() in {".csv", ".tsv"} or (
        text.strip() and not text.strip().startswith(("{", "[")) and "role" in first
    ):
        dialect = csv.excel_tab if "\t" in first else csv.excel
        try:
            rows = list(csv.DictReader(io.StringIO(text), dialect=dialect))
        except Exception as exc:
            rows = []
            warnings.append({"title": "rbac_csv_parse", "detail": str(exc)[:400]})
        seen_roles: set[str] = set()
        seen_ctrl: set[str] = set()
        seen_perm: set[str] = set()
        for row in rows:
            lower = {str(k).lower().strip(): ("" if v is None else str(v).strip()) for k, v in row.items() if k}
            role = lower.get("role") or lower.get("actor") or ""
            ctrl = lower.get("control_id") or lower.get("control") or ""
            resource = lower.get("resource") or ""
            perm = lower.get("permission") or ""
            action = lower.get("action") or perm or ""
            if role and role not in seen_roles:
                seen_roles.add(role)
                entities.append(_entity("Actor", role, f"Role {role}", f"security/role/{role}"))
                chunks.append(_chunk(f"role={role}", f"security/role/{role}", role))
            if perm and perm not in seen_perm:
                seen_perm.add(perm)
                entities.append(_entity("Permission", perm, f"Permission {perm}", f"security/permission/{perm}"))
                chunks.append(_chunk(f"permission={perm}", f"security/permission/{perm}", perm))
            if ctrl and ctrl not in seen_ctrl:
                seen_ctrl.add(ctrl)
                entities.append(_entity("Control", ctrl, f"Control {ctrl}", f"security/control/{ctrl}"))
                chunks.append(_chunk(f"control={ctrl}", f"security/control/{ctrl}", ctrl))
            if role and resource and action:
                cname = f"{role}:{action}:{resource}"
                entities.append(
                    _entity("Control", cname, f"{role} can {action} {resource}", f"security/matrix/{cname}")
                )
        return {
            "entities": entities,
            "chunks": chunks,
            "rels": [],
            "plugin_id": "lane3_security_matrix",
            "source": "security_matrix",
            "quality": {"warnings": warnings} if warnings else {},
        }

    data: Any = {}
    if text.strip().startswith(("{", "[")):
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            data = {}
    if isinstance(data, list):
        data = {"entries": data}
    roles = data.get("roles") if isinstance(data, dict) else []
    users = data.get("users") if isinstance(data, dict) else []
    policies = data.get("policies") if isinstance(data, dict) else []
    entries = data.get("entries") if isinstance(data, dict) else []
    for role in roles or []:
        if not isinstance(role, dict):
            continue
        rname = str(role.get("name") or role.get("id") or "role")
        entities.append(_entity("Actor", f"Role:{rname}", f"Role {rname}", f"security/role/{rname}"))
        chunks.append(_chunk(f"role={rname}", f"security/role/{rname}", f"Role:{rname}"))
        for perm in role.get("permissions") or []:
            if not isinstance(perm, dict):
                continue
            resource = str(perm.get("resource") or perm.get("path") or "/")
            action = str(perm.get("action") or perm.get("method") or "read").upper()
            cname = f"{rname}:{action}:{resource}"
            entities.append(_entity("Control", cname, f"{rname} can {action} {resource}", f"security/control/{cname}"))
            chunks.append(_chunk(f"{rname} {action} {resource}", f"security/control/{cname}", cname))
            if resource.startswith("/"):
                ep = f"{action} {resource}"
                entities.append(
                    _ep(ep, action, resource, f"From RBAC matrix role={rname}", f"security/endpoint/{ep}", system_name="Security Matrix")
                )
                chunks.append(_chunk(f"endpoint {ep}", f"security/endpoint/{ep}", ep))
    for user in users or []:
        if not isinstance(user, dict):
            continue
        uname = str(user.get("name") or user.get("id") or user.get("email") or "user")
        entities.append(_entity("Actor", f"User:{uname}", f"User {uname}", f"security/user/{uname}"))
        chunks.append(_chunk(f"user={uname}", f"security/user/{uname}", f"User:{uname}"))
    for pol in policies or []:
        if not isinstance(pol, dict):
            continue
        pname = str(pol.get("name") or pol.get("id") or "policy")
        body = str(pol.get("expression") or pol.get("condition") or pol.get("description") or pname)
        entities.append(_entity("Rule", f"Policy:{pname}", body, f"security/policy/{pname}"))
        chunks.append(_chunk(body, f"security/policy/{pname}", f"Policy:{pname}"))
    for i, row in enumerate(entries or []):
        if not isinstance(row, dict):
            continue
        subj = str(row.get("subject") or row.get("role") or row.get("actor") or f"subject-{i+1}")
        obj = str(row.get("resource") or row.get("object") or "/")
        action = str(row.get("action") or row.get("permission") or "read").upper()
        rname = f"Matrix:{subj}:{action}:{obj}"
        entities.append(_entity("Control", rname, f"{subj} {action} {obj}", f"security/matrix/{rname}"))
        chunks.append(_chunk(f"{subj} {action} {obj}", f"security/matrix/{rname}", rname))
    return {
        "entities": entities,
        "chunks": chunks,
        "rels": [],
        "plugin_id": "lane3_security_matrix",
        "source": "security_matrix",
    }


def parse_rbac_matrix(file_path: str | None = None, raw_text: str | None = None) -> dict[str, Any]:
    draft = parse_security_matrix(file_path=file_path, raw_text=raw_text)
    draft["plugin_id"] = "lane3_rbac_matrix"
    draft["source"] = "rbac_matrix"
    return draft


def parse_lane3(
    file_path: str | None = None,
    raw_text: str | None = None,
    source_hint: str | None = None,
) -> dict[str, Any]:
    path = Path(file_path or "")
    # Structure-first for Temenos-style API operation spreadsheets
    if path.suffix.lower() in {".xlsx", ".xlsm"} or (
        raw_text and re.search(r"(?i)operation\s*id.*method|method.*operation\s*id", raw_text[:500] or "")
    ):
        try:
            from kf_ingest.schema_intent import draft_from_structure

            structured = draft_from_structure(
                file_path=str(path) if path.is_file() else None,
                raw_text=raw_text if not path.is_file() else None,
                prefix="l3",
            )
            eps = [e for e in (structured.get("entities") or []) if e.get("type") == "ApiEndpoint"]
            if eps:
                return {
                    "entities": [
                        e
                        for e in structured["entities"]
                        if e.get("type") in L3_ENTITY_TYPES
                    ],
                    "chunks": structured.get("chunks") or [],
                    "rels": [],
                    "plugin_id": "lane3_structure_api",
                    "source": "api_catalog",
                    "quality": {
                        **(structured.get("quality") or {}),
                        "structure_first": True,
                    },
                    "_structure": structured.get("_structure"),
                }
        except Exception:
            pass
    source = detect_source(file_path, raw_text, hint=source_hint)
    if source == "quarantine":
        # Status / Factsheet / GraphDB Inputs — candidates only via structure classify
        try:
            from kf_ingest.schema_intent import draft_from_structure

            draft = draft_from_structure(file_path=file_path, raw_text=raw_text, prefix="l3q")
            ents = [
                e
                for e in (draft.get("entities") or [])
                if e.get("type") in {"ExtractCandidate", "RequirementCandidate", "BankConcept"}
            ]
            return {
                "entities": ents,
                "chunks": draft.get("chunks") or [],
                "rels": [],
                "plugin_id": "lane3_quarantine",
                "source": "quarantine",
                "quality": {
                    **(draft.get("quality") or {}),
                    "quarantine": True,
                    "structure_first": True,
                    "families": ["quarantine"],
                },
                "_structure": draft.get("_structure"),
            }
        except Exception:
            return {
                "entities": [],
                "chunks": [],
                "rels": [],
                "plugin_id": "lane3_quarantine",
                "source": "quarantine",
                "quality": {"quarantine": True, "skip_reason": "quarantine_no_parse"},
            }
    if source == "api_catalog":
        return parse_api_catalog(file_path=file_path, raw_text=raw_text)
    if source == "structured":
        return parse_structured_extract(file_path=file_path, raw_text=raw_text)
    if source == "bpm_rules":
        return parse_bpm_rules(file_path=file_path, raw_text=raw_text)
    if source == "kong_gateway":
        return parse_kong_gateway(file_path=file_path, raw_text=raw_text)
    if source == "apigee_gateway":
        return parse_apigee_gateway(file_path=file_path, raw_text=raw_text)
    if source == "drools_rules":
        return parse_drools_rules(file_path=file_path, raw_text=raw_text)
    if source == "rbac_matrix":
        return parse_rbac_matrix(file_path=file_path, raw_text=raw_text)
    if source == "security_matrix":
        return parse_security_matrix(file_path=file_path, raw_text=raw_text)
    draft = parse_openapi(file_path=file_path, raw_text=raw_text)
    draft["plugin_id"] = "lane3_openapi"
    draft["source"] = "openapi"
    return draft
