"""Chat retriever: a free-text question layer in front of the TIA code graph (see ../PLAN.md).

A question is read for its intent and for the component it names; the component is resolved against a name index built from TIA's graph
view; TIA's own read-only endpoints are asked by exact node id; the rows that come back are ranked with a visible score.

Rules kept throughout: the graph is the only source of facts, an unclear name is answered with alternatives and never with a silent
guess, an evidence status is never upgraded, and TIA's `limits` are passed through.
"""
from .engine import ChatRetriever
from .settings import Settings
from .tia_client import TiaClient, TiaError

__all__ = ["ChatRetriever", "Settings", "TiaClient", "TiaError"]
__version__ = "0.1.0"
