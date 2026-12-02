"""Lane 3 — BPMN 2.0 / Camunda XML → BusinessProcess + tasks (deterministic)."""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

# BPMN 2.0 + common Camunda prefixes
_NS = {
    "bpmn": "http://www.omg.org/spec/BPMN/20100524/MODEL",
    "bpmndi": "http://www.omg.org/spec/BPMN/20100524/DI",
    "camunda": "http://camunda.org/schema/1.0/bpmn",
}


def looks_like_bpmn(text: str) -> bool:
    t = (text or "").lstrip()
    if not t.startswith("<"):
        return False
    low = t[:2000].lower()
    return "definitions" in low and ("bpmn" in low or "process" in low)


def _local(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[-1]
    return tag


def _attr(el: ET.Element, *names: str) -> str:
    for n in names:
        v = el.get(n)
        if v:
            return v
        # namespaced camunda: attrs sometimes appear as {ns}name
        for k, val in el.attrib.items():
            if _local(k) == n and val:
                return val
    return ""


def parse_bpmn_xml(
    file_path: str | None = None,
    raw_text: str | None = None,
) -> dict[str, Any]:
    """
    Deterministic BPMN/Camunda extract:
      System (Camunda / BPMN Engine)
      BusinessProcess per bpmn:process
      optional Actor / Rule from userTask / serviceTask / businessRuleTask
    """
    path = Path(file_path or "")
    text = raw_text or ""
    if path.is_file() and not text:
        text = path.read_text(encoding="utf-8", errors="replace")
    if not text.strip():
        return {
            "entities": [],
            "chunks": [],
            "rels": [],
            "plugin_id": "lane3_bpmn",
            "source": "bpm_rules",
            "quality": {"empty_bpmn": True},
        }

    try:
        root = ET.fromstring(text)
    except ET.ParseError:
        return {
            "entities": [],
            "chunks": [],
            "rels": [],
            "plugin_id": "lane3_bpmn",
            "source": "bpm_rules",
            "quality": {"invalid_bpmn_xml": True},
        }

    entities: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    rels: list[dict[str, Any]] = []

    engine = "Camunda BPM" if "camunda" in text.lower() else "BPMN Engine"
    entities.append(
        {
            "type": "System",
            "name": engine,
            "properties": {"systemKind": "BPM"},
            "ieMethod": "rules",
            "ieConfidence": 1.0,
            "sectionPath": "bpmn/definitions",
            "interestBlockText": f"{engine} BPMN model {path.name or 'inline'}",
        }
    )
    chunks.append(
        {
            "text": f"BPMN definitions from {path.name or 'inline'}",
            "section_path": "bpmn/definitions",
            "entity_name": engine,
        }
    )

    processes = [e for e in root.iter() if _local(e.tag) == "process"]
    task_kinds = {
        "userTask": "Actor",
        "serviceTask": "BusinessProcess",
        "businessRuleTask": "Rule",
        "scriptTask": "BusinessProcess",
        "callActivity": "BusinessProcess",
        "subProcess": "BusinessProcess",
    }

    for proc in processes:
        pname = _attr(proc, "name", "id") or "UnnamedProcess"
        pid = _attr(proc, "id") or pname
        entities.append(
            {
                "type": "BusinessProcess",
                "name": pname,
                "properties": {"bpmnElementType": "process", "bpmnId": pid},
                "ieMethod": "rules",
                "ieConfidence": 1.0,
                "sectionPath": f"bpmn/process/{pid}",
                "interestBlockText": f"BPMN process {pname} ({pid})",
            }
        )
        chunks.append(
            {
                "text": f"BPMN process {pname} id={pid}",
                "section_path": f"bpmn/process/{pid}",
                "entity_name": pname,
            }
        )
        rels.append({"predicate": "partOf", "from_name": pname, "to_name": engine})

        for child in proc.iter():
            kind = _local(child.tag)
            if kind not in task_kinds:
                continue
            tname = _attr(child, "name", "id")
            if not tname:
                continue
            tid = _attr(child, "id") or tname
            etype = task_kinds[kind]
            # Keep service/script tasks as nested process steps (same type) with distinct names
            step_name = tname if etype != "BusinessProcess" or tname != pname else f"{pname}/{tname}"
            props = {
                "bpmnElementType": kind,
                "bpmnId": tid,
                "parentProcess": pname,
            }
            topic = _attr(child, "topic", "class", "delegateExpression", "expression")
            if topic:
                props["implementationHint"] = topic[:200]
            # Optional API binding: documentation / camunda:property apiPath=METHOD /path
            api_hint = ""
            for doc in child.iter():
                if _local(doc.tag) in {"documentation", "text"} and (doc.text or "").strip():
                    api_hint = (doc.text or "").strip()
                    break
            for prop in child.iter():
                if _local(prop.tag) == "property":
                    prop_name = _attr(prop, "name")
                    pval = _attr(prop, "value") or (prop.text or "").strip()
                    if prop_name in {"apiPath", "api", "endpoint"} and pval:
                        api_hint = pval
                        props["apiPath"] = pval[:200]
            entities.append(
                {
                    "type": etype,
                    "name": step_name,
                    "properties": props,
                    "ieMethod": "rules",
                    "ieConfidence": 0.95,
                    "sectionPath": f"bpmn/process/{pid}/{kind}/{tid}",
                    "interestBlockText": f"BPMN {kind} {tname} in {pname}"
                    + (f" impl={topic[:80]}" if topic else "")
                    + (f" api={api_hint[:80]}" if api_hint else ""),
                }
            )
            chunks.append(
                {
                    "text": f"{kind}: {tname} in process {pname}"
                    + (f" api={api_hint}" if api_hint else ""),
                    "section_path": f"bpmn/process/{pid}/{kind}/{tid}",
                    "entity_name": step_name,
                }
            )
            if etype != "BusinessProcess" or step_name != pname:
                rels.append({"predicate": "partOf", "from_name": step_name, "to_name": pname})
            # Process/step orchestrates an API when documented (Lane 3 BPM → ApiEndpoint join)
            m = re.match(
                r"(?i)\s*(GET|POST|PUT|PATCH|DELETE)\s+(\S+)",
                api_hint or "",
            )
            if m:
                method, apath = m.group(1).upper(), m.group(2)
                sys_name = "payment-service"
                # Prefer x-kf-system on definitions root if present
                for el in root.iter():
                    if _local(el.tag) == "definitions":
                        # custom attr may appear without ns
                        for k, v in el.attrib.items():
                            if _local(k) in {"system", "x-kf-system"} and v:
                                sys_name = v.strip()
                        break
                ep_name = f"{method} {apath}"
                if not any(
                    e.get("type") == "ApiEndpoint" and e.get("name") == ep_name for e in entities
                ):
                    entities.append(
                        {
                            "type": "ApiEndpoint",
                            "name": ep_name,
                            "properties": {
                                "method": method,
                                "path": apath,
                                "systemName": sys_name,
                                "apiVersion": "default",
                                "protocol": "REST",
                            },
                            "ieMethod": "rules",
                            "ieConfidence": 0.9,
                            "sectionPath": f"bpmn/process/{pid}/{kind}/{tid}/api",
                            "interestBlockText": f"BPMN invokes {method} {apath}",
                        }
                    )
                rels.append(
                    {
                        "predicate": "orchestrates",
                        "from_name": step_name,
                        "to_name": ep_name,
                    }
                )
                rels.append(
                    {
                        "predicate": "orchestrates",
                        "from_name": pname,
                        "to_name": ep_name,
                    }
                )

    # Sequence flows as lexical evidence only (no inventing new edge types)
    flows = [e for e in root.iter() if _local(e.tag) == "sequenceFlow"]
    if flows:
        chunks.append(
            {
                "text": f"BPMN sequenceFlows={len(flows)}",
                "section_path": "bpmn/flows",
                "entity_name": engine,
            }
        )

    return {
        "entities": entities,
        "chunks": chunks,
        "rels": rels,
        "plugin_id": "lane3_bpmn",
        "source": "bpm_rules",
        "quality": {
            "bpmn_processes": len(processes),
            "bpmn_flows": len(flows),
            "camunda": "camunda" in text.lower(),
        },
    }


def enrich_bpm_text_heuristics(draft: dict[str, Any], text: str) -> dict[str, Any]:
    """Legacy process=/workflow= lines for non-XML BPM exports."""
    entities = list(draft.get("entities") or [])
    chunks = list(draft.get("chunks") or [])
    for m in re.finditer(r"(?i)(?:process|workflow)\s*[=:]\s*([^\n,;]{3,80})", text or ""):
        name = m.group(1).strip()
        if any(e.get("name") == name for e in entities):
            continue
        entities.append(
            {
                "type": "BusinessProcess",
                "name": name,
                "properties": {},
                "ieMethod": "rules",
                "ieConfidence": 0.85,
                "sectionPath": f"bpm/{name}",
                "interestBlockText": m.group(0)[:2000],
            }
        )
        chunks.append({"text": m.group(0)[:2000], "section_path": f"bpm/{name}", "entity_name": name})
    out = dict(draft)
    out["entities"] = entities
    out["chunks"] = chunks
    return out
