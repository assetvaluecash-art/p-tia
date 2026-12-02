# Local workspace (not part of the TIA product)

Side projects and reviews kept next to `tia/` for convenience. **Not** packaged into `pyproject.toml` or Docker.

| Path | What it is |
|------|------------|
| [`chat-retriever/`](chat-retriever/) | NL chat over the TIA code graph (prototype + UI + golden eval) |
| [`ui-review/`](ui-review/) | POC UI walkthrough notes/screenshots for KFabric-Ingestion-V2 |
| [`evals/kf-bridge/`](evals/kf-bridge/) | KF-bridge / KFES delivery + Promptfoo contract checks |
| [`evals/pulse-evals/`](evals/pulse-evals/) | PulseEvals API — RAG/answer quality judges (from QiBa hybrid-retriever) |

Product code stays at the repo root: `tia/`, `deploy/`, `pyproject.toml`. Docs, samples and related systems are under `docs/`, `samples/`, and `related/`.
