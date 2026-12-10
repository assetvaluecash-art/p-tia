# Knowledge Fabric V6 — Ingestion

Production ingestion checkout for KF-V6.

| Area | Path |
|---|---|
| Application source | [`KFabric-Ingestion-V6/kbfabric_ingest/`](KFabric-Ingestion-V6/kbfabric_ingest/) |
| Ontologies, industry policies, runtime config | [`KFabric-Ingestion-V6/config/`](KFabric-Ingestion-V6/config/) |
| In-repo unit/API/functional tests | [`KFabric-Ingestion-V6/tests/`](KFabric-Ingestion-V6/tests/) |
| API / Studio docs | [`KFabric-Ingestion-V6/docs/`](KFabric-Ingestion-V6/docs/) |

Production verification for the v6 ingestion bundle lives under `/Users/aurthurj/Downloads/Project 0/test`.

## Setup

1. Copy `env.example` to `env` and fill deployment values.
2. Install dependencies from `KFabric-Ingestion-V6/requirements.txt` / `pyproject.toml`.
3. Start from `KFabric-Ingestion-V6` using `./start_ingest_api.sh` (default port 6002).
