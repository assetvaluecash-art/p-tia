# KF-TEST — Knowledge Fabric fixtures for TIA

Fixtures sourced from **KF-V2-3** (ingestion + hybrid retriever). `original/` and `changed/` are currently **identical** copies — no planted diff yet.

Also includes the **QiBa** React frontend as a separate upload fixture (one copy; not an original/changed pair).

| Path | What it is |
|------|------------|
| `original/ingestion/` | KF-V2-3 ingestion (includes `KFabric-Ingestion-V2/`) |
| `original/retriever/` | KF-V2-3 hybrid retriever |
| `changed/ingestion/` | Same as original (identical for now) |
| `changed/retriever/` | Same as original (identical for now) |
| `KF-V2-3-original.zip` | Zip of `original/` (`ingestion/` + `retriever/`) |
| `KF-V2-3-changed.zip` | Zip of `changed/` (identical content today) |
| `frontend/QiBa-Frontend-React/` | QiBa React frontend (Vite) fixture |
| `frontend/QiBa-Frontend-React.zip` | Zip of the QiBa frontend for upload demos |

Sources:
- `/Users/aurthurj/Downloads/KF-V2-3` → `original/` and `changed/`
- `/Users/aurthurj/Downloads/QiBa - Frontend - React` → `frontend/QiBa-Frontend-React/` (excludes `node_modules`, `.git`, `.venv`, `__pycache__`, `dist`, `build`, `.DS_Store`, `coverage`, `.next`, `.vite`)

## Test Ask / graph

1. Open TIA → **Upload zip** → upload `KF-V2-3-original.zip` (repo name e.g. `KF-V2-3`).
2. Wait for scan → **Code graph** / **Ask TIA**.

## Test change impact

1. Upload **original** zip first.
2. Upload **changed** zip under the **same repository name** (new revision).
3. **Analyse a change**: head = latest upload, base = previous upload.

Until a break set is re-applied to `changed/`, expect **no meaningful diff** between revisions. See [CHANGES.md](CHANGES.md).
