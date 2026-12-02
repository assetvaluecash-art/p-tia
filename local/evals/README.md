# Evals

| Folder | System under test | Notes |
|--------|-------------------|--------|
| `kf-bridge/` | Knowledge Fabric bridge / retrieve `:6204` | HITL-first gate, delivery report, Promptfoo |
| `pulse-evals/` | Pulse KF answers + retrieval context | FastAPI on `:6005`; see `LOCAL.md` |

TIA chat-retriever accuracy lives with that package: `../chat-retriever/golden/` + `python -m chat_retriever eval`.
