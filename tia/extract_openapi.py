"""OpenAPI / Swagger adapter (PRD FR-017 "external catalogs enrich and corroborate", FR-018 full comparison).

A specification file in a repository declares endpoints, request and response schemas, parameter rules, security, descriptions and error
responses. They are extracted like code-declared ones, so the same contract comparison applies to them. Where the code of the same
repository declares the same endpoint, the code wins on structure and the specification adds its description and error responses
(merged at assembly). Parsed with yaml.safe_load / json only; nothing is fetched from the network.

Plan Part B (TODO-UPGRADE.md, 10 Dec 2026):
* B1 a specification is recognised by its content (a top-level ``openapi:`` / ``swagger:`` key in the first 4 KB), whatever its name;
* B2 ``$ref`` inside the same file is resolved for parameters, request bodies and responses (schemas stay referenced by name);
* B3 ``$ref`` to another file of the repository is recorded in ``spec_refs`` with a ``ref:<path>#<pointer>`` placeholder and resolved
  at assembly (``spec_refs.resolve_spec_refs``), never here: a file's card depends only on that file;
* B4 summary, description, tags, operationId and deprecated are kept (shown, never used to match or link anything);
* B5 every 4xx / 5xx / 4XX / 5XX / default response is kept as contract, with its schema.
"""
from __future__ import annotations

import json
import posixpath
import re

import yaml

from . import EXTRACTOR_VERSION
from .models import Endpoint, RepoExtract, Schema, normalize_path

SPEC_NAME = re.compile(r"(?:^|/)(openapi|swagger)[^/]*\.(ya?ml|json)$", re.I)
SPEC_EXT = (".yaml", ".yml", ".json")
METHODS = ("get", "post", "put", "patch", "delete")
MAX_SPEC = 10 * 1024 * 1024
SNIFF_BYTES = 4096
MAX_SUMMARY, MAX_DESCRIPTION, MAX_ERROR_DESCRIPTION, MAX_TAGS = 300, 2000, 500, 20
MAX_REF_DEPTH = 32
_YAML_KEY = re.compile(r"^(openapi|swagger)\s*:", re.M)
_JSON_KEY = re.compile(r'"(openapi|swagger)"\s*:')
REF_PREFIX = "ref:"


def is_openapi_candidate(path: str) -> bool:
    """A file that may hold a specification: YAML or JSON, outside node_modules."""
    return path.lower().endswith(SPEC_EXT) and "/node_modules/" not in "/" + path


def looks_like_openapi(path: str, text: str) -> bool:
    """B1: a top-level openapi / swagger key near the top of the file (the full parse still confirms it)."""
    if not is_openapi_candidate(path) or not text:
        return False
    head = text[:SNIFF_BYTES]
    return bool(_YAML_KEY.search(head) or _JSON_KEY.search(head))      # YAML may hold JSON text: either form counts


def is_openapi_file(path: str, text: str | None = None) -> bool:
    """With the text: recognised by content. Without it (only a path is known): the name rule openapi*/swagger*."""
    if text is not None:
        return looks_like_openapi(path, text)
    return bool(SPEC_NAME.search(path)) and is_openapi_candidate(path)


def _ref_name(ref: str) -> str:
    return ref.rsplit("/", 1)[-1]


def split_ref(ref: str) -> tuple[str, str]:
    """'common.yaml#/components/schemas/Error' -> ('common.yaml', '/components/schemas/Error'); '#/x' -> ('', '/x')."""
    f, _, p = str(ref).partition("#")
    return f, p


def walk_pointer(doc, pointer: str):
    """JSON pointer (RFC 6901: ~1 is /, ~0 is ~) inside a parsed document; None when it does not exist."""
    node = doc
    for part in [p for p in pointer.split("/") if p != ""]:
        part = part.replace("~1", "/").replace("~0", "~")
        if isinstance(node, dict) and part in node:
            node = node[part]
        elif isinstance(node, list) and part.isdigit() and int(part) < len(node):
            node = node[int(part)]
        else:
            return None
    return node


def ref_target(from_file: str, file_part: str) -> str | None:
    """The repository path an external $ref points to, or None when it leaves the repository or is not a relative path (B3 rule)."""
    if not file_part or "://" in file_part or file_part.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", file_part):
        return None
    target = posixpath.normpath(posixpath.join(posixpath.dirname(from_file), file_part.replace("\\", "/")))
    return None if target.startswith("../") or target == ".." else target


