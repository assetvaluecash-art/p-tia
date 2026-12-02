# Chat retriever for the TIA code graph

A **separate prototype** (not part of the `tia` package or Docker image). It sits in front of TIA’s read-only HTTP API: free-text questions → resolve components → ask the graph → rank top 3–5 answers with visible scores.

See [PLAN.md](PLAN.md) for design.

## Install

```bash
cd local/chat-retriever
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
```

Dependencies: **httpx**, **pyyaml** only (optional pytest for tests). An LLM gateway is optional (phase 5).

This folder is **not** included in the root `pyproject.toml` (`packages = ["tia", "tia.lang"]`) or `deploy/Dockerfile*` (copies only `tia/`).

## Use against the POC

```bash
export CHAT_RETRIEVER_TIA=http://192.168.68.17:9080
# optional if auth is on: export TIA_TOKEN=...

python -m chat_retriever ask "who uses the job client?"
python -m chat_retriever ask "what breaks if I change the progress file reader?" --json
python -m chat_retriever ask "what does PR 42 impact?"

python -m chat_retriever serve --tia http://192.168.68.17:9080
# open http://127.0.0.1:8790

python -m chat_retriever eval --tia http://192.168.68.17:9080
python -m chat_retriever eval --replay tests/fixtures/kfabric.json.gz
```

Optional LLM — phase 5 (POC LiteLLM on `:8088`; key from ADO `LiteLLMServer/.env.litellm`):

```bash
export CHAT_RETRIEVER_LLM_KEY=sk-123   # LITELLM_MASTER_KEY; do not commit

python -m chat_retriever ask "what does terminating a job call?" --tia http://192.168.68.17:9080 --llm
# same as: --llm-url http://192.168.68.17:8088/v1 --llm-model LITE_TEXT

# Or set CHAT_RETRIEVER_LLM_URL / CHAT_RETRIEVER_LLM_MODEL
```

When enabled, the model may (1) fill intent when phrase rules miss, (2) suggest code aliases for synonyms using a **code snapshot** from the TIA name index (real labels/files, not source bodies), (3) reword the summary from returned rows only. Graph facts still come only from TIA.

## Layout

| Path | Role |
|------|------|
| `chat_retriever/tia_client.py` | Read-only TIA HTTP client (+ record/replay) |
| `chat_retriever/index.py` | Name index from `GET /api/v1/graph` |
| `chat_retriever/intent.py` | Phrase → intent |
| `chat_retriever/resolve.py` | Words → candidate node ids |
| `chat_retriever/retrieve.py` / `rank.py` | Graph queries + scoring |
| `chat_retriever/anchors.py` | PR / commit / issue keys |
| `chat_retriever/engine.py` | End-to-end `ask()` |
| `chat_retriever/server.py` + `web/` | `POST /chat` + one-page UI |
| `chat_retriever/llm.py` | Optional question reader |
| `golden/` | ~30+ golden questions on KFabric-Ingestion-V2 |
| `tests/` | Unit tests + recorded fixture |

## Rules

- Graph is the only source of facts.
- No silent guess when names are tied → alternatives / `needs_choice`.
- Evidence status is never upgraded; TIA `limits` are passed through.
