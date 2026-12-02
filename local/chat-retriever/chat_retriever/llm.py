"""Optional language-model help (phase 5). Off unless the caller gives a gateway address and a model.

Uses (all optional; failures fall back to the deterministic path):

  read(question, index=...)  -> {"intent", "mentions", "aliases"} or None
      Parse with a short code snapshot from the TIA name index so aliases prefer real labels.
  word(answer)               -> a short summary sentence, or None
  semantic(index, text)      -> [(node id, score, detail), ...]
      Last resolution tier: aliases grounded in the snapshot, then matched in the index.

Talks to an OpenAI-compatible chat completions API (POC LiteLLM on :8088). Question text and code names from the graph
are sent to whatever model the gateway routes to.
"""
from __future__ import annotations

import json
import re
from typing import Optional

import httpx

from .intent import INTENTS
from .knowledge import snapshot
from .text import split_identifier, stem

READ_SYSTEM = (
    "You classify a free-text question about a software code graph. "
    "A code snapshot from that graph may be included: those are the only real component names. "
    "Reply with JSON only, no markdown, of the form "
    '{"intent":"<one of: ' + ", ".join(INTENTS) + '>",'
    '"mentions":["words from the question that name the component"],'
    '"aliases":["exact labels from the snapshot, or short code-like synonyms"]}. '
    "mentions: name-like words from the question (not who/uses/tests/what/does). "
    "aliases: 1 to 6 items. Prefer copying exact labels from the snapshot when they fit "
    "(e.g. terminating a job -> stop_job, IngestionActor.cancel_job, DELETE /jobs/{}). "
    "If the snapshot is missing, use snake_case / METHOD /path guesses. "
    "Never invent node ids or file paths. If nothing is named, use empty lists."
)
WORD_SYSTEM = (
    "You write one short plain-English sentence summarising ranked answers from a code graph. "
    "Use only the facts in the user message. Do not invent callers, tests, files, or relationships. "
    "Do not mention scores or ranking weights. Keep it under 40 words."
)
ALIAS_SYSTEM = (
    "A code-graph name lookup failed for a free-text question. "
    "A code snapshot from that graph is included: prefer exact labels from it. "
    "Reply with JSON only: {\"aliases\":[\"...\"]}. "
    "Give 1 to 8 identifiers (prefer exact snapshot labels; else snake_case / METHOD /path). "
    "No node ids. No prose."
)

DEFAULT_LLM_URL = "http://192.168.68.17:8088/v1"
DEFAULT_LLM_MODEL = "LITE_TEXT"


class LlmError(Exception):
    """The gateway answered with an error, or could not be reached."""

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


class LlmClient:
    def __init__(self, base_url: str, model: str, api_key: Optional[str] = None, timeout: float = 60.0):
        self.base_url = base_url.rstrip("/")
        self.model = model
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        self._http = httpx.Client(base_url=self.base_url, headers=headers, timeout=timeout)

    def close(self) -> None:
        self._http.close()

    def chat(self, messages: list, *, temperature: float = 0.0, max_tokens: int = 200) -> str:
        body = {"model": self.model, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}
        try:
            r = self._http.post("/chat/completions", json=body)
        except httpx.HTTPError as e:
            raise LlmError(f"{type(e).__name__}: {e}") from e
        if r.status_code >= 400:
            raise LlmError(f"gateway {r.status_code}: {r.text[:300]}")
        try:
            data = r.json()
            return (data["choices"][0]["message"]["content"] or "").strip()
        except (ValueError, KeyError, IndexError, TypeError) as e:
            raise LlmError("the gateway answer was not a chat completion") from e


