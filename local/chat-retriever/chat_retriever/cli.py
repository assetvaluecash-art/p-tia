"""Command line.

    python -m chat_retriever ask "who uses the job client?" --tia http://192.168.68.17:9080
    python -m chat_retriever serve --tia http://192.168.68.17:9080            # the chat page on http://127.0.0.1:8790
    python -m chat_retriever eval --tia http://192.168.68.17:9080             # the golden set, against the live graph
    python -m chat_retriever eval --replay tests/fixtures/kfabric.json.gz     # the same, from the recording

The TIA address may come from CHAT_RETRIEVER_TIA. A token is read from the environment variable named by --token-env (TIA_TOKEN by
default), never from the command line, so it does not end up in the shell history.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Optional

from .engine import ChatRetriever
from .settings import Settings
from .tia_client import RecordingClient, ReplayClient, TiaClient, TiaError

HERE = Path(__file__).resolve().parent.parent
GOLDEN = HERE / "golden" / "kfabric_questions.yaml"


def _where(a: dict) -> str:
    return f"{a['file']}:{a['line']}" if a.get("file") and a.get("line") else (a.get("file") or "")


def render(out: dict) -> str:
    """The answer as text for a terminal."""
    i = out["intent"] or {}
    how = {"rule": f"phrase \"{i.get('matched')}\"", "anchor": i.get("matched"), "default": "no phrase recognised: the default",
           "given": "given by the caller", "llm": "read by the language model"}.get(i.get("how"), i.get("how"))
    lines = [f"Question    {out['question']}", f"Read as     {i.get('value')}  ({how})"]
    for n, c in enumerate(out["resolved"]):
        lines.append(f"{'Component' if n == 0 else '         '}   {c['name']}  [{c['type']}]  {_where(c)}")
        lines.append(f"            matched by {c['match']} {c['score']:.2f}: {c['detail']}")
    lines += ["", out["summary"] or f"status: {out['status']}", ""]
    for a in out["answers"]:
        lines.append(f"{a['rank']:2}. {a['score']:.2f}  {a['name']}  [{a['type']}]  {_where(a)}")
        lines.append(f"     {a['why']}")
        facts = [a["evidence_status"]] if a.get("evidence_status") else []
        if a.get("depth"):
            facts.append(f"depth {a['depth']}")
        if len(out["resolved"]) > 1 and a.get("component"):
            facts.append(f"for {a['component']}")
        parts = "  ".join(f"{k} {v:.2f}" if isinstance(v, float) else f"{k} {v}" for k, v in a["parts"].items())
        lines.append(f"     {' | '.join(facts + [parts])}")
        for t in a.get("text") or []:
            lines.append(f"       {t}")
    if out["alternatives"]:
        lines += ["", "Choose one of these (ask again with --component <node id>):" if out["status"] == "needs_choice" else "Could also mean:"]
        lines += [f"  - {c['name']}  [{c['type']}]  {_where(c)}  ({c['match']} {c['score']:.2f})\n      {c['node']}" for c in out["alternatives"]]
    for title, key in (("Notes", "notes"), ("Limits (what TIA could not see)", "limits")):
        if out[key]:
            lines += ["", f"{title}:"] + [f"  - {x}" for x in out[key]]
    lines += ["", f"Graph version {out['graph_version']}"]
    return "\n".join(lines)


def _settings(args) -> Settings:
    s = Settings.from_file(args.config) if getattr(args, "config", None) else Settings()
    return s.with_(top_n=getattr(args, "top", None))


def _client(args, cls=TiaClient) -> TiaClient:
    url = args.tia or os.environ.get("CHAT_RETRIEVER_TIA")
    if not url:
        raise SystemExit("give TIA's address: --tia http://host:port (or set CHAT_RETRIEVER_TIA)")
    return cls(url, token=os.environ.get(args.token_env) or None, timeout=args.timeout)


def _llm(args):
    """Phase 5 reader: --llm, or --llm-url/--llm-model, or CHAT_RETRIEVER_LLM_URL / _MODEL / _KEY (see llm.py)."""
    from .llm import DEFAULT_LLM_MODEL, DEFAULT_LLM_URL, from_env
    want = bool(getattr(args, "llm", False) or getattr(args, "llm_url", None) or getattr(args, "llm_model", None)
                or os.environ.get("CHAT_RETRIEVER_LLM_URL") or os.environ.get("CHAT_RETRIEVER_LLM_MODEL"))
    if not want:
        return None
    url = getattr(args, "llm_url", None) or os.environ.get("CHAT_RETRIEVER_LLM_URL") or (DEFAULT_LLM_URL if args.llm else None)
    model = getattr(args, "llm_model", None) or os.environ.get("CHAT_RETRIEVER_LLM_MODEL") or (DEFAULT_LLM_MODEL if args.llm else None)
    if not (url and model):
        raise SystemExit("LLM needs a URL and a model: pass --llm, or --llm-url and --llm-model, or set CHAT_RETRIEVER_LLM_URL and CHAT_RETRIEVER_LLM_MODEL")
    reader = from_env(url, model, key_env=args.llm_key_env)
    if reader is None:
        raise SystemExit("could not build the LLM client")
    return reader


def _common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--tia", help="TIA's address, e.g. http://192.168.68.17:9080")
    p.add_argument("--token-env", default="TIA_TOKEN", help="name of the environment variable holding a TIA token (default TIA_TOKEN)")
    p.add_argument("--timeout", type=float, default=30.0)
    p.add_argument("--config", help="a YAML file of settings (weights, margin, top_n...)")
    p.add_argument("--llm", action="store_true",
                   help="enable phase-5 LLM (defaults: POC LiteLLM :8088 / LITE_TEXT; key from CHAT_RETRIEVER_LLM_KEY)")
    p.add_argument("--llm-url", help="OpenAI-compatible gateway (or CHAT_RETRIEVER_LLM_URL); question text and code names are sent to it")
    p.add_argument("--llm-model", help="model at --llm-url (or CHAT_RETRIEVER_LLM_MODEL), e.g. LITE_TEXT")
    p.add_argument("--llm-key-env", default="CHAT_RETRIEVER_LLM_KEY", help="environment variable holding the gateway key")


def main(argv: Optional[list] = None) -> int:
    ap = argparse.ArgumentParser(prog="chat_retriever", description="Free-text questions over the TIA code graph.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("ask", help="ask one question")
    a.add_argument("question")
    _common(a)
    a.add_argument("--top", type=int, help="how many answers (default 5)")
    a.add_argument("--repo", help="limit the question to one repository")
    a.add_argument("--component", help="a node id chosen from the alternatives of an earlier answer")
    a.add_argument("--intent", help="override the question type")
    a.add_argument("--json", action="store_true", help="print the whole answer as JSON")
    s = sub.add_parser("serve", help="the chat page and POST /chat")
    _common(s)
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8790)
    e = sub.add_parser("eval", help="measure on the golden set")
    _common(e)
    e.add_argument("--golden", default=str(GOLDEN))
    e.add_argument("--top", type=int)
    e.add_argument("--record", help="also save TIA's answers to this file (.json.gz), for tests without a server")
    e.add_argument("--replay", help="answer from a recording instead of a server")
    e.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    try:
        if args.cmd == "ask":
            out = ChatRetriever(_client(args), _settings(args), llm=_llm(args)).ask(
                args.question, repository=args.repo, component=args.component, intent=args.intent)
            print(json.dumps(out, indent=2) if args.json else render(out))
            return 0 if out["status"] in ("ok", "ambiguous") else 2
        if args.cmd == "serve":
            from .server import serve
            url = args.tia or os.environ.get("CHAT_RETRIEVER_TIA")
            if not url:
                raise SystemExit("give TIA's address: --tia http://host:port (or set CHAT_RETRIEVER_TIA)")
            serve(url, args.host, args.port, _settings(args), timeout=args.timeout, llm=_llm(args),
                  default_token=os.environ.get(args.token_env) or None)
            return 0
        from . import evaluate
        golden = evaluate.load(args.golden)
        client = ReplayClient(args.replay) if args.replay else _client(args, RecordingClient if args.record else TiaClient)
        settings = _settings(args)
        report = evaluate.run(ChatRetriever(client, settings, llm=_llm(args)), golden)
        if args.record:
            n = client.save(args.record)
            print(f"recorded {n} TIA answers in {args.record}", file=sys.stderr)
        print(json.dumps(report, indent=2) if args.json else evaluate.render(report, settings.top_n))
        return 0
    except TiaError as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    except (ValueError, LookupError) as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
