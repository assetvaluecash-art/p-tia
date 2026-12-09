# TIA full walkthrough — `http://192.168.68.17:9080`

Started: 2026-12-08T11:14:56.669789+00:00
Finished: 2026-12-08T11:16:46.455566+00:00

## 1. Ingest repositories

- **KBFabricIngestion** (remote) scan=partial revs=1 commit=`15654e5d9d19`
- **KF-V2-3** (upload) scan=ok revs=2 commit=`f596c5268c59`
- **KF-V6-fixed** (upload) scan=ok revs=2 commit=`c6abafd07dd6`
- **QiBa-Frontend-React** (upload) scan=ok revs=2 commit=`c974771cdb8f`
- **QiBa-Frontend-React-ADO** (remote) scan=ok revs=2 commit=`5b19354f7bfc`

## 2. Code graph / Ask the graph

- KBFabricIngestion: functions=1533 endpoints=44 tests=103 files_failed=3
- KF-V2-3: functions=1778 endpoints=54 tests=631 files_failed=0
- KF-V6-fixed: functions=1824 endpoints=54 tests=631 files_failed=0
- QiBa-Frontend-React: functions=1987 endpoints=0 tests=0 files_failed=0
- QiBa-Frontend-React-ADO: functions=3846 endpoints=0 tests=0 files_failed=0