def _json_object(text: str) -> Optional[dict]:
    text = (text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        obj = json.loads(text)
    except ValueError:
        m = re.search(r"\{.*\}", text, re.S)
        if not m:
            return None
        try:
            obj = json.loads(m.group(0))
        except ValueError:
            return None
    return obj if isinstance(obj, dict) else None


def _str_list(value) -> Optional[list]:
    if value is None:
        return []
    if not isinstance(value, list) or any(not isinstance(x, str) for x in value):
        return None
    return [x.strip() for x in value if x and str(x).strip()]


def _user_with_snapshot(question: str, index=None) -> str:
    snap = snapshot(index, question) if index is not None else ""
    if snap:
        return snap + "\n\nQuestion: " + question
    return question


class QuestionReader:
    """llm.read / llm.word / llm.semantic as used by ChatRetriever. Failures return None / [] so rules stay the source of truth."""

    def __init__(self, client: LlmClient):
        self.client = client

    def read(self, question: str, index=None) -> Optional[dict]:
        try:
            raw = self.client.chat([
                {"role": "system", "content": READ_SYSTEM},
                {"role": "user", "content": _user_with_snapshot(question, index)},
            ], max_tokens=220)
        except LlmError:
            return None
        obj = _json_object(raw)
        if not obj:
            return None
        intent = obj.get("intent")
        mentions = _str_list(obj.get("mentions"))
        aliases = _str_list(obj.get("aliases"))
        if intent not in INTENTS or mentions is None or aliases is None:
            return None
        return {"intent": intent, "mentions": mentions, "aliases": aliases}

    def word(self, answer: dict) -> Optional[str]:
        rows = []
        for a in (answer.get("answers") or [])[:5]:
            bits = [a.get("name") or "?", f"[{a.get('type') or '?'}]"]
            if a.get("why"):
                bits.append(a["why"])
            rows.append(" ".join(bits))
        if not rows:
            return None
        user = "Rule summary: " + (answer.get("summary") or "") + "\nRows:\n- " + "\n- ".join(rows)
        try:
            text = self.client.chat([
                {"role": "system", "content": WORD_SYSTEM},
                {"role": "user", "content": user},
            ], max_tokens=80)
        except LlmError:
            return None
        text = " ".join((text or "").split())
        if not text or len(text) > 280:
            return None
        return text

    def aliases_for(self, question: str, index=None) -> list:
        try:
            raw = self.client.chat([
                {"role": "system", "content": ALIAS_SYSTEM},
                {"role": "user", "content": _user_with_snapshot(question, index)},
            ], max_tokens=160)
        except LlmError:
            return []
        obj = _json_object(raw)
        if not obj:
            return []
        return _str_list(obj.get("aliases")) or []

    def semantic(self, index, text: str) -> list:
        """Match LLM aliases (grounded in the code snapshot) against the name index."""
        aliases = self.aliases_for(text, index=index)
        if not aliases:
            return []
        by_label = {}
        for e in index.entries:
            by_label.setdefault(e.label.lower(), []).append(e)
            by_label.setdefault(e.name.lower(), []).append(e)
            by_label.setdefault(e.qualname.lower(), []).append(e)

        scored = []
        # exact label hits from the snapshot first
        for a in aliases:
            for e in by_label.get(a.lower(), []):
                scored.append((e.id, 0.58, f"llm snapshot label {a}", 1.0, len(e.label)))

        words = []
        for a in aliases:
            words.append(a)
            words += split_identifier(a)
        stems = []
        for w in words:
            s = stem(w.lower())
            if s and s not in stems:
                stems.append(s)
        if stems:
            for e in index.entries:
                bag = set(e.name_words) | set(e.qual_words) | set(e.path_words)
                if e.route:
                    bag |= set(stem(x) for x in split_identifier(e.route) if stem(x))
                hit = [s for s in stems if s in bag]
                if not hit:
                    label = (e.label or "").lower()
                    if not any(a.lower() in label or a.lower() == e.name.lower() for a in aliases):
                        continue
                    hit = stems[:1]
                share = len(hit) / max(len(stems), 1)
                score = min(0.55, 0.40 + 0.15 * share)
                scored.append((e.id, score, f"llm alias {', '.join(aliases[:4])} ~ {e.label}", share, len(e.label)))

        scored.sort(key=lambda t: (-t[1], -t[3], t[4], t[0]))
        out, seen = [], set()
        for nid, score, detail, *_ in scored:
            if nid in seen:
                continue
            seen.add(nid)
            out.append((nid, score, detail))
            if len(out) >= 8:
                break
        return out


def from_env(url: Optional[str] = None, model: Optional[str] = None, api_key: Optional[str] = None,
             key_env: str = "CHAT_RETRIEVER_LLM_KEY") -> Optional[QuestionReader]:
    """Build a QuestionReader from explicit args and/or CHAT_RETRIEVER_LLM_* environment variables. None if disabled."""
    import os
    url = url or os.environ.get("CHAT_RETRIEVER_LLM_URL") or None
    model = model or os.environ.get("CHAT_RETRIEVER_LLM_MODEL") or None
    if not url and not model:
        return None
    if not url:
        url = DEFAULT_LLM_URL
    if not model:
        model = DEFAULT_LLM_MODEL
    key = api_key if api_key is not None else (os.environ.get(key_env) or None)
    return QuestionReader(LlmClient(url, model, api_key=key))
