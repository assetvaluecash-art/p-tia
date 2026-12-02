"""Ask TIA: a question in plain words, answered from the code graph the caller may read (docs/plans/CHAT-PLAN.md).

Deterministic by default: phrase rules read the question, a name index finds the component, TIA's own views answer it and a fixed formula
ranks the rows. Every answer says how the question was read, which components it could also have meant and what TIA could not see.
An optional language model (tia.chat.llm) can help read a question and word the summary; it is off unless the operator configures a
gateway and the organisation switches it on, and a failure always falls back to the rules.
"""
from __future__ import annotations

from .client import Client, TiaError
from .engine import MAX_QUESTION, ChatRetriever
from .index import IndexCache
from .intent import INTENTS
from .settings import Settings

__all__ = ["ChatRetriever", "Client", "IndexCache", "INTENTS", "MAX_QUESTION", "Settings", "TiaError"]
