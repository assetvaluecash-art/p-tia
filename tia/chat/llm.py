"""Optional language-model help for Ask TIA. Off unless BOTH the operator configures a gateway and the organisation switches it on.

Operator: TIA_CHAT_LLM_URL (an OpenAI-compatible API base, e.g. https://gateway.internal/v1) and TIA_CHAT_LLM_MODEL; optional
TIA_CHAT_LLM_KEY (or TIA_CHAT_LLM_KEY_FILE) and TIA_CHAT_LLM_ALLOW_PRIVATE (http, or a private address, inside the customer network).
Organisation: `"chat": {"llm": true}` in its configuration. There is no default gateway address.

What the model is asked (each optional; a failure falls back to the rules, which stay the source of truth):
  read(question, index)   -> {"intent", "mentions", "aliases"}: used only when no phrase rule matched, and only names in the index count;
  semantic(index, text)   -> [(node id, score, detail)]: a last resolution tier, asked only when the lexical tiers found nothing;
  word(answer)            -> one sentence that rewords the rule summary (the rule summary is kept as `summary_rules`).

What is sent: the question and, as a catalogue, names, types, files and line numbers from the caller's own readable index (tia.chat.knowledge,
at most 100 lines). Never source code, evidence text or another tenant's data. Calls go through tia.netsafe (no redirects, response cap,
deadline) and the air-gap guard. Every call is recorded on the reader (`calls`) so the answer and the audit event can say what was sent.
"""
from __future__ import annotations

import json
import os
import re
import urllib.parse
from typing import Optional

from .. import airgap, metrics, netsafe
from ..credentials import env_secret
from .intent import INTENTS
from .knowledge import snapshot
from .text import split_identifier, stem

DEADLINE = 20.0                      # seconds for one call; after a failed call the others of the same question are skipped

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


class LlmError(Exception):
    """The gateway answered with an error, could not be reached, or was refused by the outbound rules."""

    def __init__(self, detail: str, outcome: str = "failed"):
        super().__init__(detail)
        self.detail = detail
        self.outcome = outcome


def config_from_env() -> Optional[dict]:
    """The operator's gateway, or None (the model is then unavailable to every organisation)."""
    url = (os.environ.get("TIA_CHAT_LLM_URL") or "").strip().rstrip("/")
    model = (os.environ.get("TIA_CHAT_LLM_MODEL") or "").strip()
    if not url or not model:
        return None
    return {"url": url, "model": model, "key": env_secret("TIA_CHAT_LLM_KEY"),
            "private_ok": os.environ.get("TIA_CHAT_LLM_ALLOW_PRIVATE", "").strip().lower() in ("1", "true", "yes")}


def describe(cfg: Optional[dict]) -> dict:
    """What a status page may show about the gateway: its host and model, never the key."""
    if not cfg:
        return {"available": False}
    return {"available": True, "host": urllib.parse.urlsplit(cfg["url"]).hostname, "model": cfg["model"]}


class LlmClient:
    """One OpenAI-compatible chat-completions gateway, reached through TIA's outbound guard."""

    def __init__(self, cfg: dict):
        u = urllib.parse.urlsplit(cfg["url"])
        if u.scheme not in ("https", "http") or not u.hostname or u.username or u.password \
                or (u.scheme == "http" and not cfg.get("private_ok")):
            raise LlmError("TIA_CHAT_LLM_URL must be an https URL without credentials (http only with TIA_CHAT_LLM_ALLOW_PRIVATE inside a "
                           "private network)", "refused")
        self.url = cfg["url"] + "/chat/completions"
        self.model = cfg["model"]
        self._key = cfg.get("key")
        self._private_ok = bool(cfg.get("private_ok"))

    def chat(self, messages: list, *, temperature: float = 0.0, max_tokens: int = 200) -> str:
        body = json.dumps({"model": self.model, "messages": messages, "temperature": temperature, "max_tokens": max_tokens}).encode()
        headers = {"Content-Type": "application/json", "User-Agent": "tia"}
        if self._key:
            headers["Authorization"] = f"Bearer {self._key}"
        try:
            status, raw = netsafe.request("POST", self.url, data=body, headers=headers, private_ok=self._private_ok, deadline=DEADLINE,
                                           timeout=DEADLINE)
        except airgap.AirGapError as e:
            raise LlmError(str(e), "refused") from e
        except netsafe.FetchError as e:
            raise LlmError(str(e)) from e
        if status >= 400:
            raise LlmError(f"the gateway answered HTTP {status}")
        try:
            data = json.loads(raw)
            return (data["choices"][0]["message"]["content"] or "").strip()
        except (ValueError, KeyError, IndexError, TypeError) as e:
            raise LlmError("the gateway answer was not a chat completion", "unusable") from e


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
    return [x.strip()[:200] for x in value[:10] if x and str(x).strip()]


def _user_with_snapshot(question: str, index=None) -> str:
    snap = snapshot(index, question) if index is not None else ""
    return snap + "\n\nQuestion: " + question if snap else question


