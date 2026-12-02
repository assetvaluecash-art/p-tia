# Chat retriever for the TIA code graph

Status: plan only, nothing built yet. Written 2026-12-02.
Scope: everything lives in this folder (`chat-retriever/`). No file under `tia/` changes.

## Goal

Let a user ask about the code in their own words ("who uses the job client?", "what breaks if I change job scheduling?") and get the top 3 to 5 answers from the TIA graph, each with its evidence and the reason it ranked where it did.

## Why this is needed (checked on the live POC, graph `g-88c1f8675c706625`)

- `component=get_job_client` answers `ok`: 24 consumers, 8 entry points, 1 test.
- `component=job client` answers `not_found`. `find()` in `tia/graphquery.py` matches by equality only ("Never a fuzzy match").
- The intent is a dropdown of four fixed values (`consumers`, `dependencies`, `tests`, `covers`), not read from the sentence.

## What the retriever reuses (no production change)

- `GET /api/v1/graph?level=function&limit=5000` gives every nameable node with `id, type, label, repo, service, file, line`. For KFabric-Ingestion-V2 that is 2089 nodes, not truncated (866 functions, 21 endpoints, 96 tests, 112 types, 32 schemas, 3 tables).
- `GET /api/v1/graph/query` accepts a node id from that view as `component`, so once a name is resolved the lookup is exact. Rows carry `depth`, `evidence_status`, `relationship`, `file`, `line`.
- `GET /api/v1/graph/versions` head id is the cache key for the name index.
- `GET /api/v1/graph/flows`, `/api/v1/coverage`, `/api/v1/graph/shared-components` for flow, coverage and hotspot questions.
- `anchors()` in `tia/kfrouter.py` (pure function) plus `POST /query/tia/resolve` and `POST /query/tia` for questions that name a pull request, commit or issue key.

## Design rules

- The graph is the only source of facts. The retriever resolves and ranks; it never adds a relationship the graph does not hold.
- No silent guess: when two components fit the words about equally, both are returned as separate answers, or the user is asked to choose.
- Evidence status is never upgraded. `inferred` and `stale` rows are shown as leads.
- TIA's `limits` (for this repo: 960 unresolved outbound calls) are passed through on every answer.
- HTTP only, with the caller's own credentials, so TIA's per-repository permissions still apply once authentication is on.

## Flow

```mermaid
flowchart LR
    userQuestion[UserQuestion] --> intentStep[IntentClassifier]
    userQuestion --> mentionStep[MentionExtractor]
    mentionStep --> resolver[ComponentResolver]
    nameIndex[NameIndex] --> resolver
    tiaGraphView[TiaGraphView] --> nameIndex
    intentStep --> retriever[GraphRetriever]
    resolver --> retriever
    retriever --> tiaGraphQuery[TiaGraphQuery]
    tiaGraphQuery --> ranker[Ranker]
    ranker --> answerOut[TopAnswers]
```

## Folder layout (all new, under `chat-retriever/`)

- `PLAN.md` this plan
- `chat_retriever/tia_client.py` thin HTTP client for the endpoints above
- `chat_retriever/index.py` name index built from the graph view, cached per graph version
- `chat_retriever/intent.py` phrase rules to one of: consumers, dependencies, tests, covers, flow, coverage, hotspots, change
- `chat_retriever/resolve.py` words in the question to candidate node ids, each with a match kind and score
- `chat_retriever/retrieve.py` one `graph/query` call per (intent, candidate), other endpoints by intent
- `chat_retriever/rank.py` scoring and the top-N cut
- `chat_retriever/cli.py` `python -m chat_retriever ask "..." --tia http://192.168.68.17:9080`
- `tests/` unit tests on a recorded graph fixture, plus `golden/kfabric_questions.yaml`

`local/ui-review/` is gitignored. Root `pyproject.toml` packages only `tia` and `tia.lang`, and `deploy/Dockerfile*` copies only `tia/`, so this folder never enters the image.

## Resolving the component (best match kind first)

