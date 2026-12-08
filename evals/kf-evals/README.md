# KF-Evals

KF-Evals is the evaluation harness for Knowledge Fabric (KF 2.5 and KF V6). It implements the
framework document "Knowledge Fabric Evaluation Framework (KF-Evals)". It replaces
`../PulseEvals`, which grades chat answers and cannot start in this tree.

Every metric is deterministic: gold IDs and quotes in, numbers with 95% intervals out. There is
no LLM judge. Every run records:

- a manifest pinning the KF code, the deployment config diff, the models, the gold and the containers
- gate verdicts
- rows in an append-only, hash-chained PostgreSQL evidence store
- an HTML and a Markdown report

## What a run does

1. **World build (`kfevals.kfworld`, run with KF's own ingestion Python).** It renders each pack's
   corpus to `.docx`/`.xlsx`, then sets up the run through KF's own Fabric Foundry code: bootstrap,
   customer onboarding, and marking the pack product line applicable for each customer. It then runs
   KF's real `IngestionService` for each customer.
   - **The one substitution is the model behind lane 2.** `kfevals.oracle` answers KF's pass-1
     (classify), pass-2 (extract) and pass-3 (entity-resolution) prompts from Layer B gold, as a
     perfect, prompt-obeying model would. KF's prompt building, parsing, policy checks, admission,
     HITL gate and writers all run unchanged.
   - **KF 2.5 is HITL-first.** A new entity can only enter the graph after review. The builder
     follows KF's operating procedure:
     1. Ingest in `review_ambiguous` mode.
     2. A perfect reviewer decides every queued item through KF's own `record_hitl_decision`:
        approve gold, reject the rest.
     3. Re-ingest in `auto_write` mode twice (`--passes`). The first re-ingestion links blocks to
        the approved nodes and gives them embeddings; the second lets relationship resolution use
        those embeddings.
     4. Optionally re-ingest in `review_ambiguous` mode and review again. On KF 2.5 this still
        admits no relationships (finding F14 in `config/findings_kf25.yaml`).
2. **Evaluation (`python -m kfevals run --config config/run_kf25.yaml`).**
   - Stage a copy of KF's retriever with a deployment config: local stores, plus any pack domain
     KF does not register. No code changes; the `.py` tree hash is verified.
   - Start the retriever.
   - Run clean, typo and keyword-only queries; run the latency tests.
   - Read the stores back over HTTP, score, apply the gates, then write the manifest, evidence
     and reports.

## Layout

| Path | Contents |
| --- | --- |
| `packs/<pack>/corpus.yaml` | Synthetic documents per customer (primary and neighbour) |
| `packs/<pack>/layer_a.yaml` | Business truth: queries with graded quotes, answer items, task scope, seeded personal data, planted instructions |
| `packs/<pack>/layer_b_kf25.yaml` | The same world as KF 2.5 node and relationship types (canonical model 5.0.1) |
| `kfevals/` | Harness: gold, oracle, kfworld, kfclient, stores, metrics, stats, gates, manifest, evidence, report, run |
| `config/kf25.env` | KF runtime settings for the local eval stack (throwaway local passwords) |
| `config/gates.yaml` | Release gates: hard, quality, regression, diagnostic (proposed thresholds) |
| `config/run_kf25.yaml` | Run configuration |
| `tests/` | Known-answer unit tests and the evidence-store immutability test |
| `runs/` | World builds, run outputs, reports (generated) |

## Prerequisites (local)

- Docker containers:
  - `kfeval-weaviate`: `cr.weaviate.io/semitechnologies/weaviate:1.27.6`, ports 28080 and 25051
  - `kfeval-neo4j`: `neo4j:5.26-community`, ports 27474 and 27687
  - `kfeval-pg`: `postgres:16-bookworm`, port 25432
- KF virtualenvs in `C:\Users\DELL\kf_runtime\` (`venv_ingest`, `venv_retriever`), with spaCy
  `en_core_web_lg` in `venv_ingest` (KF's PII masking needs it).
- The models in `C:\Users\DELL\kf_runtime\models\`.
- An eval virtualenv, `venv_evals`, with: `pytrec-eval-terrier ranx scipy statsmodels numpy pyyaml
  requests pytest presidio-analyzer python-docx openpyxl psycopg[binary]`, plus spaCy
  `en_core_web_sm`.

## Commands

```powershell
# 1. Build the world (per pack; about 90 minutes on a laptop CPU: three or four ingestion passes)
C:\Users\DELL\kf_runtime\venv_ingest\Scripts\python.exe -m kfevals.kfworld --pack banking --reset `
  --kf-root "<...>\KF-2.5\ingestion\KFabric-Ingestion-V2" --env-file config\kf25.env --world-dir runs\world\kf25

# 2. Evaluate
C:\Users\DELL\kf_runtime\venv_evals\Scripts\python.exe -m kfevals run --config config\run_kf25.yaml

# Tests
C:\Users\DELL\kf_runtime\venv_evals\Scripts\python.exe -m pytest -q
```

## What this does not measure yet

| Not measured | Why | What turns it on |
| --- | --- | --- |
| Extraction quality of a real LLM | No model endpoint is available | Leave out the oracle seam in `kfworld` and point `config/kf25.env` at a model |
| Answer-layer faithfulness | KF's retriever returns chunks and paths, not answers | DeepEval, no account, telemetry off |
| LLM red-teaming | Needs a model endpoint | garak and PyRIT |

Retrieval numbers from an oracle world are an upper bound for production quality.
