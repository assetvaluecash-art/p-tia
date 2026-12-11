"""
LiteLLM chat helper for PulseEvals judges.

Routes all PulseEvals LLM scoring through QiBa's centralized
``config.call_litellm_via_gateway`` (Kong or direct LiteLLM proxy).
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Any, Optional

from config_loader import get_judge_config

logger = logging.getLogger("pulse_evals")


def _ensure_qiba_root_on_path() -> Path:
    """PulseEvals lives under hybrid-retriever; LiteLLM wrapper is at QiBa root."""
    qiba_root = Path(__file__).resolve().parent.parent.parent
    root_str = str(qiba_root)
    if root_str not in sys.path:
        sys.path.insert(0, root_str)
    return qiba_root


def _chat_sync(**kwargs: Any) -> Any:
    """Indirection so unit tests can patch without importing openai."""
    _ensure_qiba_root_on_path()
    from config.call_litellm_via_gateway import call_litellm_chat_sync

    return call_litellm_chat_sync(**kwargs)


def call_pulse_evals_llm(
    *,
    system_prompt: str,
    user_content: str,
    max_tokens: Optional[int] = None,
    token: Optional[str] = None,
) -> str:
    """
    Non-streaming chat completion via LiteLLM.

    Auth resolution order:
      1. ``token`` argument (request JWT)
      2. ``PULSE_EVALS_LITELLM_TOKEN`` from env
      3. ``LITELLM_API_KEY`` from env (via call_litellm_chat_sync)

    Model / temperature come from ``PULSE_EVALS_*`` env vars.
    """
    cfg = get_judge_config()
    model = cfg["model"]
    temperature = float(cfg["temperature"])
    tokens = int(max_tokens if max_tokens is not None else cfg["max_tokens"])
    auth_token = (token or "").strip() or cfg.get("token")

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_content},
    ]

    logger.info(
        "PulseEvals LiteLLM call | model=%s temperature=%s max_tokens=%s auth=%s",
        model,
        temperature,
        tokens,
        "jwt" if auth_token else "env",
    )

    try:
        result: Any = _chat_sync(
            messages=messages,
            model=model,
            temperature=temperature,
            max_tokens=tokens,
            response_format={"type": "json_object"},
            token=auth_token,
        )
    except Exception as exc:
        raise RuntimeError(f"PulseEvals LiteLLM call failed: {exc}") from exc

    if isinstance(result, str):
        return result
    # Full ChatCompletion when tools/return_full_response — not expected here.
    try:
        return (result.choices[0].message.content or "") if result.choices else ""
    except Exception:
        return str(result or "")