class _Refs:
    """Reference handling for one specification file: local pointers are followed, others become placeholders (B2, B3)."""

    def __init__(self, spec: dict, path: str, out: RepoExtract):
        self.spec, self.path, self.out = spec, path, out

    def placeholder(self, ref: str) -> str:
        f, p = split_ref(ref)
        target = ref_target(self.path, f)
        if target is None:
            reason = f"reference {ref} leaves the repository or is not a relative path; not followed"
            if not any(u.get("reason") == reason for u in self.out.route_unknowns):
                self.out.route_unknowns.append({"file": self.path, "line": 0, "kind": "spec_ref", "reason": reason})
            return f"{REF_PREFIX}unresolved:{ref}"
        key = f"{REF_PREFIX}{target}#{p}"
        if not any(r["ref"] == key for r in self.out.spec_refs):
            self.out.spec_refs.append({"from_file": self.path, "target_path": target, "pointer": p, "ref": key})
        return key

    def schema_name(self, ref: str) -> str:
        f, p = split_ref(ref)
        return _ref_name(ref) if not f else self.placeholder(ref)

    def deref(self, node):
        """Follow local $refs (with cycle protection). -> (node, placeholder or None for an external reference)."""
        seen: set = set()
        depth = 0
        while isinstance(node, dict) and "$ref" in node and depth < MAX_REF_DEPTH:
            f, p = split_ref(node["$ref"])
            if f:
                return node, self.placeholder(node["$ref"])
            if p in seen:
                return {}, None
            seen.add(p)
            node = walk_pointer(self.spec, p)
            depth += 1
        return (node if isinstance(node, dict) else {}), None


def json_field(schema: dict, required: bool, ref_name=_ref_name) -> dict:
    """A JSON-schema property -> TIA field: type, required, multi, constraints (allowed, lengths, ranges, pattern, format)."""
    schema = schema or {}
    multi = schema.get("type") == "array"
    inner = schema.get("items") or {} if multi else schema
    t = ref_name(inner["$ref"]) if "$ref" in inner else str(inner.get("type") or "object")
    c = {}
    for k, ck in (("minLength", "min_length"), ("maxLength", "max_length"), ("minimum", "minimum"), ("maximum", "maximum"),
                  ("pattern", "pattern"), ("minItems", "min_items"), ("maxItems", "max_items"), ("multipleOf", "multiple_of")):
        src = schema if k in ("minItems", "maxItems") else inner
        if k in src and isinstance(src[k], (int, float, str)):
            c[ck] = src[k]
    for k, ck in (("exclusiveMinimum", "exclusive_minimum"), ("exclusiveMaximum", "exclusive_maximum")):
        v = inner.get(k)
        if isinstance(v, bool) and v and ("minimum" if ck == "exclusive_minimum" else "maximum") in c:   # OpenAPI 3.0 boolean form
            c[ck] = c.pop("minimum" if ck == "exclusive_minimum" else "maximum")
        elif isinstance(v, (int, float)) and not isinstance(v, bool):
            c[ck] = v
    if isinstance(inner.get("enum"), list):
        c["allowed"] = [x for x in inner["enum"] if isinstance(x, (str, int, float, bool))]
    if inner.get("format") == "email":
        c["format"] = "email"
    out = {"type": f"List[{t}]" if multi else t, "required": bool(required)}
    if multi:
        out["multi"] = True
    if inner.get("nullable"):
        out["nullable"] = True
    if c:
        out["constraints"] = c
    return out


def schema_record(name: str, s: dict, repo: str, service: str, path: str, line: int, ref_name=_ref_name) -> Schema:
    req = set(s.get("required") or [])
    props = s.get("properties") or {}
    return Schema(id=f"{service}:schema:{name}", service=service, repo=repo, name=name,
                  fields={k: json_field(v if isinstance(v, dict) else {}, k in req, ref_name) for k, v in props.items()},
                  file=path, line=line)


_schema = schema_record          # the name earlier modules used


MAX_EXAMPLE = 4000          # characters of JSON: an example is a sample, not a data dump


