# TIA KF Analyse a change — results left on server

## KF-V2-3
- **analysis_id:** `tia-98a2b4603b3a`
- **status:** partial
- **base → head:** `481c2d29a3c1` → `f1f9ab717194`
- **change_type:** test_only
- **findings:** {'message': 'Test-only change; no production components affected within the analysed scope.', 'findings': 0, 'by_severity': {'low': 0, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {}}

Comment excerpt:
```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`KF-V2-3` 481c2d2 -> f1f9ab7 - change type: **test_only**



Test-only change; no production components affected within the analysed scope.

**Test pyramid: 0 to run, 0 to write**


**Architecture (evidence scope)**

```mermaid
flowchart LR
  S0["KF-V2-3"]:::changed
  S1["KF-V6-fixed"]
  S0 -.->|CONSUMES_API| S1
  S1 -.->|CONSUMES_API| S0
  classDef changed stroke-width:2px
```
_Diagram summarises evidence edges among services in this analysis; not a full landscape map._


**Coverage:** 6 repo(s) analysed; 2/1524 external calls identified (0%).

**What we could not fully check**
- 1522 outbound call site(s)/contract interaction(s) could not be resolved to a provider.
- 13658 intra-repository call candidate(s) matched more than one function; they are linked as inferred CALLS (INF-CALL-AMBIGUOUS), not as confirmed edges.
- 61 call(s) have no declared receiver type and name a function shared by more than 8 functions of the repository: they are not linked (they would link to all of them), so impact through them is not followed.
- Files in unsupported languages were not analysed.
- 28 declared route(s) could not be resolved to a
```

## KF-V6-fixed
- **analysis_id:** `tia-68a585e10a2a`
- **status:** partial
- **base → head:** `d6231be517e6` → `7b181c309420`
- **change_type:** api_change
- **findings:** {'findings': 41, 'by_severity': {'low': 41, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {'inferred': 15, 'source_confirmed': 26}}

Comment excerpt:
```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`KF-V6-fixed` d6231be -> 7b181c3 - change type: **api_change**

**41 finding(s)** - 41 low

**Test pyramid: 10 to run, 118 to write, 7 to confirm first (API 5/29; Unit 1/53; Contract 0/1; Integration and data 4/35: run/write)**

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `GET /security/report` | KF-V6-fixed | BREAKING | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `POST /jobs` | KF-V6-fixed | behaviour change (inferred) | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `POST /jobs/upload` | KF-V6-fixed | behaviour change (inferred) | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `main` - no analysed AP
```

## KFabric-Ingestion-V2@8080
- **analysis_id:** `tia-127799e8988a`
- **status:** partial
- **base → head:** `bb64b263652a` → `254de0a73ddc`
- **change_type:** api_change
- **findings:** {'findings': 163, 'by_severity': {'low': 161, 'high': 2, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 2, 'by_evidence_status': {'inferred': 137, 'source_confirmed': 26}}

Comment excerpt:
```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`KFabric-Ingestion-V2` bb64b26 -> 254de0a - change type: **api_change**

**163 finding(s), 2 need attention** - 2 high / 161 low

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `DELETE /jobs/{job_id}` | KFabric-Ingestion-V2 | BREAKING | none found |
| `GET /domains` | KFabric-Ingestion-V2 | BREAKING | none found |
| `POST /jobs` | KFabric-Ingestion-V2 | BREAKING | none found |
| `POST /jobs/upload` | KFabric-Ingestion-V2 | BREAKING | none found |
| `GET /` | KFabric-Ingestion-V2 | behaviour change | none found |
| `GET /jobs/{job_id}` | KFabric-Ingestion-V2 | behaviour change | none found |
| `POST /jobs/{job_id}/resume` | KFabric-Ingestion-V2 | behaviour change (inferred) | `test_cross_encoder_sees_block_query_and_returns_raw_logits`, `test_weaviate_document_context_query_is_customer_tenant_domain_and_product_line_scoped`, `test_customer_domain_ontology_reaches_ie_from_active_v3` ... |
| `list_domains` - no analysed API endpoint | ingestion-portal | BREAKING | none found |
| `stop_job` - no analysed API endpoint | ingestion-portal | BREAKING 
```
