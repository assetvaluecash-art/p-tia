"""Config loader for KBFabric Hybrid Retriever (standalone)."""

import os
import re
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse
import yaml

BASE_DIR = Path(__file__).resolve().parents[1]
CONFIG_PATH = BASE_DIR / "config" / "kbfabric.yaml"
ONTOLOGY_PATH = BASE_DIR / "config" / "enterprise_banking_ontology.yaml"
# Same filename as ingestion manage API; override via env if mounted elsewhere.
DYNAMIC_DOMAINS_PATH = Path(
    os.environ.get(
        "KBFABRIC_DYNAMIC_DOMAINS_PATH",
        str(BASE_DIR / "config" / "dynamic_domains_for_func_coverage_agent.yaml"),
    )
)

# Prefer KF-V2 V3_* store overrides from repo-root env when present (same as ingestion).
_V3_ENV_OVERRIDES = {
    "WEAVIATE_URL": "V3_WEAVIATE_URL",
    "NEO4J_URI": "V3_NEO4J_URI",
    "NEO4J_PASSWORD": "V3_NEO4J_PASSWORD",
}

_ontology_cache: Optional[Dict[str, Any]] = None
_config_cache: Optional[Dict[str, Any]] = None
_DYNAMIC_DOMAINS_LOCK = threading.Lock()
_DOMAIN_NAME_RE = re.compile(r"^[a-z][a-z0-9_]*$")


def _configured_env_value(name: str) -> Optional[str]:
    """Return env value for a store setting; non-empty V3_* wins when mapped."""
    override_name = _V3_ENV_OVERRIDES.get(name)
    if override_name:
        override = (os.environ.get(override_name) or "").strip()
        if override:
            return override
    if name not in os.environ:
        return None
    value = os.environ[name]
    if isinstance(value, str) and not value.strip():
        return value
    return value


