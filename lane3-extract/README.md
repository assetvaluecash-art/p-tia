# Lane 3 extract (KF systems / APIs)

Snapshot from Knowledge Fabric V3-final `services/kf_ingest` — **Lane 3** (`lane3_systems`) parsers only.

Source: `Knowledge-Fabric-Release-3/V3-final/Knowledge Fabric/services/kf_ingest/`

## Entry points

| File | Role |
|------|------|
| `lane3_plugin.py` | `parse_lane3()` dispatcher (OpenAPI/Swagger + catalogs + gateways + matrices) |
| `lane3_bpmn.py` | BPMN / bpm_rules parsing |
| `openapi_plugin.py` | OpenAPI / Swagger → ApiEndpoint entities |
| `oas_fetch.py` | Optional live OpenAPI fetch |
| `text_extract.py` | XLSX helpers used by catalogs |
| `schema_intent.py` / `structure_extract.py` | Structure-first API tables / quarantine |
| `extract_packs.py` | Quarantine document detection |
| `extract_schema.py` | System-extract validation |
| `cia_rels.py` | Declared relationship helpers |
| `kf-lane3.yaml` | `lane3:` config slice from `config/kf.yaml` |

Imports still use `kf_ingest.*` as in upstream. Pipeline wrapper in KF is `run_lane3_openapi()` in `pipeline.py` (not copied).

## Sources / plugins

openapi · api_catalog · structured · bpm_rules · kong_gateway · apigee_gateway · drools_rules · rbac_matrix · security_matrix
