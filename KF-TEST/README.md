# KF-TEST — Knowledge Fabric 2.5 fixtures for TIA

Two copies of **KFabric-Ingestion-V2** (KF 2.5 ingestion) for testing TIA:

| Path | What it is |
|------|------------|
| `original/KFabric-Ingestion-V2/` | Unchanged KF 2.5 baseline |
| `changed/KFabric-Ingestion-V2/` | Same tree + multi-area breaks (see [CHANGES.md](CHANGES.md)) |
| `KFabric-Ingestion-V2-original.zip` | Zip of original |
| `KFabric-Ingestion-V2-changed.zip` | Zip of changed |

## Test Ask / graph (one landscape)

1. Open TIA → **Upload zip** → upload `KFabric-Ingestion-V2-original.zip` as name `KFabric-Ingestion-V2`.
2. Wait for scan → **Code graph** / **Ask TIA** (e.g. who uses `get_job_client`).

## Test change impact (section 3 → 4)

1. Upload **original** zip first (same name).
2. Upload **changed** zip again under the **same repository name** (new revision).
3. **Analyse a change**: repo `KFabric-Ingestion-V2`, head = latest upload, base = previous upload.
4. Open **4. Change Impact Report** → Findings → **Show** on Graph for the path walk.

Expected themes (multi-area): removed `DELETE /jobs/{job_id}` and `GET /domains`; dropped schema fields `ray_dashboard_url` / `warning_count` / `weaviate_chunks`; HITL `auto_write` removed; `force_rewrite` default True; progress phase renames; `JobStatus.PAUSED` / no `CANCELLED`; matching test updates.
