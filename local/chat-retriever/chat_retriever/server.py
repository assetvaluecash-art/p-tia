"""The chat service: one page and one route, on the standard library's HTTP server (no extra dependency).

    GET  /            the chat page
    GET  /health      {"status": "ok", "tia": <address>}
    POST /chat        {"question", "context"?, "component"?, "top_n"?, "repository"?}  ->  the answer of ChatRetriever.ask

The service keeps no conversation: the page sends back the `context` of the previous answer, which is how "and its tests?" knows
what "its" is. The caller's Authorization header is passed on to TIA, so TIA's permissions decide what each caller sees; the name
index is cached per caller for the same reason.

It listens on 127.0.0.1 unless told otherwise. It has no sign-in of its own: when it is started with a token of its own (TIA_TOKEN),
everyone who can reach its port asks TIA with that token. Do not bind it to a shared network with such a token.
"""
from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Optional

from .engine import ChatRetriever
from .index import IndexCache
from .settings import Settings
from .tia_client import TiaClient, TiaError

PAGE = Path(__file__).resolve().parent / "web" / "index.html"
MAX_BODY = 64 * 1024
LOOPBACK = ("127.0.0.1", "localhost", "::1")


def make_handler(tia_url: str, settings: Settings, timeout: float = 30.0, llm=None, default_token: Optional[str] = None,
                 allowed_hosts: Optional[tuple] = None, client_factory=None):
    cache = IndexCache()
    make_client = client_factory or (lambda token: TiaClient(tia_url, token=token, timeout=timeout))

    class Handler(BaseHTTPRequestHandler):
        server_version = "chat-retriever"
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):                    # one line per request, without the body (a question may be sensitive)
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

        def _send(self, status: int, body: bytes, ctype: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; "
                                                        "frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, status: int, obj: dict) -> None:
            self._send(status, json.dumps(obj).encode(), "application/json")

        def _host_ok(self) -> bool:
            """On a loopback address only requests addressed to it are served (a page elsewhere cannot reach it by a made-up name)."""
            if allowed_hosts is None:
                return True
            host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
            return host in allowed_hosts

        def do_GET(self):                                     # noqa: N802
            if not self._host_ok():
                return self._json(403, {"error": "this address is not served"})
            path = self.path.split("?", 1)[0]
            if path == "/":
                return self._send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
            if path == "/health":
                return self._json(200, {"status": "ok", "tia": tia_url, "llm": llm is not None})
            return self._json(404, {"error": "not found"})

        def do_POST(self):                                    # noqa: N802
            if not self._host_ok():
                return self._json(403, {"error": "this address is not served"})
            if self.path.split("?", 1)[0] != "/chat":
                return self._json(404, {"error": "not found"})
            if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
                return self._json(415, {"error": "send JSON (Content-Type: application/json)"})
            try:
                length = int(self.headers.get("Content-Length") or "")
            except ValueError:
                return self._json(411, {"error": "Content-Length is required"})
            if not 0 < length <= MAX_BODY:
                return self._json(413, {"error": f"the request must be 1 to {MAX_BODY} bytes"})
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                return self._json(400, {"error": "the body is not JSON"})
            if not isinstance(body, dict) or not isinstance(body.get("question"), str):
                return self._json(400, {"error": "give {\"question\": \"...\"}"})
            unknown = sorted(set(body) - {"question", "context", "component", "top_n", "repository"})
            if unknown:
                return self._json(400, {"error": f"unknown field(s): {', '.join(unknown)}"})
            context, component, top_n, repository = body.get("context"), body.get("component"), body.get("top_n"), body.get("repository")
            if context is not None and not isinstance(context, dict):
                return self._json(400, {"error": "context must be the context of a previous answer"})
            if any(x is not None and not isinstance(x, str) for x in (component, repository)):
                return self._json(400, {"error": "component and repository must be text"})
            if top_n is not None and (not isinstance(top_n, int) or isinstance(top_n, bool) or not 1 <= top_n <= 20):
                return self._json(400, {"error": "top_n must be a whole number from 1 to 20"})
            auth = self.headers.get("Authorization") or ""
            token = auth[7:].strip() if auth.lower().startswith("bearer ") else default_token
            client = make_client(token)
            try:
                out = ChatRetriever(client, settings, cache=cache, llm=llm).ask(
                    body["question"], top_n=top_n, repository=repository, context=context, component=component)
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except TiaError as e:
                if e.status in (401, 403):
                    return self._json(e.status, {"error": f"TIA refused the request: {e.detail}"})
                return self._json(502, {"error": str(e)})
            finally:
                client.close()
            return self._json(200, out)

    return Handler


def serve(tia_url: str, host: str = "127.0.0.1", port: int = 8790, settings: Optional[Settings] = None, timeout: float = 30.0,
          llm=None, default_token: Optional[str] = None) -> None:
    loopback = host in LOOPBACK
    if not loopback:
        print(f"warning: listening on {host}: this service has no sign-in of its own"
              + ("; everyone who can reach it asks TIA with the token it was started with" if default_token else ""), file=sys.stderr)
    handler = make_handler(tia_url, settings or Settings(), timeout, llm, default_token, LOOPBACK if loopback else None)
    httpd = ThreadingHTTPServer((host, port), handler)
    httpd.daemon_threads = True
    print(f"chat retriever on http://{host}:{port}  (TIA: {tia_url})", file=sys.stderr)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
