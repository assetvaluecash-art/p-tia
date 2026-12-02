# Local copy in ptia

Copied from `QiBa-Python-ADO/kbfabric-hybrid-retriever/PulseEvals` into `local/evals/pulse-evals/`.

Pulse Knowledge Fabric eval API (RAG / answer quality) — **not** the TIA chat-retriever.

```bash
cd local/evals/pulse-evals
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export PYTHONPATH="$(pwd)"
# Optional embedding metrics: add hybrid-retriever + custom_ml to PYTHONPATH
uvicorn api:app --host 127.0.0.1 --port 6005
```
