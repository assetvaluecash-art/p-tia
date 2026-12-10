# Knowledge Fabric V6.2 — Ingestion

Production ingestion checkout for KF-V6.2.

| Area | Path |
|---|---|
| Application source | [`KFabric-Ingestion-V6.2/kbfabric_ingest/`](KFabric-Ingestion-V6.2/kbfabric_ingest/) |
| Ontologies, industry policies, runtime config | [`KFabric-Ingestion-V6.2/config/`](KFabric-Ingestion-V6.2/config/) |
| In-repo unit/API/functional tests | [`KFabric-Ingestion-V6.2/tests/`](KFabric-Ingestion-V6.2/tests/) |
| API / Studio docs | [`KFabric-Ingestion-V6.2/docs/`](KFabric-Ingestion-V6.2/docs/) |

Run the checks from `KFabric-Ingestion-V6.2/` with `python scripts/run_checks.py`.

## Setup

1. Copy `env.example` to `env` and fill deployment values.
2. Install dependencies from `KFabric-Ingestion-V6.2/requirements.txt` / `pyproject.toml`.
3. Start from `KFabric-Ingestion-V6.2` using `./start_ingest_api.sh` (default port 6002).
