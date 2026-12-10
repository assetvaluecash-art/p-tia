"""
Context utilities for PulseEvals.

Provides token-aware truncation for input payloads sent to the judge LLM.
The 8192-token limit (input_token_limit in config) applies to the combined
user message (query + response + context) that we send to Ollama. The model's
output (JSON scores) is controlled separately by num_predict / num_ctx.
"""

from __future__ import annotations


def _count_tokens_approx(text: str) -> int:
    """Approximate token count using a 4-chars-per-token heuristic for English text."""
    return max(1, len(text) // 4)


def _count_tokens(text: str) -> int:
    """
    Count tokens in text.

    Uses tiktoken (cl100k_base encoding, compatible with most modern LLMs) if
    available; falls back to the 4-chars-per-token approximation.
    """
    try:
        import tiktoken
        enc = tiktoken.get_encoding("cl100k_base")
        return len(enc.encode(text))
    except Exception:
        return _count_tokens_approx(text)


def truncate_to_token_limit(text: str, limit: int) -> str:
    """
    Truncate text so that its token count does not exceed limit.

    Tries to cut at a word boundary near the limit. Returns the original text
    unchanged if it is already within the limit.

    Args:
        text:  Input text to potentially truncate.
        limit: Maximum number of tokens allowed.

    Returns:
        Truncated (or original) text.
    """
    if _count_tokens(text) <= limit:
        return text

    # Binary-search for the largest character slice that fits within limit.
    # This avoids repeatedly encoding the full string.
    lo, hi = 0, len(text)
    while lo < hi - 1:
        mid = (lo + hi) // 2
        if _count_tokens(text[:mid]) <= limit:
            lo = mid
        else:
            hi = mid

    truncated = text[:lo]

    # Try to trim to the last whitespace so we don't cut mid-word.
    last_space = truncated.rfind(" ")
    if last_space > lo * 0.8:
        truncated = truncated[:last_space]

    return truncated


def build_judge_input(query: str, response: str, context: list[str], limit: int) -> str:
    """
    Combine query, response, and context into a single user-message string,
    then truncate the whole payload to limit tokens.

    When context is empty (Mode A / agent-only), the payload explicitly states
    that no retrieved context was provided so the judge scores faithfulness as
    internal consistency — never as "missing context".

    Args:
        query:    The user's original question.
        response: The model/agent answer being evaluated.
        context:  Retrieved context chunks (may be empty).
        limit:    Maximum token count for the combined payload.

    Returns:
        A single string ready to embed in the user message.
    """
    non_empty = [c.strip() for c in context if isinstance(c, str) and c.strip()]

    if non_empty:
        context_block = "\n\n".join(
            f"[Chunk {i + 1}]: {c}" for i, c in enumerate(non_empty)
        )
        mode_line = (
            "EVAL_MODE: RAG (context provided)\n"
            "Faithfulness rule: every claim must be supported by CONTEXT below.\n"
        )
        combined = (
            f"{mode_line}\n"
            f"QUERY:\n{query}\n\n"
            f"RESPONSE:\n{response}\n\n"
            f"CONTEXT:\n{context_block}"
        )
    else:
        mode_line = (
            "EVAL_MODE: AGENT_ONLY (no retrieved context)\n"
            "Faithfulness rule: score internal consistency and absence of obvious "
            "fabrication only. Do NOT lower faithfulness because CONTEXT is empty. "
            "Do NOT invent a requirement for retrieved documents.\n"
        )
        combined = (
            f"{mode_line}\n"
            f"QUERY:\n{query}\n\n"
            f"RESPONSE:\n{response}\n\n"
            "CONTEXT: NONE (not provided — agent-only evaluation)"
        )

    return truncate_to_token_limit(combined, limit)