def _examples(resp) -> list:
    """The example bodies an OpenAPI response declares: content.<json>.example, content.<json>.examples.*.value, the schema's
    example (OpenAPI 3), or examples.<mime> (Swagger 2). Bounded in size; an $ref to an external example is not fetched."""
    if not isinstance(resp, dict):
        return []
    out = []
    for mime, c in (resp.get("content") or {}).items():
        if "json" not in str(mime) or not isinstance(c, dict):
            continue
        if "example" in c:
            out.append(c["example"])
        for ex in (c.get("examples") or {}).values():
            if isinstance(ex, dict) and "value" in ex:
                out.append(ex["value"])
        sch = c.get("schema")
        if not out and isinstance(sch, dict) and "example" in sch:
            out.append(sch["example"])
    for mime, ex in (resp.get("examples") or {}).items():               # Swagger 2
        if "json" in str(mime):
            out.append(ex)
    return [x for x in out if len(json.dumps(x, default=str)) <= MAX_EXAMPLE]


def _line_of(text: str, needle: str) -> int:
    i = text.find(needle)
    return text.count("\n", 0, i) + 1 if i >= 0 else 1


def _text(v, limit: int):
    if not isinstance(v, str) or not v.strip():
        return None
    v = " ".join(v.split())
    return v if len(v) <= limit else v[: limit - 3] + "..."


def error_status(code) -> object | None:
    """A documented error response key: 409, '4XX', '5XX' or 'default'; None for anything else (success, informational)."""
    s = str(code).strip().upper()
    if s.isdigit():
        return int(s) if int(s) >= 400 else None
    if s in ("4XX", "5XX"):
        return s
    return "default" if s == "DEFAULT" else None


def _body_schema(resp: dict):
    """The JSON body schema of a response (OpenAPI 3 content.<json>.schema, Swagger 2 schema)."""
    cont = (resp or {}).get("content") or {}
    sch = next((v.get("schema") for k, v in cont.items() if "json" in str(k) and isinstance(v, dict)), None)
    return sch if isinstance(sch, dict) else ((resp or {}).get("schema") if isinstance((resp or {}).get("schema"), dict) else None)


