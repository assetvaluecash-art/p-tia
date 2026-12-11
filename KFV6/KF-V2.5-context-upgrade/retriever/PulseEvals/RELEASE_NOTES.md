# PulseEvals release notes

## 2.1.0 (2026-03-24)

### API

- **Versioned path prefix:** All public HTTP routes live under **`/pulse-evals`**, e.g.  
  **`POST /pulse-evals/evaluate`**, **`GET /pulse-evals/health`**, **`GET /pulse-evals/metrics`**.  
  **`GET /`** returns a short pointer to the prefix; OpenAPI **`/docs`** is unchanged.
- **`embedding_metrics` in evaluate response:** When `context` is non-empty and the offline encoder loads successfully, the JSON body includes  
  `embedding_metrics.answer_context_consistency` (`score`, `rating`), plus `method` and `encoder_model`.  
  Otherwise `embedding_metrics` is **`null`** (no placeholder scores).

### Embeddings

- **Removed** runtime dependency on downloading a small `sentence-transformers` model from HuggingFace.
- **Uses** the same **`EmbeddingsClient`** stack as **`kbfabric-hybrid-retriever`** (`custom_ml/embeddings`), with **local-only** weights (e.g. Snowflake Arctic under the hybrid-retriever tree).  
  Configure under **`embeddings`** in `config/pulse_evals.yaml`, or set **`KBFABRIC_EMBEDDINGS_MODEL_DIR`** per hybrid-retriever conventions.
- **Dependencies:** `torch`, `transformers`, and `numpy` are required for embedding metrics (aligned with the hybrid retriever).

### Configuration

- **Authoritative config file:** `config/pulse_evals.yaml` (not `qibapulse_evals.yaml`).

### Integrations

- **QiBa Knowledge Fabric Test Panel:** `config/test_panel.yaml` must use  
  `evals_api.endpoints.evaluate: "/pulse-evals/evaluate"` and  
  `evals_api.endpoints.health: "/pulse-evals/health"`.  
  The UI shows **embedding consistency** alongside LLM answer and retrieval scores.

### Operational notes

- **Model choice** for the encoder may be revisited later; scores are only comparable across runs that use the **same** local model and recipe (`method`).
- PulseEvals lives under **`kbfabric-hybrid-retriever/PulseEvals/`** so the relative `local_model_path` default and `custom_ml` imports resolve from the same project root.

### Embeddings warmup & preflight (post-2.1.0)

- Config: **`embeddings.warmup_on_startup`**, **`embeddings.warmup_async`** in `config/pulse_evals.yaml`.
- **`GET /pulse-evals/health?preflight=1`**: when embeddings are enabled, **loads** the encoder and returns **`embeddings_ready`** (for deploy checks). Default **`/health`** does not load; it only reports **`embeddings_ready`** if a prior warmup or preflight already loaded the model.
