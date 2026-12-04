"""
FastAPI application exposing the HybridRetriever as ``POST /v2/retriever/query``.

Preferred: mounted on the ingestion API at ``/v2/retriever`` (port 6002).

Standalone launch via ``scripts/start_retriever.py`` or:

    PYTHONPATH=. python -m uvicorn kbfabric_hybrid_retriever.api:app \
        --host 0.0.0.0 --port 6002

Swagger UI available at http://localhost:6002/docs
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import APIRouter, FastAPI, HTTPException, Response
from pydantic import BaseModel, Field
from prometheus_client import (
    Counter,
    Histogram,
    Gauge,
    Info,
    generate_latest,
    CONTENT_TYPE_LATEST,
)

from opentelemetry import trace

from kbfabric_hybrid_retriever.hybrid_retriever import HybridRetriever
from kbfabric_hybrid_retriever.otel import init_otel, shutdown_otel
from kbfabric_hybrid_retriever.log_utils import (
    get_retriever_logger,
    generate_request_id,
    truncate_for_log,
)
from kbfabric_hybrid_retriever.trace_utils import trace_log

# Detailed retrieval trace logs use the ``retrieval.trace`` logger (INFO by default).
logging.basicConfig(level=logging.INFO)

logger = get_retriever_logger("hybrid_retriever_api")
_tracer = trace.get_tracer("kbfabric.hybrid_retriever")

# ---------------------------------------------------------------------------
# Prometheus metrics
# ---------------------------------------------------------------------------

QUERY_COUNT = Counter(
    "kbfabric_hybrid_retriever_queries_total",
    "Total retrieval queries",
    ["domain", "intent", "status"],
)
QUERY_DURATION = Histogram(
    "kbfabric_hybrid_retriever_query_duration_seconds",
    "End-to-end query latency",
    ["domain", "intent"],
    buckets=(0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0),
)
CHUNKS_RETURNED = Histogram(
    "kbfabric_hybrid_retriever_chunks_returned",
    "Number of reranked chunks per query",
    buckets=(0, 1, 3, 5, 10, 15, 20, 30, 50),
)
PATHS_RETURNED = Histogram(
    "kbfabric_hybrid_retriever_paths_returned",
    "Number of reranked paths per query",
    buckets=(0, 1, 3, 5, 10, 15, 20, 30, 50),
)
RETRIEVER_UP = Gauge(
    "kbfabric_hybrid_retriever_up",
    "1 if the retriever is loaded and ready",
)
BUILD_INFO = Info(
    "kbfabric_hybrid_retriever",
    "Build / version info",
)

# ---------------------------------------------------------------------------
# Singleton retriever (expensive to init — loaded once on startup)
# ---------------------------------------------------------------------------

_retriever: HybridRetriever | None = None
_retriever_lock = threading.Lock()
_retriever_init_error: str | None = None
_otel_tp = None
_otel_mp = None


def _weaviate_target_facts() -> dict[str, Any]:
    """Resolved Weaviate host/port even when the retriever failed to load."""
    from kbfabric_hybrid_retriever.config import get_app_config, resolve_weaviate_connection

    cfg = get_app_config().get("weaviate", {}) or {}
    conn = resolve_weaviate_connection(cfg)
    return {
        "host": conn.get("host"),
        "port": conn.get("port"),
        "grpc_host": conn.get("grpc_host"),
        "grpc_port": conn.get("grpc_port"),
        "secure": conn.get("secure"),
        "url": conn.get("url"),
    }


def get_retriever(*, required: bool = True) -> HybridRetriever | None:
    """Return the singleton retriever, creating it on first use.

    Used when this module is mounted as a router inside PULSE_Backend (no
    hybrid lifespan). A Weaviate timeout must not kill process startup.
    """
    global _retriever, _retriever_init_error
    if _retriever is not None:
        return _retriever
    with _retriever_lock:
        if _retriever is not None:
            return _retriever
        logger.info("Loading HybridRetriever ... target=%s", _weaviate_target_facts())
        try:
            _retriever = HybridRetriever()
            _retriever_init_error = None
            RETRIEVER_UP.set(1)
            BUILD_INFO.info({"version": "1.0.0", "service": "kbfabric-hybrid-retriever"})
            logger.info("HybridRetriever ready.")
            return _retriever
        except Exception as exc:
            _retriever = None
            _retriever_init_error = str(exc)
            RETRIEVER_UP.set(0)
            logger.error(
                "HybridRetriever failed to start. Weaviate target=%s error=%s",
                _weaviate_target_facts(),
                exc,
                exc_info=True,
            )
            if required:
                raise HTTPException(
                    status_code=503,
                    detail=(
                        "Hybrid retriever is not available. Weaviate is not reachable "
                        f"from this pod (target={_weaviate_target_facts()}). "
                        "Set WEAVIATE_URL to a cluster Service DNS or VPC address, "
                        "not a LAN IP such as 192.168.x.x."
                    ),
                ) from exc
            return None


@asynccontextmanager
async def _lifespan(app: FastAPI):
    """Standalone-service lifespan only. Not used when mounted in PULSE_Backend."""
    global _otel_tp, _otel_mp
    _otel_tp, _otel_mp = init_otel(app)
    get_retriever(required=False)
    # Warmup hits Weaviate gRPC; if :50051 is down the client retries for a long time
    # and blocks Uvicorn from serving /docs. Set SKIP_WARMUP=1 to start immediately.
    skip_warmup = os.environ.get("SKIP_WARMUP", "").strip().lower() in {
        "1", "true", "yes", "on",
    }
    if _retriever is not None and skip_warmup:
        logger.warning(
            "Skipping HybridRetriever warm-up (SKIP_WARMUP=%s). "
            "/docs will be available; Weaviate search still needs gRPC :50051.",
            os.environ.get("SKIP_WARMUP"),
        )
    elif _retriever is not None:
        logger.info("Warming up HybridRetriever (models + first query) ...")
        try:
            from scripts.warmup_retriever import warmup
            warmup(_retriever)
            logger.info("HybridRetriever warm-up complete.")
        except Exception as exc:
            logger.warning("HybridRetriever warm-up failed (non-fatal, continuing): %s", exc)
    yield
    logger.info("Shutting down HybridRetriever ...")
    RETRIEVER_UP.set(0)
    if _retriever:
        _retriever.close()
    shutdown_otel(_otel_tp, _otel_mp)


# ---------------------------------------------------------------------------
# Pydantic models — request / response
# ---------------------------------------------------------------------------

class ManageDomainRequest(BaseModel):
    """Same contract as ingestion POST /domains/manage (YAML only on this service)."""
    domain_name: str = Field(..., description="snake_case domain name, e.g. fc_agent_acme")
    description: str = Field("", description="Optional domain description")
    create_class: bool = Field(False, description="Append domain to this service's dynamic YAML")
    delete_class: bool = Field(False, description="Remove domain from this service's dynamic YAML")


class ManageDomainResponse(BaseModel):
    action: str
    domain: str
    class_name: str | None = None
    status: str  # "success" | "fail"


class QueryRequest(BaseModel):
    intent: str = Field("any", description="Traversal pattern / use-case name (e.g. change_impact, test_coverage, any)")
    query: str = Field(..., description="Natural-language query")
    domain: str | None = Field(
        None,
        description="Domain to search (e.g. corporate_commercial). Omit, null, or 'any' to search all domains.",
    )
    top_k_semantic: int = Field(10, ge=1, le=50, description="Max semantic chunks")
    top_k_graph: int = Field(10, ge=1, le=50, description="Max graph paths")
    dynamic_domain: bool = Field(
        False,
        description=(
            "If true, resolve Weaviate class from dynamic_domains_for_func_coverage_agent.yaml "
            "(or naming convention) and skip Neo4j. Required for Functional Coverage Agent domains."
        ),
    )

    model_config = {"json_schema_extra": {"examples": [{
        "intent": "change_impact",
        "query": "Our current sprint has a new user story around SME loan repayments. If we move from repayment type from EMI to Bullet for SME Fixed and Variable products, what impacted areas would we need to regress and newly test?",
        "domain": "corporate_commercial",
        "top_k_semantic": 10,
        "top_k_graph": 10,
    }]}}


class DetectedDomain(BaseModel):
    domain: str
    confidence: float


class ChunkItem(BaseModel):
    text: str = ""
    source_file: str = ""
    category: str = ""
    score: float = 0
    weaviate_uuid: str = ""
    block_id: str = ""
    page_number: int | None = None
    block_index: int | None = None
    block_type: str = ""
    kg_node_type: str = ""
    domain: str = ""
    extracted_fields: str | None = None
    extracted_knowledge: str | None = None


class EntityRef(BaseModel):
    name: str = ""
    description: str = ""
    type: str = ""
    canonical_name: str = ""


class PathHop(BaseModel):
    from_: str = Field("", alias="from")
    relationship_type: str = ""
    to: str = ""
    model_config = {"populate_by_name": True}


class PathItem(BaseModel):
    path_text: str = ""
    score: float = 0
    from_entity: EntityRef = Field(default_factory=EntityRef)
    relationship_type: str = ""
    to_entity: EntityRef = Field(default_factory=EntityRef)
    source_block_id: str = ""
    source_file: str = ""
    source_page: int | None = None
    source_evidence: str = ""
    hop_count: int = 1
    hops: list[PathHop] = []
    # Relative to chunk seed: upstream = toward parents/root, downstream = toward effects.
    direction: str = ""
    seed_entity: EntityRef = Field(default_factory=EntityRef)


class RetrievalMetadata(BaseModel):
    intent: str = ""
    pattern: str = ""
    max_depth: int = 2
    latency_ms: float = 0
    chunks_considered: int = 0
    paths_considered: int = 0
    chunk_scoped_graph: bool = False
    chunk_block_ids_count: int = 0
    strict_chunk_path_evidence: bool = False
    seed_anchored_expansion: bool = False
    chunk_evidence_path_boost: float = 1.0
    journey_expansion: bool = False
    upstream_paths_count: int = 0
    downstream_paths_count: int = 0
    weaviate_hybrid: bool = False
    weaviate_hybrid_alpha: float = 1.0
    weaviate_embed_raw_query: bool = False
    errors: list[str] = []


class QueryResponse(BaseModel):
    query: str
    domain: str
    detected_domains: list[DetectedDomain] = []
    chunks: list[ChunkItem] = []
    reranked_chunks: list[ChunkItem] = []
    paths: list[PathItem] = []
    reranked_paths: list[PathItem] = []
    metadata: RetrievalMetadata | None = None


# ---------------------------------------------------------------------------
# Router (mounted into PULSE_Backend) + standalone FastAPI app
# ---------------------------------------------------------------------------
#
# Include ``router`` from app.main — not ``app.router``. Including the FastAPI
# app's router merges this lifespan into PULSE_Backend and a Weaviate
# ConnectTimeout takes down the whole pod.

router = APIRouter()

app = FastAPI(
    title="KBFabric Hybrid Retriever",
    version="1.0",
    description="Hybrid semantic + graph retrieval for AI-native QE agents.",
    lifespan=_lifespan,
)


def _domain_for_metrics(domain: str | None) -> str:
    """Normalize domain for Prometheus labels (no null/empty)."""
    if domain is None or (isinstance(domain, str) and domain.strip().lower() in ("", "any")):
        return "all"
    return (domain or "").strip() or "all"


@router.post("/query", response_model=QueryResponse)
def query(req: QueryRequest) -> QueryResponse:
    """Execute a hybrid retrieval query. Domain omitted/null/any = search all domains."""
    t0 = time.perf_counter()
    status = "ok"
    domain_param = req.domain if req.domain is not None else None
    domain_label = _domain_for_metrics(domain_param)
    request_id = generate_request_id()
    logger.info(
        "[api] event=request_received request_id=%s intent=%s domain=%s "
        "dynamic_domain=%s query='%s' top_k_semantic=%d top_k_graph=%d",
        request_id, req.intent, domain_label, req.dynamic_domain,
        truncate_for_log(req.query, 200), req.top_k_semantic, req.top_k_graph,
    )
    retriever = get_retriever(required=True)
    assert retriever is not None
    with _tracer.start_as_current_span(
        "hybrid_retriever.retrieve",
        attributes={
            "retriever.domain": domain_label,
            "retriever.intent": req.intent,
            "retriever.top_k_semantic": req.top_k_semantic,
            "retriever.top_k_graph": req.top_k_graph,
            "retriever.dynamic_domain": req.dynamic_domain,
        },
    ) as span:
        try:
            raw: dict[str, Any] = retriever.retrieve(
                intent=req.intent,
                query=req.query,
                domain=domain_param,
                top_k_semantic=req.top_k_semantic,
                top_k_graph=req.top_k_graph,
                request_id=request_id,
                dynamic_domain=req.dynamic_domain,
            )
        except Exception as exc:
            status = "error"
            span.set_status(trace.StatusCode.ERROR, str(exc))
            span.record_exception(exc)
            QUERY_COUNT.labels(domain=domain_label, intent=req.intent, status=status).inc()
            logger.error(
                "[api] event=request_failed request_id=%s intent=%s domain=%s error=%s",
                request_id, req.intent, domain_label, str(exc),
                exc_info=True,
            )
            raise

        elapsed = time.perf_counter() - t0
        reranked_chunks = raw.get("reranked_chunks", [])
        reranked_paths = raw.get("reranked_paths", [])
        logger.info(
            "[api] event=request_completed request_id=%s intent=%s domain=%s "
            "latency_ms=%.1f chunks_returned=%d paths_returned=%d errors=%s",
            request_id, req.intent, domain_label, round(elapsed * 1000, 1),
            len(reranked_chunks), len(reranked_paths),
            raw.get("metadata", {}).get("errors", []),
        )
        span.set_attributes({
            "retriever.chunks_returned": len(reranked_chunks),
            "retriever.paths_returned": len(reranked_paths),
            "retriever.latency_ms": round(elapsed * 1000, 1),
        })

    QUERY_COUNT.labels(domain=domain_label, intent=req.intent, status=status).inc()
    QUERY_DURATION.labels(domain=domain_label, intent=req.intent).observe(elapsed)
    CHUNKS_RETURNED.observe(len(reranked_chunks))
    PATHS_RETURNED.observe(len(reranked_paths))

    meta_raw = raw.get("metadata", {})

    trace_log(raw.get("_trace_id", request_id), "api.final_response_summary", {
        "trace_id": raw.get("_trace_id", request_id),
        "chunks_count": len(raw.get("chunks", [])),
        "reranked_chunks_count": len(reranked_chunks),
        "paths_count": len(raw.get("paths", [])),
        "reranked_paths_count": len(reranked_paths),
        "metadata": meta_raw,
    })

    return QueryResponse(
        query=raw["query"],
        domain=raw["domain"],
        detected_domains=[DetectedDomain(**d) for d in raw.get("detected_domains", [])],
        chunks=[ChunkItem(**c) for c in raw.get("chunks", [])],
        reranked_chunks=[ChunkItem(**c) for c in reranked_chunks],
        paths=[PathItem(**_coerce_path(p)) for p in raw.get("paths", [])],
        reranked_paths=[PathItem(**_coerce_path(p)) for p in reranked_paths],
        metadata=RetrievalMetadata(**meta_raw) if meta_raw else None,
    )


def _coerce_path(p: dict) -> dict:
    """Ensure nested entity dicts become EntityRef-compatible."""
    out = dict(p)
    for key in ("from_entity", "to_entity"):
        val = out.get(key)
        if isinstance(val, dict):
            out[key] = EntityRef(**val)
    return out


@router.post("/domains/manage_python_repo", response_model=ManageDomainResponse)
def manage_dynamic_domain(request: ManageDomainRequest) -> ManageDomainResponse:
    """
    Register or unregister a Functional Coverage Agent domain in this service's
    ``dynamic_domains_for_func_coverage_agent.yaml`` only.

    Same request body as ingestion ``POST /domains/manage``. Does **not** create
    or delete Weaviate classes — call ingestion manage for that.
    """
    if request.create_class == request.delete_class:
        raise HTTPException(
            status_code=400,
            detail="Set exactly one of create_class or delete_class to true.",
        )

    from kbfabric_hybrid_retriever.config import (
        add_dynamic_domain,
        get_store_name_for_domain,
        remove_dynamic_domain,
        validate_dynamic_domain_name,
        _store_name_from_domain_name,
    )

    try:
        domain_name = validate_dynamic_domain_name(request.domain_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    if request.create_class:
        try:
            entry = add_dynamic_domain(
                domain_name,
                description=request.description or "",
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e

        domain = entry["name"]
        class_name = get_store_name_for_domain(domain, dynamic_domain=True)
        logger.info(
            "[api] event=domains_manage action=create domain=%s class_name=%s",
            domain, class_name,
        )
        return ManageDomainResponse(
            action="create",
            domain=domain,
            class_name=class_name,
            status="success",
        )

    try:
        removed = remove_dynamic_domain(domain_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    domain = removed["name"]
    class_name = removed.get("store_name") or _store_name_from_domain_name(domain)
    logger.info(
        "[api] event=domains_manage action=delete domain=%s class_name=%s",
        domain, class_name,
    )
    return ManageDomainResponse(
        action="delete",
        domain=domain,
        class_name=class_name,
        status="success",
    )


@router.get("/metrics")
def metrics():
    """Prometheus metrics endpoint."""
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


@router.get("/health")
def health():
    return {
        "status": "ok",
        "retriever_loaded": _retriever is not None,
        "init_error": _retriever_init_error,
        "weaviate": _weaviate_target_facts(),
    }


@router.get("/health/live")
def liveness():
    """Kubernetes liveness probe."""
    return {"status": "alive"}

@router.get("/config")
def health_facts():
    return _get_retriever_health_facts()
@router.get("/health/ready")
def readiness():
    """Kubernetes readiness probe. Process is up even if Weaviate is down."""
    return {
        "status": "ready",
        "retriever_loaded": _retriever is not None,
        "init_error": _retriever_init_error,
        "weaviate": _weaviate_target_facts(),
    }
def _get_retriever_health_facts() -> dict[str, Any]:
    """
    Factual models/config/patterns for diagnostics.
    Safe when _retriever is None (returns minimal payload).
    """
    out: dict[str, Any] = {
        "status": "ok",
        "retriever_loaded": _retriever is not None,
        "init_error": _retriever_init_error,
        "weaviate": _weaviate_target_facts(),
    }
    if _retriever is None:
        out["error"] = _retriever_init_error or "Retriever not initialized (lazy-loaded on first /query)"
        return out

    r = _retriever
    cfg = r._config

    emb = r._embedder
    out["embeddings"] = {
        "model_name": getattr(emb, "model_name", None),
        "local_model_path": str(getattr(emb, "_local_model_path", None)) if getattr(emb, "_local_model_path", None) else None,
        "ready": getattr(emb, "_ready", False),
        "device": getattr(emb, "device", None),
    }

    rerank = r._reranker
    out["reranking"] = {
        "model_name": getattr(rerank, "model_name", None),
        "local_model_path": str(getattr(rerank, "_local_model_path", None)) if getattr(rerank, "_local_model_path", None) else None,
        "ready": getattr(rerank, "_ready", False),
    }

    wv = cfg.get("weaviate", {}) or {}
    idx = wv.get("index", {}) or {}
    out["weaviate"] = {
        "host": wv.get("host"),
        "port": wv.get("port"),
        "grpc_host": wv.get("grpc_host"),
        "grpc_port": wv.get("grpc_port"),
        "secure": wv.get("secure"),
        "url": wv.get("url"),
        "index": {
            "distance": idx.get("distance"),
            "ef_construction": idx.get("ef_construction"),
            "max_connections": idx.get("max_connections"),
            "ef": idx.get("ef"),
        },
    }

    neo = cfg.get("neo4j", {}) or {}
    out["neo4j"] = {
        "uri": neo.get("uri"),
        "user": neo.get("user"),
    }

    hybrid_cfg = r._hybrid_search_cfg()
    out["hybrid_search"] = {
        "enabled": hybrid_cfg["enabled"],
        "alpha": hybrid_cfg["alpha"],
        "query_properties": hybrid_cfg["query_properties"],
    }

    config_path = str((Path("kbfabric-hybrid-retriever/config/kbfabric.yaml")).resolve())
    patterns_path = (Path("kbfabric-hybrid-retriever/config/retrieval_patterns.yaml")).resolve()
    logger.info(f"[HEALTH] config_path used: {config_path}")
    logger.info(f"[HEALTH] patterns_path used: {patterns_path}")
    out["patterns"] = {
        "config_path_used": config_path,
        "patterns_path_resolved": str(patterns_path),
        "patterns_path_exists": patterns_path.exists(),
        "pattern_intents_loaded": sorted(r._patterns.keys()) if r._patterns else [],
    }
    if "change_impact" in (r._patterns or {}):
        p = r._patterns["change_impact"]
        out["patterns"]["change_impact_resolution"] = {
            "description": p.get("description"),
            "max_depth": p.get("max_depth"),
        }
    else:
        out["patterns"]["change_impact_resolution"] = "not_loaded_will_fallback_to_general_query"

    return out


# Register routes after they are defined so standalone ``api:app`` serves them.
# Same path prefix as when mounted on the ingestion process (``/v2/retriever``).
app.include_router(router, prefix="/v2/retriever")