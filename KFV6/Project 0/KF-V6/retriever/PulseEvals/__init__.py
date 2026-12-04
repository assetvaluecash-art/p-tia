"""
PulseEvals — Evaluation module for QiBa/Pulse Knowledge Fabric RAG pipelines.

A standalone, reusable module for evaluating AI-generated answers using an
LLM judge with banking-domain rubrics. Supports three evaluation modes:

  Mode A: Agent-only (query + response)
  Mode B: RAG without golden answer (query + response + context)
  Mode C: RAG with golden answer (query + response + context + ground_truth)

Usage:
    from evaluator import EvaluateAndCalculateScores
    from models import GatewayRequest, GatewayResponse, RetrievedContext

    request = GatewayRequest(query="What is the KYC process?")
    response = GatewayResponse(
        answer="KYC involves identity verification...",
        context=RetrievedContext(chunks=["KYC policy text..."], paths=[]),
    )

    result = EvaluateAndCalculateScores(request, response)
    print(result.to_dict())
"""

import sys
from pathlib import Path

# Allow sibling-module imports like `evaluator.py` / `models.py` when this
# package is imported from outside the `PulseEvals/` directory.
_PKG_DIR = Path(__file__).resolve().parent
if str(_PKG_DIR) not in sys.path:
    sys.path.insert(0, str(_PKG_DIR))

from evaluator import EvaluateAndCalculateScores
from models import GatewayRequest, GatewayResponse, RetrievedContext, EvalResult

__version__ = "2.1.0"
__all__ = [
    "EvaluateAndCalculateScores",
    "GatewayRequest",
    "GatewayResponse",
    "RetrievedContext",
    "EvalResult",
]
