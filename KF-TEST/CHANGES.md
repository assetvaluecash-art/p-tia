# What changed (changed vs original)

Multi-area KF 2.5 break set for TIA Ask / code-graph / change-impact — not a tiny API-only diff.

## API (`kbfabric_ingest/scheduler/api.py`)

1. **Removed** `DELETE /jobs/{job_id}` (`stop_job`). Cancel remains.
2. **Removed** `GET /domains` — use `GET /ingestion/context`.
3. **Removed response fields**
   - `JobStatusResponse`: `warning_count`, `ray_dashboard_url`
   - `ScheduleJobResponse`: `ray_dashboard_url`
4. **HITL** — `auto_write` removed from `ScheduleJobRequest` / upload form `hitl_mode` (review modes only).
5. **Defaults** — `force_rewrite` default flipped to `True` on schedule + upload.
6. Catalog / root no longer lists `stop_job`.

## Models (`scheduler/models.py`)

- `JobStatus`: added `PAUSED`; removed `CANCELLED`.
- `JobRequest`: dropped `notify_email` / `notify_teams`.
- `JobResult`: dropped `weaviate_chunks` (and `to_dict`).

## Progress (`scheduler/progress.py`)

- Removed `pii` phase from tracker.
- Renamed IE label → `Entity Extraction`; Neo4j → `Persisting graph to Neo4j`.
- Removed `images_processed` from tracker state / progress payload.

## Actor / UI

- `scheduler/actor.py` — stops writing removed `weaviate_chunks` onto `JobResult`.
- `frontend/scheduler_ui.py` — default `force_rewrite=True`; Ray dashboard / warning_count UI hooks removed.

## Tests (aligned + new)

| File | Change |
|------|--------|
| `tests/ingest/test_ingestion_job_read_api.py` | Asserts no `ray_dashboard_url` / `warning_count`; adds route-removal + OpenAPI contract tests |
| `tests/ingest/test_ingestion_studio_context_contract.py` | Asserts `/domains` gone, no `auto_write`, `force_rewrite` default True |
| `tests/ingest/test_hitl_api_contract.py` | Schedule HITL excludes `auto_write` |
| `tests/ingest/test_job_models_kf_test_contract.py` | **New** — status enum, JobResult, progress phase vocabulary |
| `tests/test_e2e_api_latest.py` | Domain bootstrap via `/ingestion/context` |
| `tests/functional/.../run_industry_policy_matrix.py` | Policies drop `auto_write` |
| `tests/performance/.../concurrent_user_ramp.py` | HITL choices drop `auto_write` |

These are intentional breaking contract changes for TIA impact / Ask / graph testing.