def extract_openapi(repo: str, service: str, path: str, text: str, strip: tuple = ()) -> RepoExtract:
    out = RepoExtract(repo=repo, service=service, commit="", extractor_version=EXTRACTOR_VERSION)
    if len(text) > MAX_SPEC:
        out.files_failed.append({"file": path, "error": "specification larger than 10 MB"})
        return out
    try:
        spec = json.loads(text) if path.lower().endswith(".json") else yaml.safe_load(text)
    except (json.JSONDecodeError, yaml.YAMLError) as e:
        out.files_failed.append({"file": path, "error": f"specification does not parse: {str(e)[:80]}"})
        return out
    if not isinstance(spec, dict) or not ("openapi" in spec or "swagger" in spec):
        out.non_python_files = 1                                       # named like a specification but is not one
        return out
    refs = _Refs(spec, path, out)
    out.files_analysed = 1
    comps = (spec.get("components") or {}).get("schemas") or spec.get("definitions") or {}
    for name, s in comps.items():
        if isinstance(s, dict):
            if isinstance(s.get("enum"), list) and s.get("type") in ("string", "integer"):
                out.enums[name] = [x for x in s["enum"] if isinstance(x, (str, int))]
            out.schemas.append(schema_record(name, s, repo, service, path, _line_of(text, f"{name}:"), refs.schema_name))
    if not isinstance(spec.get("paths"), dict):
        return out                                                     # a component library: its schemas only
    base = "" if "openapi" in spec else (spec.get("basePath") or "").rstrip("/")
    root_sec = spec.get("security")
    for p, item in spec["paths"].items():
        item, _ = refs.deref(item)
        if not isinstance(item, dict) or not str(p).startswith("/"):
            continue
        shared = item.get("parameters") or []
        for m in METHODS:
            op = item.get(m)
            if not isinstance(op, dict):
                continue
            full = base + p
            np_ = normalize_path(full, strip)
            oid = op.get("operationId") or f"{m.upper()} {full}"
            line = _line_of(text, f"{p}:")
            params, req_schema = [], None
            for raw in shared + (op.get("parameters") or []):
                prm, external = refs.deref(raw)
                if external:
                    params.append({"name": None, "in": None, "ref": external})   # resolved at assembly (B3)
                    continue
                if not isinstance(prm, dict):
                    continue
                if prm.get("in") == "body":                              # Swagger 2 body parameter
                    sch = prm.get("schema") or {}
                    req_schema = refs.schema_name(sch["$ref"]) if "$ref" in sch else None
                    continue
                if prm.get("in") not in ("path", "query", "header", "cookie"):
                    continue
                sch = prm.get("schema") or {k: v for k, v in prm.items() if k in ("type", "enum", "minimum", "maximum", "pattern", "maxLength", "minLength", "items")}
                params.append({"name": prm.get("name"), "in": prm["in"],
                               **json_field(sch, prm.get("required") or prm["in"] == "path", refs.schema_name)})
            body_obj, body_ext = refs.deref(op.get("requestBody") or {})
            if body_ext:
                req_schema = body_ext
            body = body_obj.get("content") or {}
            js = next((v.get("schema") for k, v in body.items() if "json" in k and isinstance(v, dict)), None)
            if isinstance(js, dict):
                if "$ref" in js:
                    req_schema = refs.schema_name(js["$ref"])
                elif js.get("properties"):
                    req_schema = f"{oid}Request".replace(" ", "_")
                    out.schemas.append(schema_record(req_schema, js, repo, service, path, line, refs.schema_name))
            status, resp, shape = None, None, None
            errors = []
            responses = op.get("responses") or {}
            for code, raw in sorted(responses.items(), key=lambda kv: str(kv[0])):
                r, external = refs.deref(raw)
                if str(code).startswith("2") and status is None:
                    status = int(code) if str(code).isdigit() else None
                    sch = _body_schema(r)
                    if external:
                        resp = external
                    elif isinstance(sch, dict):
                        shape = "list" if sch.get("type") == "array" else "object"
                        inner = sch.get("items") if shape == "list" else sch
                        if isinstance(inner, dict) and "$ref" in inner:
                            resp = refs.schema_name(inner["$ref"])
                    continue
                err = error_status(code)
                if err is None:
                    continue
                entry = {"status": err, "description": _text((r or {}).get("description"), MAX_ERROR_DESCRIPTION),
                         "schema": None, "file": path, "line": line}
                if external:
                    entry["schema"] = external                        # a response object in another file: resolved at assembly
                    entry["ref_kind"] = "response"
                else:
                    sch = _body_schema(r)
                    if isinstance(sch, dict):
                        inner = sch.get("items") if sch.get("type") == "array" else sch
                        if isinstance(inner, dict) and "$ref" in inner:
                            entry["schema"] = refs.schema_name(inner["$ref"])
                        elif isinstance(inner, dict) and inner.get("properties"):
                            entry["schema"] = re.sub(r"[^A-Za-z0-9_]", "_", f"{oid}_{err}_Error")
                            out.schemas.append(schema_record(entry["schema"], inner, repo, service, path, line, refs.schema_name))
                errors.append(entry)
            for code, r in responses.items():                            # example / expected responses, success and error alike
                for ex_body in _examples(refs.deref(r)[0]):
                    out.api_examples.append({"method": m.upper(), "norm_path": np_, "status": int(code) if str(code).isdigit() else None,
                                             "body": ex_body, "partial": False, "source": "openapi", "file": path,
                                             "line": _line_of(text, f"{p}:")})
            sec = op.get("security", root_sec)
            auth = sorted({f"security:{k}" + (f"[{','.join(v)}]" if v else "") for req in (sec or []) if isinstance(req, dict) for k, v in req.items()})
            tags = [str(t)[:80] for t in (op.get("tags") or []) if isinstance(t, (str, int))][:MAX_TAGS]
            doc = {"summary": _text(op.get("summary"), MAX_SUMMARY), "description": _text(op.get("description"), MAX_DESCRIPTION),
                   "tags": tags, "operation_id": op.get("operationId") if isinstance(op.get("operationId"), str) else None,
                   "file": path, "line": line}
            out.endpoints.append(Endpoint(id=f"{service}:{m.upper()} {np_}", service=service, repo=repo, method=m.upper(), path=full, norm_path=np_,
                                          handler=f"openapi:{oid}", handler_id=f"{repo}:{path}::openapi:{m.upper()} {full}", file=path,
                                          line=line, response_schema=resp, request_schemas=[req_schema] if req_schema else [],
                                          params=params, response_shape=shape, success_status=status, auth=auth, source="openapi",
                                          doc=doc if (doc["summary"] or doc["description"] or tags or doc["operation_id"]) else None,
                                          deprecated=bool(op.get("deprecated")), errors=errors))
    return out
