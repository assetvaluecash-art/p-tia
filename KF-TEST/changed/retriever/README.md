# KBFabric Hybrid Retriever

Standalone hybrid semantic + graph retrieval service for the QiBa Knowledge Fabric.

Combines **Weaviate** vector search with **Neo4j** multi-hop graph traversal, then applies **CrossEncoder** reranking for accuracy. Extracted from `kbfabric-ingest` as a first-class project.

---

## Features

| Feature | Description |
|---------|-------------|
| **Intent-Based Patterns** | Configurable traversal patterns (change_impact, test_coverage, etc.) |
| **Semantic Search** | Snowflake Arctic Embed powered vector search in Weaviate |
| **Graph Traversal** | Neo4j multi-hop expansion with decay scoring |
| **CrossEncoder Reranking** | mMiniLM for accurate relevance scoring |
| **Category Boosting** | Pattern-driven primary/secondary category weighting |
| **Offline ML** | All models bundled locally (no HuggingFace calls) |

---

## Quick Start

### Prerequisites

- Python 3.10+
- Weaviate running (default: `http://localhost:8080`) with ingested data
- Neo4j running (default: `bolt://localhost:7687`) with ingested graph

### WSL / Linux

```bash
cd kbfabric-hybrid-retriever

# Foreground
./start_hybrid_retriever.sh

# Background
./start_hybrid_retriever.sh --background

# Custom port
./start_hybrid_retriever.sh --port 6007
```

### Windows (PowerShell)

```powershell
cd C:\data\qiba_pulse_knowledge_fabric\kbfabric\kbfabric-hybrid-retriever
.\.venv\Scripts\activate
$env:PYTHONPATH = $PWD.Path
python scripts/start_retriever.py
```

### After it's running (same host/port as ingestion)

- **Swagger UI**: http://localhost:6002/docs
- **Health**: http://localhost:6002/v2/retriever/health
- **Query**: `POST http://localhost:6002/v2/retriever/query`

When mounted on the ingestion process you do not need a separate retriever port.

---

## API

### `POST /v2/retriever/query`

```json
{
  "intent": "change_impact",
  "query": "What does user story JIRA-4521 impact?",
  "domain": "corporate_commercial",
  "top_k_semantic": 10,
  "top_k_graph": 10
}
```

**Response** includes `chunks`, `reranked_chunks`, `paths`, `reranked_paths`, and `metadata`.

### `GET /v2/retriever/health`

Returns `{"status": "ok", "retriever_loaded": true}`.

---

## Project Structure

```
kbfabric-hybrid-retriever/
├── kbfabric_hybrid_retriever/       # Python package
│   ├── api.py                       # FastAPI endpoints
│   ├── hybrid_retriever.py          # Core retrieval orchestration
│   ├── models.py                    # Dataclass models
│   ├── graph_path_renderer.py       # Path formatting for LLM context
│   └── config.py                    # Config loader (standalone)
├── custom_ml/
│   ├── embeddings/
│   │   ├── embeddings_client.py     # Snowflake Arctic Embed client (offline)
│   │   ├── test_embeddings.py       # Smoke test
│   │   └── models/
│   │       └── snowflake-arctic-embed-l-v2.0/   # ~2.2 GB bundled weights
│   ├── reranking/
│   │   ├── reranker_client.py       # CrossEncoder client (offline)
│   │   ├── test_reranking.py        # Smoke test
│   │   └── models/
│   │       └── mmarco-mMiniLMv2-L12-H384-v1/   # ~449 MB bundled weights
│   ├── download_models.py           # Cache → bundled copy utility
│   ├── download_and_setup.sh        # Linux/WSL download script
│   └── download_and_setup.bat       # Windows download script
├── config/
│   ├── kbfabric.yaml                # Main configuration
│   ├── enterprise_banking_ontology.yaml  # Ontology (shared with ingest)
│   └── retrieval_patterns.yaml      # Intent-to-category mappings
├── PulseEvals/                      # RAG evaluation API (/pulse-evals/*)
│   ├── api.py
│   ├── config/pulse_evals.yaml
│   └── start_evals_api.sh           # Standalone launcher (port 6005)
├── scripts/
│   └── start_retriever.py           # Python launcher
├── start_hybrid_retriever.sh        # Bash start script
├── requirements.txt
└── README.md
```

---

## Configuration

### Bundled ML Models (Offline / Air-Gapped)

All model weights are bundled inside the project — **zero HuggingFace connectivity** required at runtime:

| Model | Path | Size |
|-------|------|------|
| Snowflake Arctic Embed L v2.0 | `custom_ml/embeddings/models/snowflake-arctic-embed-l-v2.0/` | ~2.2 GB |
| mmarco-mMiniLMv2-L12-H384-v1 | `custom_ml/reranking/models/mmarco-mMiniLMv2-L12-H384-v1/` | ~449 MB |

The clients enforce `HF_HUB_OFFLINE=1` + `TRANSFORMERS_OFFLINE=1` before importing any HuggingFace library.

**Setting up models on a new machine:**
```bash
# Option A — Download from HuggingFace (requires one-time internet)
./custom_ml/download_and_setup.sh

# Option B — Copy from kbfabric-ingest on same machine
cp -r ../kbfabric-ingest/custom_ml/embeddings/models/ custom_ml/embeddings/
cp -r ../kbfabric-ingest/custom_ml/reranking/models/ custom_ml/reranking/

# Verify models
PYTHONPATH=. python -m custom_ml.download_models
```

**Smoke tests:**
```bash
PYTHONPATH=. python -m custom_ml.embeddings.test_embeddings
PYTHONPATH=. python -m custom_ml.reranking.test_reranking
```

Override model paths via environment variables:
```bash
export KBFABRIC_EMBEDDINGS_MODEL_DIR=/path/to/your/embeddings/model
export KBFABRIC_RERANKER_MODEL_DIR=/path/to/your/reranker/model
```

### Database Connections

Override via environment variables or edit `config/kbfabric.yaml`:
```bash
export WEAVIATE_URL=http://localhost:8080
export NEO4J_URI=bolt://localhost:7687
export NEO4J_PASSWORD=your_password
```

---

## Retrieval Pipeline

```
Query -> Pattern Resolution -> Semantic Search -> Graph Expansion -> Reranking -> Response
              |                      |                  |                |
         retrieval_         Weaviate k=20         Neo4j multi-hop    CrossEncoder
         patterns.yaml      + category boost      + decay scoring    mMiniLM
```

---

## Relationship to Other Services

| Service | Port | Relationship |
|---------|------|-------------|
| **kbfabric-ingest + KF-V2** | 6002 | Ingestion at `/v2/*`; hybrid retriever at `/v2/retriever/*` |
| **kbfabric-hybrid-retriever** | 6002 | Same process as ingestion (`/v2/retriever`) |
| **PulseEvals** | 6005 | RAG evaluation API (`/pulse-evals/evaluate`, `/pulse-evals/health`) |
| **kbfabric-retrieval** | 6004 | Legacy standalone retriever (being replaced) |
| **QiBaKnowledgeFabricTestPanel** | 6006 | UI that calls the retriever and evals |

---

## License

Proprietary — Internal use only.