class QuestionReader:
    """read / word / semantic as ChatRetriever uses them, for ONE question. Failures return None or [] so the rules decide; after one
    failed call the others are skipped (one slow gateway costs a question at most one deadline). `calls` lists what was attempted."""

    def __init__(self, client: LlmClient):
        self.client = client
        self.calls: list = []
        self._down = False

    def _ask(self, purpose: str, system: str, user: str, max_tokens: int) -> Optional[str]:
        sent = len(system) + len(user)
        if self._down:
            self.calls.append({"purpose": purpose, "outcome": "skipped", "chars_sent": 0})
            metrics.CHAT_LLM_CALLS.labels(purpose=purpose, outcome="skipped").inc()
            return None
        try:
            text = self.client.chat([{"role": "system", "content": system}, {"role": "user", "content": user}], max_tokens=max_tokens)
        except LlmError as e:
            self._down = True
            self.calls.append({"purpose": purpose, "outcome": e.outcome, "chars_sent": sent if e.outcome != "refused" else 0,
                               "detail": e.detail[:300]})
            metrics.CHAT_LLM_CALLS.labels(purpose=purpose, outcome=e.outcome).inc()
            return None
        self.calls.append({"purpose": purpose, "outcome": "ok", "chars_sent": sent})
        metrics.CHAT_LLM_CALLS.labels(purpose=purpose, outcome="ok").inc()
        return text

    def _unusable(self) -> None:
        self.calls[-1]["outcome"] = "unusable"

    def read(self, question: str, index=None) -> Optional[dict]:
        raw = self._ask("read", READ_SYSTEM, _user_with_snapshot(question, index), 220)
        if raw is None:
            return None
        obj = _json_object(raw)
        intent = (obj or {}).get("intent")
        mentions, aliases = _str_list((obj or {}).get("mentions")), _str_list((obj or {}).get("aliases"))
        if not obj or intent not in INTENTS or mentions is None or aliases is None:
            self._unusable()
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
        text = self._ask("word", WORD_SYSTEM, "Rule summary: " + (answer.get("summary") or "") + "\nRows:\n- " + "\n- ".join(rows), 80)
        if text is None:
            return None
        text = " ".join(text.split())
        if not text or len(text) > 280:
            self._unusable()
            return None
        return text

    def aliases_for(self, question: str, index=None) -> list:
        raw = self._ask("aliases", ALIAS_SYSTEM, _user_with_snapshot(question, index), 160)
        if raw is None:
            return []
        obj = _json_object(raw)
        got = _str_list((obj or {}).get("aliases")) if obj else None
        if not got:
            self._unusable()
            return []
        return got

    def semantic(self, index, text: str) -> list:
        """The model's aliases (grounded in the snapshot) matched against the name index: only components the caller can read."""
        aliases = self.aliases_for(text, index=index)
        if not aliases:
            return []
        by_label: dict = {}
        for e in index.entries:
            for k in (e.label.lower(), e.name.lower(), e.qualname.lower()):
                by_label.setdefault(k, []).append(e)
        scored = []
        for a in aliases:                                    # exact label hits from the snapshot first
            for e in by_label.get(a.lower(), []):
                scored.append((e.id, 0.58, f"language model: the label {a}", 1.0, len(e.label)))
        stems = []
        for w in [x for a in aliases for x in [a, *split_identifier(a)]]:
            s = stem(w.lower())
            if s and s not in stems:
                stems.append(s)
        if stems:
            for e in index.entries:
                bag = set(e.name_words) | set(e.qual_words) | set(e.path_words)
                if e.route:
                    bag |= {stem(x) for x in split_identifier(e.route) if stem(x)}
                hit = [s for s in stems if s in bag]
                if not hit:
                    label = (e.label or "").lower()
                    if not any(a.lower() in label or a.lower() == e.name.lower() for a in aliases):
                        continue
                    hit = stems[:1]
                share = len(hit) / max(len(stems), 1)
                scored.append((e.id, min(0.55, 0.40 + 0.15 * share), f"language model: {', '.join(aliases[:4])} ~ {e.label}", share,
                               len(e.label)))
        scored.sort(key=lambda t: (-t[1], -t[3], t[4], t[0]))
        out, seen = [], set()
        for nid, score, detail, *_ in scored:
            if nid not in seen:
                seen.add(nid)
                out.append((nid, score, detail))
            if len(out) >= 8:
                break
        return out


def reader(cfg: Optional[dict]) -> Optional[QuestionReader]:
    """A reader for one question, or None when no gateway is configured. A gateway URL the outbound rules refuse gives a reader whose
    first call records the refusal (so the answer says why the model did not help) and makes no connection."""
    if not cfg:
        return None
    try:
        return QuestionReader(LlmClient(cfg))
    except LlmError as e:
        return QuestionReader(_Refused(e))


class _Refused:
    def __init__(self, err: LlmError):
        self.err = err

    def chat(self, *a, **k):
        raise self.err
