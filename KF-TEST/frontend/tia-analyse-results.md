# TIA Analyse a change — results left on server

Open TIA at http://127.0.0.1:9080 → section **4. Change Impact Report** (or past analyses) using these IDs.

## QiBa-Frontend-React
- **analysis_id:** `tia-fca7dd8a1d94`
- **status:** partial
- **base → head:** `e6adfb04de51` → `db4d9deee6be`
- **change_type:** implementation_change
- **findings:** 3 ({'low': 3, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0})
- **UI inputs used:**
  - Repository: `QiBa-Frontend-React`
  - Changed: `main`
  - Original: `main~1`
  - PR / Token: empty

Comment excerpt:
```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

`QiBa-Frontend-React` e6adfb0 -> db4d9de - change type: **implementation_change**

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

**Coverage:** 6 repo(s) analysed; 2/1521 external calls identified (0%).

**What we could not fully check**
- 1519 outbound call site(s)/contract interaction(s) could not be resolved to a provider.
- 13599 intra-repository call candidate(s) matched more than one function; they are linked as inferred CALLS (INF-CALL-AMBIGUOUS), not as confirmed edges.
- 61 call(s) have no declared receiver type and name a function shared by more than 8 functions of the repository: they are not linked (they would link to all of them), so impact through them is not followed.
- Files in unsupported languag
```

## QiBa-Frontend-React-ADO
- **analysis_id:** `tia-90e93ead0908`
- **status:** partial
- **base → head:** `5b19354f7bfc` → `f9adc8447de2`
- **change_type:** config_or_file_change
- **findings:** 23 ({'low': 23, 'high': 0, 'medium': 0, 'unknown': 0, 'critical': 0})
- **UI inputs used:**
  - Repository: `QiBa-Frontend-React-ADO`
  - Head: `hotfix/urlChange`
  - Base: `main`
  - PR / Token: empty

Comment excerpt:
```
<!-- tia-analysis -->
### TIA impact analysis - `partial`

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
| `saveDetails` - no analysed API endpoint | QiBa-Frontend-React-ADO | behaviour change | none found |
| `createAsyncThunk(promptsManager/createO
```
