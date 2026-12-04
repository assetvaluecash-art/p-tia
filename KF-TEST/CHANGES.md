# What changed (changed vs original)

**Current status:** `original/` and `changed/` are identical mirrors of **KF-V2-3**. No synthetic API / contract breaks are planted yet.

## Fixture source

- Source tree: `KF-V2-3` (`ingestion/` + `retriever/`)
- Includes:
  - **Ingestion:** `ingestion/KFabric-Ingestion-V2/` (and sibling ingestion README / env examples)
  - **Retriever:** `retriever/kbfabric_hybrid_retriever/`, `PulseEvals/`, config, tests, scripts

## Prior break set (removed with this refresh)

The previous KF-TEST change set (removed `DELETE /jobs/{job_id}`, `GET /domains`, dropped schema fields, HITL `auto_write`, etc.) lived only in the old ingestion-only fixtures and is **not** present in this KF-V2-3 copy. Re-apply a planted diff to `changed/` when needed for change-impact demos.
