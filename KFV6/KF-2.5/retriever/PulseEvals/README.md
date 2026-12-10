# PulseEvals

Standalone evaluation API for the Pulse Knowledge Fabric. Scores AI-generated
answers and retrieval quality using LLM judges (banking-domain rubrics), plus an
optional **offline** embedding consistency score when retrieval context is supplied.

---

## Port

| Service | Port |
|---------|------|
| PulseEvals API | 6005 |

---

## Evaluation modes

| Mode | context | ground_truth | What is scored |
|------|---------|--------------|----------------|
| A — Agent-only | absent | absent | 5 answer quality dimensions |
| B — RAG | present | absent | 5 answer quality dimensions + optional `embedding_metrics` |
| C — RAG + golden | present | present | Same as B + LLM retrieval metrics (`context_precision`, `context_recall`) |

---

## Answer quality dimensions (always scored)

| Dimension | Weight | Description |
|-----------|--------|-------------|
| faithfulness | 0.25 | With context: grounded in context. Without: no fabrication. |
| relevancy | 0.25 | Directly addresses the user's question |
| coherence | 0.20 | Logically structured and easy to follow |
| completeness | 0.15 | Covers all important aspects |
| conciseness | 0.15 | Appropriately brief |

## Retrieval metrics (Mode C only)

| Metric | Description |
|--------|-------------|
| context_precision | Fraction of retrieved chunks relevant to ground truth |
| context_recall | Fraction of ground truth facts covered by retrieved chunks |

## Embedding metrics (Mode B/C when encoder loads)

| Field | Description |
|--------|-------------|
| answer_context_consistency | Mean cosine similarity of answer to each context string (L2-normalized encoder), mapped to [0,1] with high/medium/low bands |
| method | Scoring recipe id (e.g. `mean_cosine_l2_normalized`) |
| encoder_model | Short encoder label (e.g. local model directory name) |

---

## Quick start

```bash
cd kbfabric-hybrid-retriever/PulseEvals
export PYTHONPATH="$(cd .. && pwd):$(cd ../custom_ml && pwd):$(pwd)"
uvicorn api:app --host 0.0.0.0 --port 6005
```

Or: `./start_evals_api.sh`

- API docs:    http://localhost:6005/docs  
- Health:      http://localhost:6005/pulse-evals/health  
- Preflight:   http://localhost:6005/pulse-evals/health?preflight=1 (loads encoder when `embeddings.enabled`)  
- Evaluate:    http://localhost:6005/pulse-evals/evaluate (POST)

---

## API

### POST /pulse-evals/evaluate

**Request**

```json
{
  "query": "What SWIFT code is used for tolerance percentage?",
  "response": "The SWIFT code MT798 is used for tolerance percentage.",
  "context": ["MT798 is the SWIFT message type for trade finance sub-messages..."],
  "ground_truth": "SWIFT code MT798 is used for tolerance percentage."
}
```

- `context` — optional. List of **strings** (chunk text, path text, etc.) shown to the model.  
- `ground_truth` — optional. Reference answer; enables **LLM** retrieval metrics.  
- There is **no** explicit mode flag: empty `context` ⇒ agent-only; non-empty `context` ⇒ RAG-style faithfulness and optional embeddings.

**Response — Mode C (context + ground_truth), with embeddings**

```json
{
  "answer_scores": { "...": "..." },
  "overall_score": 0.85,
  "overall_rating": "high",
  "retrieval_scores": {
    "context_precision": { "score": 0.80, "rating": "high" },
    "context_recall": { "score": 0.90, "rating": "high" }
  },
  "embedding_metrics": {
    "answer_context_consistency": { "score": 0.78, "rating": "medium" },
    "method": "mean_cosine_l2_normalized",
    "encoder_model": "snowflake-arctic-embed-l-v2.0"
  },
  "observations": [ "..." ],
  "metadata": { "...": "..." }
}
```

**Response — Mode A (agent-only)**

- `retrieval_scores`: `null`  
- `embedding_metrics`: `null`

**Error (judge LLM unavailable or returns invalid output)**

```json
{ "detail": "LLM judge not returning scores" }
```

HTTP **503**. No fake scores are returned.

---

## Configuration

**File:** `config/pulse_evals.yaml`

```yaml
judge_llm:
  base_url: "http://192.168.68.17:11434"
  model: "deepseek-v3.1:671b-cloud"
  timeout_sec: 300
  num_ctx: 10240
  input_token_limit: 8192

embeddings:
  enabled: true
  # Relative to hybrid-retriever project root (parent of PulseEvals), unless absolute:
  local_model_path: "custom_ml/embeddings/models/snowflake-arctic-embed-l-v2.0"
  model_name: "Snowflake/snowflake-arctic-embed-l-v2.0"
  device: "cpu"
  batch_size: 8
  max_length: 512
  dimension: 1024
  warmup_on_startup: true   # false = do not load at startup (first /evaluate or ?preflight=1 loads)
  warmup_async: true       # false = block process start until encoder loads or fails

answer_dimensions:
  - name: faithfulness
    weight: 0.25
    ...

retrieval_metrics:
  - context_precision
  - context_recall

thresholds:
  high: 0.8
  medium: 0.5

logging:
  level: INFO
  log_dir: "pulse_evals/logs"
```

**`num_ctx`** is passed as `options.num_ctx` in every Ollama call. **`input_token_limit`** truncates judge input before the call.

**Enterprise offline models:** The hybrid-retriever **`EmbeddingsClient`** also honors **`KBFABRIC_EMBEDDINGS_MODEL_DIR`** (see `../custom_ml/embeddings/embeddings_client.py`).

---

## Integration with Test Panel

```
Test Panel (Streamlit)  →  POST /pulse-evals/evaluate  →  PulseEvals (6005)
```

Configure `PulseKnowledgeFabricTestPanel/config/test_panel.yaml` with the `/pulse-evals/...` paths.

---

## Dependencies

See `requirements.txt` (FastAPI, uvicorn, pydantic, PyYAML, requests, **torch**, **transformers**, **numpy**).

Optional: `tiktoken` for more accurate token counting in judge input truncation.

---

## License

Proprietary — Internal use only.