Ask samples:
- `KF-V6-fixed|consumers|CustomerRepository.get_by_customer_id` → status=ok summary={'consumers': 20, 'entry_points': 1, 'services': 0, 'tests': 0}
- `KF-V6-fixed|dependencies|GET /security/report/v2` → status=ok summary={'dependencies': 17, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `KF-V6-fixed|dependencies|GET /security/report` → status=not_found summary=None
- `KF-V6-fixed|tests|IndustryConfigLoader.load` → status=ok summary={'tests': 0, 'direct': 0, 'through_callers': 0}
- `KF-V6-fixed|covers|test_get_by_customer_id_returns_context` → status=ok summary={'attached_to': 0, 'also_exercises': 0, 'entry_points': 0, 'services': 0}
- `KF-V2-3|dependencies|POST /jobs` → status=ok summary={'dependencies': 20, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `KF-V2-3|dependencies|GET /security/report/v2` → status=ok summary={'dependencies': 17, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `KF-V2-3|consumers|get_job_client` → status=ok summary={'consumers': 20, 'entry_points': 5, 'services': 0, 'tests': 0}
- `QiBa-Frontend-React|dependencies|getUsers` → status=ok summary={'dependencies': 6, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `QiBa-Frontend-React-ADO|dependencies|App` → status=ok summary={'dependencies': 0, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `KBFabricIngestion|dependencies|GET /security/report` → status=ok summary={'dependencies': 17, 'endpoints_of_other_services': 0, 'services': 0, 'data': 0, 'topics': 0}
- `KBFabricIngestion|consumers|EmbeddingsClient.encode` → status=ok summary={'consumers': 20, 'entry_points': 0, 'services': 0, 'tests': 0}

## Pull requests
- total=0

## 3–4. Analyse a change + reports

### QiBa-Frontend-React
- **analysis_id:** `tia-985827aa640f`
- **status:** complete_with_gaps
- **change_type:** implementation_change
- **base → head:** `5e6f68d32e2e` → `c974771cdb8f`
- **findings:** {'findings': 3, 'by_severity': {'low': 3, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {'source_confirmed': 3}}

```
<!-- tia-analysis -->
### TIA impact analysis - `complete_with_gaps`

`QiBa-Frontend-React` 5e6f68d -> c974771 - change type: **implementation_change**

**3 finding(s)** - 3 low

**Test pyramid: 0 to run, 3 to write (Unit 0/1; Contract 0/1; Integration and data 0/1: run/write)**

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `Users` - no analysed API endpoint | QiBa-Frontend-React | behaviour change | none found |


**Architecture (evidence scope)**

```mermaid
flowchart LR
  S0["QiBa-Frontend-React"]:::changed
  classDef changed stroke-width:2px
```
_Diagram summarises evidence edges among services in this analysis; not a full landscape map._


_3 lower-priority finding(s) collapsed; see the full report._

**Contract changes**
- non-breaking: getUsers now calls GET /workspace/members/v2, which no analysed service provides

**Coverage:** 5 repo(s) analysed; 2/1524 external calls identified (0%).

**What we could not fully check**
- 1522 outbound call site(s)/contract interaction(s) could not be resolved to a provider.
- 13658 intra-repository call candidate(s) matched more than one function; they are linked as inferred CALLS (INF-CALL-AMBIGUOUS), not as confirmed edges.
- 61 call(s) have no declared receiver type and name a function shared by more than 8 functions of the repository: they are not 
```

### KF-V6-fixed
- **analysis_id:** `tia-7d95d1478f76`
- **status:** partial
- **change_type:** api_change
- **base → head:** `62409c9c2766` → `c6abafd07dd6`
- **findings:** {'findings': 41, 'by_severity': {'low': 41, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {'inferred': 15, 'source_confirmed': 26}}

```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`KF-V6-fixed` 62409c9 -> c6abafd - change type: **api_change**

**41 finding(s)** - 41 low

**Test pyramid: 10 to run, 118 to write, 7 to confirm first (API 5/29; Unit 1/53; Contract 0/1; Integration and data 4/35: run/write)**

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `GET /security/report` | KF-V6-fixed | BREAKING | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `POST /jobs` | KF-V6-fixed | behaviour change (inferred) | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `POST /jobs/upload` | KF-V6-fixed | behaviour change (inferred) | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |
| `main` - no analysed API endpoint | KF-V6-fixed | behaviour change (inferred) | none found |
| `step_extract_for_types` - no analysed API endpoint | KF-V6-fixed | behaviour change | `test_classification_parse_and_validation
```

### KF-V2-3
- **analysis_id:** `tia-433c05f13896`
- **status:** partial
- **change_type:** api_change
- **base → head:** `c0ca39fbcf2f` → `f596c5268c59`
- **findings:** {'message': 'No downstream impact was identified within the analysed scope (see coverage and unknowns); this is not proof that no impact exists.', 'findings': 0, 'by_severity': {'low': 0, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {}}

```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`KF-V2-3` c0ca39f -> f596c52 - change type: **api_change**



No downstream impact was identified within the analysed scope (see coverage and unknowns); this is not proof that no impact exists.

**Test pyramid: 1 to run, 2 to write (API 1/0; Unit 0/1; Contract 0/1: run/write)**

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `GET /security/report` | KF-V2-3 | BREAKING | `test_get_current_customer_ontology_returns_platform_not_found`, `test_get_current_customer_ontology_returns_system_created_v1`, `test_get_customer_ontology_history_returns_newest_first` ... |


<details><summary>Recommended tests</summary>

- `test_get_current_customer_ontology_returns_platform_not_found` (KF-V2-3) - tests GET /security/report (test-naming)
- `test_get_current_customer_ontology_returns_system_created_v1` (KF-V2-3) - tests GET /security/report (test-naming)
- `test_get_customer_ontology_history_returns_newest_first` (KF-V2-3) - tests GET /security/report (test-naming)
- `test_get_customer_ontology_history_returns_not_found_when_no_versions` (KF-V2-3) - tests GET /security/report (test-naming)
- `test_get_customer_ontology_history_returns_single_system_created_v1` (KF-V2-3) - tests GET /security/report (test-naming)

_Tests not listed are not shown to be saf
```

### QiBa-Frontend-React-ADO
- **analysis_id:** `tia-a8385af7541b`
- **status:** complete_with_gaps
- **change_type:** config_or_file_change
- **base → head:** `5b19354f7bfc` → `f9adc8447de2`
- **findings:** {'findings': 23, 'by_severity': {'low': 23, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0}, 'material_findings': 0, 'by_evidence_status': {'source_confirmed': 23}}

```
<!-- tia-analysis -->
### TIA impact analysis - `complete_with_gaps`

`QiBa-Frontend-React-ADO` 5b19354 -> f9adc84 - change type: **config_or_file_change**

**23 finding(s)** - 23 low

**Test pyramid: 0 to run, 1431 to write (Unit 0/1207; Contract 0/107; Integration and data 0/117: run/write)**

**What to test** (entry points this change reaches)

| Entry point | Service | Change effect | Tests found |
|---|---|---|---|
| `Navbar` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `Login` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `AllPromptsSearch` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `EditableTagCards` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `FilterChips` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `FilterDropdowns` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `DeletePromptModal` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `SavePromptModal` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `PromptSideBar` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `saveDetails` - no analysed API 
```

## 5. Tester views

- **shared_components:** ok keys=['graph_version', 'shared_components', 'rule_gaps', 'withheld', 'basis']
- **coverage:** ok keys=['entry_points', 'unmatched_written_tests', 'summary', 'basis']
- **automation_api:** ok keys=['endpoints', 'summary']
- **automation_ui:** ok keys=['pages', 'summary']
- **flows:** ok keys=['flows', 'design', 'text']
- **check_test_case:** ok keys=['test_case', 'matched', 'note']

## 5a. Releases / environments / incidents

- **releases_before:** ok
- **environments:** ok
- **incidents:** ok
- **create_release:** ok
- **compare:** ok

## 5b. Insights

- `/api/v1/trends?group=application&period=month`: ok keys=['group', 'period', 'rows', 'note']
- `/api/v1/calibration` (rule precision): ok judged_findings=0 keys=['by', 'judged_findings', 'minimum_sample', 'note']
- Note: KF bridge links/gaps return 404 while bridge is off (expected).

## 5c. Knowledge Fabric

- state=off enabled=False neo4j=False
- **links:** GET /api/v1/kf/links failed after retries: HTTP Error 404: Not Found
- **gaps:** GET /api/v1/kf/gaps failed after retries: HTTP Error 404: Not Found
- **ontology:** ok

## 6. Configuration

- **runtime:** ok
  `{"allow_local_paths": true, "allowed_git_hosts": [], "auth": "none (development mode)"}`
- **tenant:** ok
- **versions:** ok

## 7. Administration

- `/api/v1/admin/users`: ok
- `/api/v1/admin/tokens`: ok
- `/api/v1/admin/repo-access`: ok
- `/api/v1/admin/idps`: ok
- `/api/v1/scans`: ok