1. Exact node id, or `METHOD /path` (same regex idea as `ENDPOINT` in `kfrouter.py`): 1.00
2. Exact name, then case-insensitive name: 0.95, 0.90
3. Identifier words: split snake_case and camelCase, so "job client" matches `get_job_client`: 0.60 to 0.85 by share of words matched
4. File or module path words ("scheduler api"): 0.50 to 0.70
5. Edit-distance fuzzy match for typos (stdlib `difflib`): at most 0.60
6. Optional later: embeddings over name, file and docstring for synonyms

If the best candidate is not clearly ahead of the second (starting margin 0.15), the top candidates are all answered and labelled as alternatives.

## Ranking the answers

Each answer is one row from `graph/query` for one resolved component. Starting weights, to be tuned on the golden set:

- 0.40 name match: the resolver score above
- 0.25 evidence: `source_confirmed` 1.0, `contract_confirmed` 0.9, `corroborated` 0.8, `runtime_observed` 0.7, `inferred` and `unknown` 0.4, `stale` 0.2 (same order as `_RANK` in `graphquery.py`)
- 0.20 closeness: 1 / depth (direct caller 1.0, two steps 0.5)
- 0.15 intent fit: 1.0 when the row is what the question asks for (entry points and other services for "what breaks", tests for "which tests", data and other services' endpoints for "depends on"), else 0.5

Ties: another service before the same service, then node id, so the order is stable. Every answer returns its four part-scores and a one-line "why".

## Response shape

```json
{
  "question": "who uses the job client?",
  "intent": {"value": "consumers", "how": "rule", "matched": "who uses"},
  "resolved": [{"node": "KFabric-Ingestion-V2:kbfabric_ingest/scheduler/api.py::get_job_client", "match": "identifier_words", "score": 0.85}],
  "answers": [{"rank": 1, "score": 0.91, "parts": {"match": 0.85, "evidence": 1.0, "closeness": 1.0, "intent_fit": 1.0},
               "name": "POST /jobs", "type": "endpoint", "file": "kbfabric_ingest/scheduler/api.py", "line": 1112,
               "depth": 1, "evidence_status": "source_confirmed", "why": "entry point that calls it directly"}],
  "alternatives": [],
  "limits": ["960 outbound call(s) could not be resolved ..."],
  "graph_version": "g-88c1f8675c706625"
}
```

The values in this example are illustrative of the shape, not a recorded answer.

## Phases

1. Deterministic core: client, index, rule intents, lexical resolver, retrieve, rank, CLI. No LLM, no new dependencies beyond `httpx` and `pyyaml`.
2. Golden set of about 30 questions on KFabric-Ingestion-V2 with expected component and expected rows; report resolution accuracy at 1 and at 3, and answer hit rate in the top 5; tune weights and the margin.
3. Small HTTP API (`POST /chat`, own port) and a one-page chat UI in this folder; follow-up questions reuse the last resolved component ("and its tests?").
4. Change questions: `anchors()` then `/query/tia/resolve` then `/query/tia`, so "what does PR 42 impact" returns the finished report's findings.
5. Optional: an LLM to parse the question into intent and mentions (strict JSON) and to word the summary from the returned rows only; optional embeddings for synonyms.
6. Decide on productising: only after phase 2 numbers, as `POST /api/v1/graph/ask` plus an MCP tool inside `tia/`.

## Decisions needed

- LLM use (phase 5): the POC runs a LiteLLM gateway on port 8088. Using it sends question text and code names to whatever model it routes to. Phases 1 to 4 do not need it.
- Where the chat UI lives after the prototype: standalone page, or a new section of `tia/web/index.html` (a production change).

## Risks

- The graph view is capped at 5000 nodes per call. It does not truncate for this repo (2089), but a larger landscape needs per-repository index builds.
- `q=` search on the graph view is broad (`q=progress` also returns request and response field nodes), so the retriever scores names itself rather than trusting that order.
- 960 unresolved calls mean "who uses X" can be incomplete; the answer says so rather than hiding it.
- The weights are a starting point with no measurement behind them yet; phase 2 is what makes the ranking defensible.