def load_yaml(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    return data if isinstance(data, dict) else {}


def _as_int(value: Any, default: int) -> int:
    if value is None or value == "":
        return default
    return int(value)


def _as_bool(value: Any, default: bool) -> bool:
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


def resolve_weaviate_connection(weaviate_cfg: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Resolve Weaviate HTTP/gRPC connection params from yaml + environment.

    ``WEAVIATE_URL`` is the documented override. It must also drive ``host`` /
    ``port`` / ``secure`` — the Weaviate v4 client connects via those fields,
    not the URL string. Without this, a GKE ``WEAVIATE_URL`` is ignored and
    the client still dials the LAN IP baked into ``kbfabric.yaml``.
    """
    cfg = dict(weaviate_cfg or {})
    timeout_cfg = cfg.get("timeout") or {}

    host = cfg.get("host") or "localhost"
    port = _as_int(cfg.get("port"), 8080)
    grpc_host = cfg.get("grpc_host") or host
    grpc_port = _as_int(cfg.get("grpc_port"), 50051)
    secure = _as_bool(cfg.get("secure"), False)
    grpc_secure = cfg.get("grpc_secure")
    url = (cfg.get("url") or "").strip()
    api_key = (cfg.get("api_key") or "").strip()
    query_timeout = _as_int(timeout_cfg.get("query_sec"), 30)
    init_timeout = _as_int(timeout_cfg.get("init_sec"), 10)

    env_url = (_configured_env_value("WEAVIATE_URL") or "").strip()
    if env_url:
        url = env_url

    if url:
        parsed = urlparse(url)
        if parsed.hostname:
            host = parsed.hostname
        if parsed.port:
            port = parsed.port
        elif parsed.scheme == "https":
            # Keep yaml port if set (Weaviate often stays on 8080 behind TLS).
            port = _as_int(cfg.get("port"), 443)
        if parsed.scheme == "https":
            secure = True
        elif parsed.scheme == "http":
            secure = False

    # Explicit host/port/tls env vars override the parsed URL (gRPC often
    # uses a different port, and sometimes a different hostname).
    if os.environ.get("WEAVIATE_HOST"):
        host = os.environ["WEAVIATE_HOST"].strip()
    if os.environ.get("WEAVIATE_PORT"):
        port = _as_int(os.environ.get("WEAVIATE_PORT"), port)
    if os.environ.get("WEAVIATE_SECURE"):
        secure = _as_bool(os.environ.get("WEAVIATE_SECURE"), secure)
    if os.environ.get("WEAVIATE_GRPC_HOST"):
        grpc_host = os.environ["WEAVIATE_GRPC_HOST"].strip()
    else:
        grpc_host = host
    if os.environ.get("WEAVIATE_GRPC_PORT"):
        grpc_port = _as_int(os.environ.get("WEAVIATE_GRPC_PORT"), grpc_port)
    if os.environ.get("WEAVIATE_GRPC_SECURE"):
        grpc_secure = _as_bool(os.environ.get("WEAVIATE_GRPC_SECURE"), secure)
    elif grpc_secure is None:
        grpc_secure = secure
    else:
        grpc_secure = _as_bool(grpc_secure, secure)

    if os.environ.get("WEAVIATE_API_KEY"):
        api_key = os.environ["WEAVIATE_API_KEY"].strip()
    if os.environ.get("WEAVIATE_TIMEOUT"):
        init_timeout = _as_int(os.environ.get("WEAVIATE_TIMEOUT"), init_timeout)
    if os.environ.get("WEAVIATE_INIT_TIMEOUT"):
        init_timeout = _as_int(os.environ.get("WEAVIATE_INIT_TIMEOUT"), init_timeout)

    if not url:
        scheme = "https" if secure else "http"
        url = f"{scheme}://{host}:{port}"

    return {
        "host": host,
        "port": int(port),
        "secure": bool(secure),
        "grpc_host": grpc_host,
        "grpc_port": int(grpc_port),
        "grpc_secure": bool(grpc_secure),
        "url": url,
        "api_key": api_key,
        "query_timeout": int(query_timeout),
        "init_timeout": int(init_timeout),
    }


def _apply_env_overrides(config: Dict[str, Any]) -> None:
    """Apply environment variable overrides to config."""
    wv = config.setdefault("weaviate", {})
    resolved = resolve_weaviate_connection(wv)
    wv.update({
        "url": resolved["url"],
        "host": resolved["host"],
        "port": resolved["port"],
        "secure": resolved["secure"],
        "grpc_host": resolved["grpc_host"],
        "grpc_port": resolved["grpc_port"],
        "grpc_secure": resolved["grpc_secure"],
        "api_key": resolved["api_key"],
    })
    neo4j_uri = _configured_env_value("NEO4J_URI")
    if neo4j_uri:
        config.setdefault("neo4j", {})["uri"] = neo4j_uri
    if os.environ.get("NEO4J_USER"):
        config.setdefault("neo4j", {})["user"] = os.environ["NEO4J_USER"]
    neo4j_password = _configured_env_value("NEO4J_PASSWORD")
    if neo4j_password:
        config.setdefault("neo4j", {})["password"] = neo4j_password
    if os.environ.get("OLLAMA_URL"):
        config.setdefault("ollama", {})["base_url"] = os.environ["OLLAMA_URL"]
    elif os.environ.get("OLLAMA_BASE_URL"):
        config.setdefault("ollama", {})["base_url"] = os.environ["OLLAMA_BASE_URL"]
    embedding_model = (
        os.environ.get("RAG_EMBEDDING_MODEL_NAME")
        or os.environ.get("FILE_EMBEDDING_MODEL_NAME")
        or os.environ.get("KBFABRIC_EMBEDDING_MODEL_NAME")
        or os.environ.get("OLLAMA_EMBEDDING_MODEL_NAME")
    )
    if embedding_model:
        config.setdefault("embeddings", {})["model_name"] = embedding_model.strip()


def get_app_config() -> Dict[str, Any]:
    """Return retriever config from kbfabric.yaml (cached)."""
    global _config_cache
    if _config_cache is None:
        _config_cache = load_yaml(CONFIG_PATH)
        _apply_env_overrides(_config_cache)
    return _config_cache


def get_ontology() -> Dict[str, Any]:
    """Return ontology skeleton from enterprise_banking_ontology.yaml (cached)."""
    global _ontology_cache
    if _ontology_cache is None:
        _ontology_cache = load_yaml(ONTOLOGY_PATH)
    return _ontology_cache


def clear_caches():
    """Clear all config caches. Useful for testing or config reloads."""
    global _ontology_cache, _config_cache
    _ontology_cache = None
    _config_cache = None


def get_domain_to_class() -> Dict[str, str]:
    """
    Get domain to Weaviate class name mapping from central config.

    This is the single source of truth for domain-to-class mappings.
    NO FALLBACKS - fails fast if domain not properly configured.

    Returns:
        Dict mapping domain names to store names (used for Weaviate class AND Neo4j domain_root)

    Raises:
        ValueError: If any domain lacks 'store_name' in config
    """
    config = get_app_config()
    domains = config.get("domains", {})

    if not domains:
        raise ValueError(
            "No domains defined in config. Check config/kbfabric.yaml 'domains' section."
        )

    domain_to_store = {}
    missing_store_name = []

    for domain_name, domain_info in domains.items():
        store_name = domain_info.get("store_name")
        if not store_name:
            missing_store_name.append(domain_name)
            continue
        domain_to_store[domain_name] = store_name

    if missing_store_name:
        raise ValueError(
            f"Domains missing 'store_name' in config: {missing_store_name}. "
            f"Each domain must have 'store_name' (uppercase-first, e.g., 'Consumer_retail')"
        )

    return domain_to_store


def _store_name_from_domain_name(name: str) -> str:
    """Derive Weaviate class from domain name (e.g. foo_bar -> Foo_bar)."""
    if not name:
        return ""
    return name[0].upper() + name[1:]


def load_dynamic_domains_from_disk() -> Dict[str, Any]:
    """Load func-coverage dynamic domains YAML from disk (never cached)."""
    if not DYNAMIC_DOMAINS_PATH.exists():
        return {"version": "1.0", "domains": []}
    with _DYNAMIC_DOMAINS_LOCK:
        data = load_yaml(DYNAMIC_DOMAINS_PATH)
    if not data:
        return {"version": "1.0", "domains": []}
    if not isinstance(data.get("domains"), list):
        data["domains"] = []
    return data


def _write_dynamic_domains_to_disk(data: Dict[str, Any]) -> None:
    """Atomically write this service's dynamic domains YAML under file lock."""
    DYNAMIC_DOMAINS_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": data.get("version") or "1.0",
        "domains": data.get("domains") or [],
    }
    with _DYNAMIC_DOMAINS_LOCK:
        fd, tmp_name = tempfile.mkstemp(
            prefix="dynamic_domains_",
            suffix=".yaml",
            dir=str(DYNAMIC_DOMAINS_PATH.parent),
        )
        tmp_path = Path(tmp_name)
        try:
            with open(fd, "w", encoding="utf-8") as fh:
                fh.write(
                    "# Dynamic domains for Functional Coverage Agent (hybrid-retriever).\n"
                    "# Managed via POST /domains/manage on this service (YAML only).\n"
                )
                yaml.safe_dump(
                    payload,
                    fh,
                    default_flow_style=False,
                    sort_keys=False,
                    allow_unicode=True,
                )
            tmp_path.replace(DYNAMIC_DOMAINS_PATH)
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
            raise


def get_dynamic_domain_to_class_from_disk() -> Dict[str, str]:
    """Map dynamic domain name → Weaviate class (disk read every call)."""
    data = load_dynamic_domains_from_disk()
    out: Dict[str, str] = {}
    for d in data.get("domains") or []:
        if not isinstance(d, dict):
            continue
        name = d.get("name")
        if not name or not isinstance(name, str):
            continue
        store = d.get("store_name") or _store_name_from_domain_name(name)
        out[name] = store
    return out


def is_configured_domain(domain: str) -> bool:
    """True if domain is a configured ontology/banking domain in kbfabric.yaml."""
    try:
        return domain in get_domain_to_class()
    except (ValueError, FileNotFoundError, OSError):
        return False


def validate_dynamic_domain_name(domain_name: str) -> str:
    """Normalize/validate domain_name; raise ValueError if invalid."""
    name = (domain_name or "").strip()
    if not _DOMAIN_NAME_RE.match(name):
        raise ValueError(
            "domain_name must match ^[a-z][a-z0-9_]*$ "
            f"(got {domain_name!r})"
        )
    return name


def add_dynamic_domain(
    domain_name: str,
    description: str = "",
    display_name: str | None = None,
) -> Dict[str, Any]:
    """
    Append a managed domain to this service's dynamic YAML (YAML only).

    Raises ValueError if name invalid, already dynamic, or conflicts with
    configured banking domains.
    """
    name = validate_dynamic_domain_name(domain_name)
    if is_configured_domain(name):
        raise ValueError(
            f"Domain '{name}' exists in kbfabric.yaml domains and cannot be managed "
            "via dynamic domains API."
        )
    data = load_dynamic_domains_from_disk()
    existing = {d.get("name") for d in (data.get("domains") or []) if isinstance(d, dict)}
    if name in existing:
        raise ValueError(f"Dynamic domain '{name}' already exists.")

    entry = {
        "name": name,
        "display_name": display_name
        or name.replace("_", " ").title(),
        "description": description or "",
        "managed": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "spine": [],
    }
    domains: List[Any] = list(data.get("domains") or [])
    domains.append(entry)
    data["domains"] = domains
    _write_dynamic_domains_to_disk(data)
    return entry


def remove_dynamic_domain(domain_name: str) -> Dict[str, Any]:
    """
    Remove a domain from this service's dynamic YAML (YAML only).

    Raises ValueError if configured banking domain or not found.
    """
    name = validate_dynamic_domain_name(domain_name)
    if is_configured_domain(name):
        raise ValueError(
            f"Domain '{name}' is a configured banking domain and cannot be deleted "
            "via dynamic domains API."
        )
    data = load_dynamic_domains_from_disk()
    domains = list(data.get("domains") or [])
    kept: List[Any] = []
    removed: Optional[Dict[str, Any]] = None
    for d in domains:
        if isinstance(d, dict) and d.get("name") == name:
            removed = d
            continue
        kept.append(d)
    if removed is None:
        raise ValueError(f"Dynamic domain '{name}' not found.")
    data["domains"] = kept
    _write_dynamic_domains_to_disk(data)
    return removed


def get_store_name_for_domain(domain: str, *, dynamic_domain: bool = False) -> str:
    """
    Get store name (Weaviate class / Neo4j domain_root) for a domain.

    Args:
        domain: Domain name (e.g., "consumer_retail")
        dynamic_domain: If True, resolve from
            ``dynamic_domains_for_func_coverage_agent.yaml`` (disk).
            If the domain is not in that YAML (e.g. file not synced to this
            pod), fall back to the same naming convention as ingestion
            manage API (first char uppercased).

    Returns:
        Store name (e.g., "Consumer_retail")

    Raises:
        ValueError: If domain not found (ontology path) or empty (dynamic)
    """
    if dynamic_domain:
        name = (domain or "").strip()
        if not name:
            raise ValueError("domain is required when dynamic_domain=true")
        domain_to_class = get_dynamic_domain_to_class_from_disk()
        if name in domain_to_class:
            return domain_to_class[name]
        # Convention matches ingestion POST /domains/manage class naming.
        return _store_name_from_domain_name(name)

    domain_to_class = get_domain_to_class()

    if domain not in domain_to_class:
        valid_domains = sorted(domain_to_class.keys())
        raise ValueError(
            f"Domain '{domain}' not found in config. "
            f"Valid domains: {valid_domains}"
        )

    return domain_to_class[domain]
