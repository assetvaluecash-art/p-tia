"""Capability knowledge base: the business spine as a small RAG index, per industry.

Layering (unchanged by this module):
  * config/canonical/model.yaml            the ontology contract, the same for every industry
  * config/industries/<industry>/ontology.yaml           the taxonomy (ProductLine/Function/SubFunction)
  * config/industries/<industry>/extraction_policy.yaml  industry examples and anti-examples

This module indexes the TAXONOMY with capability descriptions so each block can
be matched to its SubFunction (else Function). Per industry, the source is:
  1. config/industries/<industry>/capability_context.jsonl  (SME-authored; same
     record schema as the banking file) when present;
  2. for banking, kbfabric_ingest/ingest/v6_context/capability_context_v6.jsonl;
  3. otherwise the taxonomy names only (source="taxonomy_names"), until an SME
     file exists. Names-only matching is weaker than matching on definitions.

All industries live in one Weaviate class, ``CapabilitySpine``, filtered by
``industry_id`` and ``product_line``. Records are embedded once with the
ingestion embedding model (deterministic ids + content hash); later runs embed
only new or changed records. The same text is written onto the seeded Neo4j
spine nodes by ``KGWriter.pre_seed_spine``.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
import uuid
from pathlib import Path
from typing import Any

import yaml

CLASS_NAME = "CapabilitySpine"
SCHEMA_VERSION = "2"
DEFAULT_TOP_SUBFUNCTIONS = 5
DEFAULT_TOP_FUNCTIONS = 3
_EMBED_TEXT_CAP = 1600  # ~400 tokens; the embedding model truncates at 512
_UUID_NAMESPACE = uuid.UUID("6f1d5b2e-8c1b-4d0e-9a57-0c6a3f7e2b11")

_HERE = Path(__file__).resolve().parent
_INDUSTRIES_DIR = Path(__file__).resolve().parents[3] / "config" / "industries"
_BANKING_FILE = _HERE / "capability_context_v6.jsonl"
# Persisted ontology ids that differ from industry folder names (as IndustryConfigLoader).
_INDUSTRY_ALIASES = {"enterprise_banking": "banking"}

_PROPERTIES = [
    ("record_id", "Capability record id"),
    ("industry_id", "Industry whose taxonomy holds this capability"),
    ("source", "capability_context (described) or taxonomy_names (names only)"),
    ("level", "ProductLine, Function or SubFunction"),
    ("name", "Exact spine name (use as spine_node)"),
    ("product_line", "Owning product line"),
    ("function", "Owning Function (SubFunction records)"),
    ("domain", "Taxonomy domain id"),
    ("path", "ProductLine / Function / SubFunction"),
    ("definition", "Capability definition"),
    ("disambiguation", "Where similar work parks instead"),
    ("excludes", "Function 'not this' boundary"),
    ("context_text", "Full capability context text"),
    ("content_hash", "sha256 of the embedded text and model"),
    ("schema_version", "CapabilitySpine schema version"),
]
_EXACT_MATCH_FIELDS = {"record_id", "industry_id", "source", "level", "name", "product_line",
                       "function", "domain", "content_hash"}


def normalize_industry(industry_id: str | None) -> str | None:
    if not industry_id:
        return None
    value = str(industry_id).strip()
    return _INDUSTRY_ALIASES.get(value, value) or None


def available_industries() -> list[str]:
    if not _INDUSTRIES_DIR.is_dir():
        return ["banking"]
    return sorted(p.name for p in _INDUSTRIES_DIR.iterdir() if (p / "ontology.yaml").is_file())


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def _records_from_taxonomy(industry: str) -> list[dict[str, Any]]:
    """Names-only records built from config/industries/<industry>/ontology.yaml."""
    taxonomy = yaml.safe_load((_INDUSTRIES_DIR / industry / "ontology.yaml").read_text(encoding="utf-8")) or {}
    records: list[dict[str, Any]] = []
    for dom in taxonomy.get("domains", []) or []:
        domain = dom.get("name") or ""
        for pl in dom.get("spine") or []:
            pl_name = pl.get("ProductLine") or ""
            fns = [f.get("Function") or "" for f in pl.get("functions") or []]
            records.append({
                "id": f"{industry}:pl:{domain}/{pl_name}", "level": "ProductLine", "name": pl_name, "domain": domain,
                "path": pl_name, "functions": fns,
                "context_text": f"{pl_name} [{domain}]. Functions: " + "; ".join(fns) + ".",
            })
            for fn in pl.get("functions") or []:
                fn_name = fn.get("Function") or ""
                sfs = [str(s) for s in fn.get("subfunctions") or []]
                records.append({
                    "id": f"{industry}:fn:{domain}/{pl_name}/{fn_name}", "level": "Function", "name": fn_name,
                    "product_line": pl_name, "domain": domain, "path": f"{pl_name} / {fn_name}",
                    "subfunctions": sfs,
                    "context_text": f"{fn_name} [{pl_name}]. SubFunctions: " + "; ".join(sfs) + ".",
                })
                for sf in sfs:
                    records.append({
                        "id": f"{industry}:sf:{domain}/{pl_name}/{fn_name}/{sf}", "level": "SubFunction", "name": sf,
                        "function": fn_name, "product_line": pl_name, "domain": domain,
                        "path": f"{pl_name} / {fn_name} / {sf}",
                        "context_text": f"{sf} [{fn_name}]. Part of {fn_name} in the {pl_name} product line.",
                    })
    return records


_RECORDS_CACHE: dict[str, list[dict[str, Any]]] = {}
_RECORDS_LOCK = threading.Lock()


def load_records(industry: str | None = None) -> list[dict[str, Any]]:
    """Capability records for one industry (or every industry when None).

    Each record carries ``industry_id`` and ``source``. Banking record ids are
    the ids of the capability file (stable vectors); other industries' ids are
    prefixed with the industry.
    """
    industries = [normalize_industry(industry)] if industry else available_industries()
    out: list[dict[str, Any]] = []
    for ind in industries:
        with _RECORDS_LOCK:
            cached = _RECORDS_CACHE.get(ind)
        if cached is None:
            sme_file = _INDUSTRIES_DIR / ind / "capability_context.jsonl"
            if sme_file.is_file():
                raw, source = _read_jsonl(sme_file), "capability_context"
            elif ind == "banking" and _BANKING_FILE.is_file():
                raw, source = _read_jsonl(_BANKING_FILE), "capability_context"
            elif (_INDUSTRIES_DIR / ind / "ontology.yaml").is_file():
                raw, source = _records_from_taxonomy(ind), "taxonomy_names"
            else:
                raw, source = [], "missing"
            cached = []
            for rec in raw:
                rec = dict(rec)
                if ind != "banking" and not str(rec["id"]).startswith(f"{ind}:"):
                    rec["id"] = f"{ind}:{rec['id']}"
                rec["industry_id"], rec["source"] = ind, source
                cached.append(rec)
            with _RECORDS_LOCK:
                _RECORDS_CACHE[ind] = cached
        out.extend(cached)
    return out


_INDEX_CACHE: dict[str, tuple] = {}


def _index(industry: str | None):
    """Lookups for one industry (a product line name may exist in several domains).

    Returns (product_lines by (domain, name), functions by (domain, product_line, name),
    first domain of each product line name).
    """
    key = normalize_industry(industry) or "*"
    cached = _INDEX_CACHE.get(key)
    if cached is not None:
        return cached
    records = load_records(industry)
    pls, pl_domain = {}, {}
    for rec in records:
        if rec.get("level") == "ProductLine":
            dom = str(rec.get("domain") or "")
            pls[(dom, rec["name"])] = rec
            pl_domain.setdefault(rec["name"], dom)
    fns = {}
    for rec in records:
        if rec.get("level") == "Function":
            dom = str(rec.get("domain") or pl_domain.get(rec.get("product_line") or "", ""))
            fns[(dom, rec.get("product_line"), rec["name"])] = rec
    _INDEX_CACHE[key] = (pls, fns, pl_domain)
    return _INDEX_CACHE[key]


def _domain_of(record: dict[str, Any]) -> str:
    if record.get("domain"):
        return str(record["domain"])
    _, _, pl_domain = _index(record.get("industry_id"))
    return str(pl_domain.get(record.get("product_line") or "") or "")


def embedding_text(record: dict[str, Any]) -> str:
    """Text embedded for one capability (name, scope, definition, objects, aliases)."""
    level = record.get("level")
    if level == "SubFunction" or record.get("source") == "taxonomy_names":
        text = record.get("context_text") or record.get("name") or ""
    else:
        parts = [f"{record.get('name')} [{record.get('product_line') or record.get('domain') or ''}]."]
        if record.get("definition"):
            parts.append(str(record["definition"]))
        for key, label in (("includes", "Includes"), ("business_objects", "Business objects"), ("aliases", "Also called")):
            values = record.get(key) or []
            if values:
                parts.append(f"{label}: " + "; ".join(str(v) for v in values) + ".")
        if level == "ProductLine" and not record.get("definition"):
            parts.append(record.get("context_text") or "")
        text = " ".join(parts)
    return " ".join(text.split())[:_EMBED_TEXT_CAP]


def record_uuid(record: dict[str, Any]) -> str:
    return str(uuid.uuid5(_UUID_NAMESPACE, f"capability:{record['id']}"))


def content_hash(record: dict[str, Any], model_name: str) -> str:
    return hashlib.sha256(f"{model_name}\n{embedding_text(record)}".encode("utf-8")).hexdigest()


def _record_properties(record: dict[str, Any], model_name: str) -> dict[str, Any]:
    excludes = record.get("excludes") or []
    return {
        "record_id": str(record["id"]),
        "industry_id": record.get("industry_id") or "",
        "source": record.get("source") or "",
        "level": record.get("level") or "",
        "name": record.get("name") or "",
        "product_line": record.get("product_line") or (record.get("name") if record.get("level") == "ProductLine" else ""),
        "function": record.get("function") or "",
        "domain": _domain_of(record),
        "path": record.get("path") or "",
        "definition": record.get("definition") or "",
        "disambiguation": record.get("disambiguation") or record.get("parking_rule_and_disambiguation") or "",
        "excludes": "; ".join(str(x) for x in excludes),
        "context_text": record.get("context_text") or "",
        "content_hash": content_hash(record, model_name),
        "schema_version": SCHEMA_VERSION,
    }


def _property_spec(name: str, desc: str) -> dict[str, Any]:
    return {
        "name": name,
        "dataType": ["text"],
        "description": desc,
        "tokenization": "field" if name in _EXACT_MATCH_FIELDS else "word",
    }


class CapabilityStore:
    """Weaviate-backed capability index (weaviate-client v3 API)."""

    def __init__(self, client: Any, embedder: Any, *, model_name: str, logger: Any = None):
        self.client = client
        self.embedder = embedder
        self.model_name = model_name
        self.logger = logger

    # -- schema / load -----------------------------------------------------

    def _class_schema(self) -> dict[str, Any] | None:
        schema = self.client.schema.get()
        return next((c for c in schema.get("classes", []) or [] if c.get("class") == CLASS_NAME), None)

    def _create_class(self) -> None:
        self.client.schema.create_class({
            "class": CLASS_NAME,
            "description": "Business capability taxonomy (ProductLine / Function / SubFunction) per industry, for per-block anchoring",
            "vectorizer": "none",
            "vectorIndexConfig": {"distance": "cosine"},
            "properties": [_property_spec(n, d) for n, d in _PROPERTIES],
        })

    def _add_missing_properties(self, existing_class: dict[str, Any]) -> None:
        have = {p.get("name") for p in existing_class.get("properties", []) or []}
        for name, desc in _PROPERTIES:
            if name not in have:
                self.client.schema.property.create(CLASS_NAME, _property_spec(name, desc))

    def _existing(self, page_size: int = 1000) -> dict[str, dict[str, str]]:
        """Every stored object's metadata, read page by page with a cursor.

        Never treats a failed query as "nothing stored": a single query above
        Weaviate's QUERY_MAXIMUM_RESULTS (default 10,000) returns an error and
        no data, which previously made ensure() re-embed the whole index.
        """
        out: dict[str, dict[str, str]] = {}
        after = None
        while True:
            query = (
                self.client.query.get(CLASS_NAME, ["content_hash", "industry_id", "source", "schema_version"])
                .with_additional(["id"])
                .with_limit(page_size)
            )
            if after:
                query = query.with_after(after)
            result = query.do()
            errors = (result or {}).get("errors")
            if errors:
                raise RuntimeError(f"CapabilitySpine read failed: {errors}")
            rows = ((result or {}).get("data") or {}).get("Get", {}).get(CLASS_NAME) or []
            for row in rows:
                out[row["_additional"]["id"]] = row
            if len(rows) < page_size:
                return out
            after = rows[-1]["_additional"]["id"]

    def ensure(self, *, batch_size: int = 32) -> dict[str, int]:
        """Create/upgrade the class, embed new or changed records, patch metadata-only changes."""
        records = load_records()
        existing_class = self._class_schema()
        if existing_class is None:
            self._create_class()
            existing: dict[str, dict[str, str]] = {}
        else:
            self._add_missing_properties(existing_class)
            existing = self._existing()

        wanted = {record_uuid(r): r for r in records}
        to_embed, to_patch = [], []
        for uid, rec in wanted.items():
            row = existing.get(uid)
            if row is None or row.get("content_hash") != content_hash(rec, self.model_name):
                to_embed.append(rec)
            elif (row.get("industry_id") or "") != rec["industry_id"] or (row.get("schema_version") or "") != SCHEMA_VERSION:
                to_patch.append(rec)
        stale = [uid for uid in existing if uid not in wanted]

        for i in range(0, len(to_embed), batch_size):
            chunk = to_embed[i : i + batch_size]
            vectors = self.embedder.encode([embedding_text(r) for r in chunk])
            with self.client.batch as batch:
                for record, vector in zip(chunk, vectors):
                    batch.add_data_object(
                        _record_properties(record, self.model_name),
                        CLASS_NAME,
                        uuid=record_uuid(record),
                        vector=vector,
                    )
        for record in to_patch:  # same text, same vector: update properties only
            self.client.data_object.update(
                _record_properties(record, self.model_name), CLASS_NAME, record_uuid(record),
            )
        for uid in stale:
            self.client.data_object.delete(uid, class_name=CLASS_NAME)

        by_industry: dict[str, int] = {}
        for rec in records:
            by_industry[rec["industry_id"]] = by_industry.get(rec["industry_id"], 0) + 1
        stats = {
            "records": len(records),
            "embedded": len(to_embed),
            "patched": len(to_patch),
            "unchanged": len(records) - len(to_embed) - len(to_patch),
            "deleted": len(stale),
            **{f"records_{k}": v for k, v in sorted(by_industry.items())},
        }
        if self.logger is not None:
            self.logger.info("capability_store.ensure", **stats)
        return stats

    # -- search ------------------------------------------------------------

    def _near(self, vector, *, product_line: str, level: str, limit: int, industry: str | None,
              domain: str | None = None):
        operands = [
            {"path": ["product_line"], "operator": "Equal", "valueText": product_line},
            {"path": ["level"], "operator": "Equal", "valueText": level},
        ]
        if industry:
            operands.append({"path": ["industry_id"], "operator": "Equal", "valueText": industry})
        if domain:
            operands.append({"path": ["domain"], "operator": "Equal", "valueText": domain})
        props = ["record_id", "industry_id", "source", "level", "name", "product_line", "function",
                 "domain", "definition", "disambiguation", "excludes", "context_text"]
        result = (
            self.client.query.get(CLASS_NAME, props)
            .with_near_vector({"vector": vector})
            .with_where({"operator": "And", "operands": operands})
            .with_limit(limit)
            .with_additional(["distance"])
            .do()
        )
        errors = (result or {}).get("errors")
        if errors:
            raise RuntimeError(f"CapabilitySpine query failed: {errors}")
        rows = ((result or {}).get("data") or {}).get("Get", {}).get(CLASS_NAME) or []
        for row in rows:
            distance = float((row.get("_additional") or {}).get("distance") or 0.0)
            row["similarity"] = round(1.0 - distance, 4)
            row.pop("_additional", None)
        return rows

    def search(
        self,
        product_line: str,
        text: str,
        *,
        industry: str | None = None,
        domain: str | None = None,
        top_subfunctions: int = DEFAULT_TOP_SUBFUNCTIONS,
        top_functions: int = DEFAULT_TOP_FUNCTIONS,
    ) -> dict[str, list[dict[str, Any]]]:
        """Closest SubFunctions and Functions of ``product_line`` (in ``industry``/``domain``) for ``text``."""
        industry = normalize_industry(industry)
        vector = self.embedder.encode([text or ""])[0]
        return {
            "subfunctions": self._near(vector, product_line=product_line, level="SubFunction",
                                       limit=top_subfunctions, industry=industry, domain=domain),
            "functions": self._near(vector, product_line=product_line, level="Function",
                                    limit=top_functions, industry=industry, domain=domain),
        }


def _short(text: str, limit: int) -> str:
    text = " ".join((text or "").split())
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",;:") + " ..."


def build_retrieved_context(
    product_line: str,
    hits: dict[str, list[dict[str, Any]]],
    industry: str | None = None,
    domain: str | None = None,
) -> str:
    """Capability context for one block from retrieved hits (SubFunctions first)."""
    all_hits = (hits.get("subfunctions") or []) + (hits.get("functions") or [])
    industry = normalize_industry(industry) or next(
        (h.get("industry_id") for h in all_hits if h.get("industry_id")), None)
    pls, fn_index, pl_domain = _index(industry)
    domain = domain or next((h.get("domain") for h in all_hits if h.get("domain")), None) \
        or pl_domain.get(product_line, "")
    pl = pls.get((domain, product_line)) or {}
    names_only = any(h.get("source") == "taxonomy_names"
                     for h in (hits.get("subfunctions") or []) + (hits.get("functions") or []))
    lines = [
        f"PRODUCT LINE: {product_line} [{pl.get('domain', '') or domain}]. Candidate capabilities retrieved for this "
        "block by similarity, most similar first. spine_node must be one of these exact names: the "
        "SubFunction that fits; if no SubFunction fits but a Function does, that Function; otherwise \"\"."
    ]
    if names_only:
        lines.append("(This industry has no capability descriptions yet; candidates were matched on names only.)")
    sub_hits = hits.get("subfunctions") or []
    for hit in sub_hits:
        lines.append(
            f"SUBFUNCTION: {hit['name']} [Function: {hit.get('function', '')}] "
            f"(similarity {hit.get('similarity', 0):.2f}): {_short(hit.get('context_text') or hit.get('definition') or '', 1300)}"
        )
    functions: list[dict[str, Any]] = list(hits.get("functions") or [])
    seen = {f["name"] for f in functions}
    for hit in sub_hits:  # every SubFunction's own Function is a valid fallback
        parent = hit.get("function") or ""
        rec = fn_index.get((domain, product_line, parent))
        if parent and parent not in seen and rec:
            functions.append({
                "name": parent, "definition": rec.get("definition") or rec.get("context_text") or "",
                "excludes": "; ".join(rec.get("excludes") or []), "similarity": None,
            })
            seen.add(parent)
    for fn in functions:
        sim = fn.get("similarity")
        sim_text = f" (similarity {sim:.2f})" if isinstance(sim, (int, float)) else " (parent of a candidate)"
        line = f"FUNCTION: {fn['name']}{sim_text}: {_short(fn.get('definition') or fn.get('context_text') or '', 420)}"
        excludes = [x.strip() for x in str(fn.get("excludes") or "").split(";") if x.strip()]
        if excludes:
            line += " NOT THIS: " + "; ".join(excludes[:4])
        lines.append(line)
    return "\n".join(lines)


# -- process-wide singleton used by the prompt builders ---------------------

_STORE: CapabilityStore | None = None
_STORE_ERROR: str | None = None
_STORE_LOCK = threading.Lock()


def rag_enabled() -> bool:
    return (os.environ.get("KBFABRIC_CAPABILITY_RAG", "on").strip().lower() not in {"0", "off", "false", "no"})


def get_capability_store() -> CapabilityStore:
    """Create (once per process) the store and make sure the index is loaded.

    Raises when Weaviate or the embedding model is unavailable; the caller then
    falls back to the static priority layout and logs a warning.
    """
    global _STORE, _STORE_ERROR
    with _STORE_LOCK:
        if _STORE is not None:
            return _STORE
        if _STORE_ERROR is not None:
            raise RuntimeError(_STORE_ERROR)
        try:
            import weaviate
            from custom_ml.embeddings import EmbeddingsClient

            from kbfabric_ingest.ingest.config import get_app_config
            from kbfabric_ingest.utils.logger import get_logger

            config = get_app_config()
            wcfg = config.get("weaviate", {}) or {}
            url = wcfg.get("url") or "http://localhost:8080"
            api_key = wcfg.get("api_key")
            kwargs: dict[str, Any] = {}
            if api_key:
                kwargs["auth_client_secret"] = weaviate.AuthApiKey(api_key)
            timeout = wcfg.get("timeout") or {}
            if timeout:
                kwargs["timeout_config"] = (timeout.get("query_sec", 30), timeout.get("insert_sec", 60))
            client = weaviate.Client(url, **kwargs)

            embedder = EmbeddingsClient(config)
            if not getattr(embedder, "_ready", False):
                embedder.load_model()
            model_name = str((config.get("embeddings") or {}).get("model_name") or embedder.model_name)

            store = CapabilityStore(client, embedder, model_name=model_name, logger=get_logger(__name__))
            store.ensure()
            _STORE = store
            return store
        except Exception as exc:  # noqa: BLE001
            _STORE_ERROR = f"{type(exc).__name__}: {exc}"
            raise


def reset_capability_store() -> None:
    """Forget the cached store (tests, or after Weaviate comes back)."""
    global _STORE, _STORE_ERROR
    with _STORE_LOCK:
        _STORE = None
        _STORE_ERROR = None
