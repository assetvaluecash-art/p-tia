"""
Production-ready hybrid retriever combining vector search and graph traversal.

Encapsulates all Weaviate (chunk search), Neo4j (multi-hop graph expansion),
embedding, reranking, and pattern-resolution logic behind a single
``retrieve(intent, query, domain)`` call.

The caller never sees distance metrics, vector formats, Cypher, or Weaviate
class names.
"""

from __future__ import annotations

import json
import re
import time
import uuid
from pathlib import Path
from typing import Any

import numpy as np
import yaml

from rank_bm25 import BM25Okapi

from kbfabric_hybrid_retriever.config import (
    get_app_config,
    get_domain_to_class,
    get_ontology,
    get_store_name_for_domain,
    resolve_weaviate_connection,
)
from kbfabric_hybrid_retriever.log_utils import (
    get_retriever_logger,
    truncate_for_log,
    generate_request_id,
    log_retrieval_query,
)
from kbfabric_hybrid_retriever.models import SeedCandidate
from kbfabric_hybrid_retriever.retrieval_quality import apply_quality_cutoff
from kbfabric_hybrid_retriever.mmr import apply_mmr
from kbfabric_hybrid_retriever.path_dedup import dedupe_paths_by_edge_set
from concurrent.futures import ThreadPoolExecutor, as_completed
from kbfabric_hybrid_retriever.pattern_filters import should_use_category_filter
from kbfabric_hybrid_retriever.trace_utils import (
    TRACE_TOP_N,
    _category_match_label,
    _chunk_category,
    _chunk_title,
    _chunk_uuid,
    _neo4j_boost_multiplier,
    _path_id,
    _raw_path_natural,
    _round,
    _short_text,
    _vec_stats,
    _weaviate_boost_multiplier,
    trace_log,
)
from custom_ml.embeddings.embeddings_client import EmbeddingsClient
from custom_ml.reranking.reranker_client import RerankerClient

logger = get_retriever_logger("hybrid_retriever")

_INFRA_REL_TYPES = [
    "NODE_IN_DOMAIN",
    "BLOCK_BELONGS_TO_DOCUMENT",
    "BLOCK_MENTIONS_ENTITY",
    "DOCUMENT_IN_DOMAIN",
]

_DEFAULT_PATTERN: dict[str, Any] = {
    "description": "General query",
    "primary_categories": [],
    "secondary_categories": [],
    "relationship_types": [],
    "max_depth": 2,
}

_WEAVIATE_PROPS = [
    "masked_text", "block_category", "kg_node_type",
    "source_file", "page_number", "domain",
    "block_index", "block_type",
    "extracted_fields", "extracted_knowledge",
]

_MISSING_WEAVIATE_CLASS_MARKERS = (
    "could not find class",
    "cannot query field",
)


def _is_missing_weaviate_class_error(exc: BaseException) -> bool:
    msg = str(exc).lower()
    return any(marker in msg for marker in _MISSING_WEAVIATE_CLASS_MARKERS)


def _configured_float(value: Any, *, name: str) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Config value {name} must be a number, got {value!r}") from exc


class HybridRetriever:
    """Production-ready hybrid retriever.

    Callers provide *intent*, *query*, *domain*, and caps.  All Weaviate /
    Neo4j / embedding / reranking details are encapsulated.
    """

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def __init__(
        self,
        config_path: str = "config/kbfabric.yaml",
    ) -> None:
        self._config: dict[str, Any] = get_app_config()
        self._ontology: dict[str, Any] = get_ontology()
        # Always use project-relative config path
        self._config_path = str((Path(__file__).parent.parent / "config" / "kbfabric.yaml").resolve())

        self._patterns = self._load_patterns(config_path)
        self._rel_natural: dict[str, str] = (
            self._ontology
            .get("path_format", {})
            .get("rel_type_to_natural", {})
        )

        self._wv = self._connect_weaviate()
        self._neo4j = self._connect_neo4j()

        self._embedder = EmbeddingsClient(self._config)
        self._embedder.load_model()

        self._reranker = RerankerClient(self._config)
        self._reranker.load_model()

    def close(self) -> None:
        """Release database connections."""
        try:
            self._wv.close()
        except Exception:
            pass
        try:
            self._neo4j.close()
        except Exception:
            pass

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def retrieve(
        self,
        intent: str,
        query: str,
        domain: str | None = None,
        *,
        top_k_semantic: int = 10,
        top_k_graph: int = 10,
        request_id: str = "",
        dynamic_domain: bool = False,
    ) -> dict[str, Any]:
        """Main entry point.

        If domain is None, empty, or "any", search all domains (all Weaviate classes
        and all Neo4j domain_roots). Otherwise search only that domain.

        When ``dynamic_domain=True``, resolve Weaviate class from the func-coverage
        dynamic domains YAML (or naming convention) and skip Neo4j (empty spine).

        Returns dict with ``query``, ``domain``, ``detected_domains``,
        ``chunks``, ``reranked_chunks``, ``paths``, ``reranked_paths``.
        """
        if not request_id:
            request_id = generate_request_id()
        trace_id = str(uuid.uuid4())[:8]
        t0 = time.perf_counter()
        domain_to_class = get_domain_to_class()
        search_all = (
            not dynamic_domain
            and (
                domain is None
                or (isinstance(domain, str) and domain.strip().lower() in ("", "any"))
            )
        )
        if search_all:
            domains_to_search = list(domain_to_class.keys())
            class_names = list(domain_to_class.values())
            domain_key_for_neo4j: str | None = None
            out_domain = "all"
        else:
            single = (domain or "").strip()
            if dynamic_domain and not single:
                raise ValueError("domain is required when dynamic_domain=true")
            class_name = get_store_name_for_domain(
                single, dynamic_domain=dynamic_domain
            )
            domains_to_search = [single]
            class_names = [class_name]
            # Dynamic FC domains are Weaviate-only (empty spine).
            domain_key_for_neo4j = None if dynamic_domain else single
            out_domain = single

        pattern = self._resolve_pattern(intent)
        search_text = f"Intent: {pattern['description']}\nQuery: {query}"
        primary_categories = pattern.get("primary_categories") or []
        secondary_categories = pattern.get("secondary_categories") or []
        rel_types = pattern.get("relationship_types") or []
        max_depth = pattern.get("max_depth", 2)

        errors: list[str] = []

        logger.info(
            "[retriever] event=pipeline_start request_id=%s trace_id=%s intent=%s domain=%s "
            "pattern='%s' search_all=%s class_names=%s top_k_semantic=%d top_k_graph=%d "
            "query='%s'",
            request_id, trace_id, intent, out_domain, pattern.get("description"),
            search_all, class_names, top_k_semantic, top_k_graph,
            truncate_for_log(query, 200),
        )

        trace_log(trace_id, "common.enriched_search_text", {
            "intent": intent,
            "raw_query": query,
            "domain": domain,
            "resolved_domain": {
                "class_names": class_names,
                "neo4j_domain_key": domain_key_for_neo4j,
                "search_all": search_all,
            },
            "pattern": {
                "description": pattern.get("description"),
                "primary_categories": primary_categories,
                "secondary_categories": secondary_categories,
                "relationship_types": rel_types,
                "max_depth": max_depth,
            },
            "search_text": search_text,
        })

        # --- vector / hybrid chunk search ---------------------------------
        chunks_raw: list[dict[str, Any]] = []
        weaviate_hybrid = self._weaviate_hybrid_enabled()
        weaviate_alpha = self._weaviate_hybrid_alpha()
        embed_raw = self._weaviate_embed_raw_query_enabled()
        weaviate_embed_text = query if embed_raw else search_text
        try:
            trace_log(trace_id, "weaviate.step_1.embed_input", {
                "search_text": search_text,
                "weaviate_embed_text": weaviate_embed_text,
                "weaviate_embed_raw_query": embed_raw,
                "weaviate_hybrid": weaviate_hybrid,
                "weaviate_hybrid_alpha": weaviate_alpha,
                "bm25_query_text": query if weaviate_hybrid else None,
            })
            query_vec = self._embedder.encode_single(weaviate_embed_text)
            trace_log(trace_id, "weaviate.step_1.embed_output", {
                "query_vector_stats": _vec_stats(query_vec),
            })

            limit_per_class = top_k_semantic * 2
            merged_before_dedup: list[dict[str, Any]] = []
            seen_ids: set[str] = set()
            duplicates_removed: list[dict[str, Any]] = []
            for class_name in class_names:
                try:
                    part = self._search_chunks(
                        query_vec,
                        limit_per_class,
                        class_name=class_name,
                        primary_categories=primary_categories,
                        secondary_categories=secondary_categories,
                        trace_id=trace_id,
                        query_text=query,
                    )
                except Exception as exc:
                    errors.append(f"chunk_search:{class_name}: {exc}")
                    logger.warning(
                        "[retriever] event=weaviate_class_search_skipped "
                        "request_id=%s trace_id=%s class_name=%s error=%s",
                        request_id, trace_id, class_name, str(exc),
                    )
                    continue
                merged_before_dedup.extend(part)
                for c in part:
                    wid = c.get("_weaviate_id") or ""
                    if wid and wid not in seen_ids:
                        seen_ids.add(wid)
                        chunks_raw.append(c)
                    elif wid and wid in seen_ids:
                        kept = next(
                            (x for x in chunks_raw if x.get("_weaviate_id") == wid),
                            None,
                        )
                        duplicates_removed.append({
                            "uuid": wid,
                            "removed_score": _round(c.get("_boosted_score", 0.0)),
                            "kept_score": _round(
                                kept.get("_boosted_score", 0.0) if kept else 0.0
                            ),
                            "reason": "same UUID already seen in earlier class result",
                        })

            before_dedup_count = len(merged_before_dedup)
            after_dedup_count = len(chunks_raw)
            trace_log(trace_id, "weaviate.step_5.dedup_by_uuid", {
                "before_count": before_dedup_count,
                "after_count": after_dedup_count,
                "removed_duplicate_count": before_dedup_count - after_dedup_count,
                "dedup_rule": (
                    "group by Weaviate UUID; keep first occurrence across class queries"
                ),
                "kept_items": [
                    {
                        "uuid": _chunk_uuid(item),
                        "title": _chunk_title(item),
                        "boosted_score": _round(item.get("_boosted_score", 0.0)),
                        "class_name": item.get("domain") or "",
                    }
                    for item in chunks_raw[:TRACE_TOP_N]
                ],
                "duplicates_removed": duplicates_removed[:TRACE_TOP_N],
            })

            chunks_raw.sort(key=lambda c: c.get("_boosted_score", 0.0), reverse=True)
            trace_log(trace_id, "weaviate.step_6.sorted_semantic_candidates", {
                "sort_key": "boosted_score desc",
                "count": len(chunks_raw),
                "top_candidates": [
                    {
                        "rank": i + 1,
                        "uuid": _chunk_uuid(item),
                        "title": _chunk_title(item),
                        "category": _chunk_category(item),
                        "distance": _round(
                            1.0 - float(item.get("_base_score", 0.0))
                            if item.get("_base_score") is not None else None
                        ),
                        "base_score": _round(item.get("_base_score", 0.0)),
                        "boosted_score": _round(item.get("_boosted_score", 0.0)),
                        "masked_text_preview": _short_text(item.get("masked_text")),
                    }
                    for i, item in enumerate(chunks_raw[:TRACE_TOP_N])
                ],
            })
        except Exception as exc:
            chunks_raw = []
            errors.append(f"chunk_search: {exc}")
            logger.error(
                "[retriever] event=vector_search_error request_id=%s trace_id=%s error=%s",
                request_id, trace_id, str(exc), exc_info=True,
            )

        logger.info(
            "[retriever] event=vector_search_complete request_id=%s trace_id=%s "
            "classes_searched=%d chunks_fetched=%d",
            request_id, trace_id, len(class_names), len(chunks_raw),
        )

        # --- graph expansion ----------------------------------------------
        paths_raw: list[dict[str, Any]] = []
        chunk_block_ids = self._block_ids_from_chunks(chunks_raw)
        chunk_scoped = self._chunk_scoped_graph_enabled()
        if dynamic_domain:
            logger.info(
                "[retriever] event=graph_expansion_skipped request_id=%s trace_id=%s "
                "reason=dynamic_domain_weaviate_only",
                request_id, trace_id,
            )
        elif chunk_scoped and not chunk_block_ids:
            logger.info(
                "[retriever] event=graph_expansion_skipped request_id=%s trace_id=%s "
                "reason=chunk_scoped_no_weaviate_chunks",
                request_id, trace_id,
            )
            trace_log(trace_id, "neo4j.chunk_scoped_skipped", {
                "reason": "no_weaviate_chunks",
                "chunk_scoped_graph": True,
                "block_ids_count": 0,
            })
        else:
            try:
                # ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====
                paths_raw = self._expand_paths(
                    search_text, top_k_graph, pattern,
                    domain_key=domain_key_for_neo4j,
                    raw_query=query,
                    request_id=request_id,
                    trace_id=trace_id,
                    block_ids=chunk_block_ids if chunk_scoped else None,
                )
                # ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 =====
                # Paths are already seed-anchored (Cypher starts from chunk seeds and
                # walks undirected upstream/downstream). Hard strict evidence filter is
                # optional; soft mode boosts paths whose evidence overlaps chunk blocks.
                if (
                    chunk_scoped
                    and chunk_block_ids
                    and self._strict_chunk_path_evidence_enabled()
                ):
                    paths_raw = self._filter_paths_to_chunk_blocks(
                        paths_raw,
                        chunk_block_ids,
                        request_id=request_id,
                        trace_id=trace_id,
                    )
                elif chunk_scoped and chunk_block_ids:
                    paths_raw = self._boost_paths_with_chunk_evidence(
                        paths_raw,
                        chunk_block_ids,
                        request_id=request_id,
                        trace_id=trace_id,
                    )
            except Exception as exc:
                paths_raw = []
                errors.append(f"path_expansion: {exc}")
                logger.error(
                    "[retriever] event=graph_expansion_error request_id=%s trace_id=%s error=%s",
                    request_id, trace_id, str(exc), exc_info=True,
                )

        logger.info(
            "[retriever] event=graph_expansion_complete request_id=%s trace_id=%s paths_fetched=%d",
            request_id, trace_id, len(paths_raw),
        )

        # --- reranking ----------------------------------------------------
        chunks_reranked = self._rerank_chunks(
            query, chunks_raw, top_k_semantic,
            trace_id=trace_id, search_text=search_text,
        )
        paths_reranked = self._rerank_paths(
            query, paths_raw, top_k_graph,
            trace_id=trace_id, search_text=search_text,
        )

        qcfg = self._quality_cfg()
        chunks_reranked = apply_quality_cutoff(chunks_reranked, min_score=qcfg["rerank_min_score"], max_count=qcfg["max_chunks_for_llm"])
        paths_reranked = apply_quality_cutoff(paths_reranked, min_score=qcfg["rerank_min_score"], max_count=qcfg["max_paths_for_llm"])

        paths_reranked = dedupe_paths_by_edge_set(paths_reranked)

        mmr_cfg = self._mmr_cfg()
        if mmr_cfg["enabled"]:
            embed_fn = self._embedder.encode if mmr_cfg["mode"] == "semantic" else None
            chunks_reranked = apply_mmr(
                chunks_reranked, text_fn=lambda c: c.get("masked_text", "") or "",
                mode=mmr_cfg["mode"], lambda_param=mmr_cfg["lambda"], embed_fn=embed_fn,
            )
            paths_reranked = apply_mmr(
                paths_reranked, text_fn=lambda p: p.get("chain_natural", "") or "",
                mode=mmr_cfg["mode"], lambda_param=mmr_cfg["lambda"], embed_fn=embed_fn,
            )

        trace_log(trace_id, "weaviate.final_output", {
            "pre_rerank_chunk_count": len(chunks_raw),
            "reranked_chunk_count": len(chunks_reranked),
            "returned_chunks_count": min(len(chunks_raw), top_k_semantic),
            "returned_reranked_chunks_count": len(chunks_reranked),
        })
        trace_log(trace_id, "neo4j.final_output", {
            "pre_rerank_path_count": len(paths_raw),
            "reranked_path_count": len(paths_reranked),
            "returned_paths_count": min(len(paths_raw), top_k_graph),
            "returned_reranked_paths_count": len(paths_reranked),
        })

        logger.info(
            "[retriever] event=rerank_complete request_id=%s "
            "chunks_reranked=%d paths_reranked=%d",
            request_id, len(chunks_reranked), len(paths_reranked),
        )

        latency_ms = (time.perf_counter() - t0) * 1000

        if errors:
            logger.warning(
                "[retriever] event=pipeline_errors request_id=%s errors=%s",
                request_id, errors,
            )

        logger.info(
            "[retriever] event=pipeline_complete request_id=%s latency_ms=%.1f "
            "chunks_returned=%d paths_returned=%d%s",
            request_id, round(latency_ms, 1),
            len(chunks_reranked), len(paths_reranked),
            (" errors=%s" % errors) if errors else "",
        )

        return {
            "query": query,
            "domain": out_domain,
            "detected_domains": [],
            "chunks": [self._format_chunk(c) for c in chunks_raw[:top_k_semantic]],
            "reranked_chunks": [self._format_chunk(c) for c in chunks_reranked],
            "paths": [self._format_path(p) for p in paths_raw[:top_k_graph]],
            "reranked_paths": [self._format_path(p) for p in paths_reranked],
            "_trace_id": trace_id,
            "metadata": {
                "intent": intent,
                "pattern": pattern.get("description", intent),
                "max_depth": pattern.get("max_depth", 2),
                "latency_ms": round(latency_ms, 1),
                "chunks_considered": len(chunks_raw),
                "paths_considered": len(paths_raw),
                "chunk_scoped_graph": chunk_scoped,
                "chunk_block_ids_count": len(chunk_block_ids),
                "strict_chunk_path_evidence": (
                    chunk_scoped and self._strict_chunk_path_evidence_enabled()
                ),
                "seed_anchored_expansion": chunk_scoped,
                "chunk_evidence_path_boost": (
                    self._chunk_evidence_path_boost()
                    if chunk_scoped and not self._strict_chunk_path_evidence_enabled()
                    else 1.0
                ),
                "journey_expansion": (
                    chunk_scoped and self._journey_expansion_enabled()
                ),
                "upstream_paths_count": sum(
                    1 for p in paths_raw if p.get("_direction") == "upstream"
                ),
                "downstream_paths_count": sum(
                    1 for p in paths_raw if p.get("_direction") == "downstream"
                ),
                "weaviate_hybrid": weaviate_hybrid,
                "weaviate_hybrid_alpha": weaviate_alpha,
                "weaviate_embed_raw_query": embed_raw,
                **({"errors": errors} if errors else {}),
            },
        }

    # ------------------------------------------------------------------
    # Private — connections
    # ------------------------------------------------------------------

    def _connect_weaviate(self):
        import os
        import time
        import weaviate
        from weaviate.classes.init import AdditionalConfig, Auth, Timeout

        conn = resolve_weaviate_connection(self._config.get("weaviate", {}))
        http_host = conn["host"]
        http_port = conn["port"]
        http_secure = conn["secure"]
        grpc_host = conn["grpc_host"]
        grpc_port = conn["grpc_port"]
        grpc_secure = conn["grpc_secure"]
        logger.info(
            "Connecting to Weaviate at %s:%s (secure=%s, grpc=%s:%s grpc_secure=%s, url=%s)",
            http_host,
            http_port,
            http_secure,
            grpc_host,
            grpc_port,
            grpc_secure,
            conn.get("url"),
        )

        auth = Auth.api_key(conn["api_key"]) if conn.get("api_key") else None
        extra = AdditionalConfig(
            timeout=Timeout(
                init=max(conn.get("init_timeout") or 10, 10),
                query=conn.get("query_timeout") or 30,
            )
        )
        attempts = max(1, int(os.environ.get("WEAVIATE_CONNECT_RETRIES", "3")))
        delay = float(os.environ.get("WEAVIATE_CONNECT_RETRY_DELAY_SEC", "2"))
        last_err: BaseException | None = None
        for attempt in range(1, attempts + 1):
            try:
                return weaviate.connect_to_custom(
                    http_host=http_host,
                    http_port=http_port,
                    http_secure=http_secure,
                    grpc_host=grpc_host,
                    grpc_port=grpc_port,
                    grpc_secure=grpc_secure,
                    auth_credentials=auth,
                    additional_config=extra,
                    skip_init_checks=True,
                )
            except Exception as exc:
                last_err = exc
                logger.warning(
                    "Weaviate connect attempt %s/%s to %s:%s failed: %s",
                    attempt,
                    attempts,
                    http_host,
                    http_port,
                    exc,
                )
                if attempt < attempts:
                    time.sleep(delay)

        raise ConnectionError(
            f"Timed out connecting to Weaviate at {http_host}:{http_port} "
            f"(grpc {grpc_host}:{grpc_port}, url={conn.get('url')}). "
            "From a Kubernetes pod this must be a cluster Service DNS name "
            "(e.g. http://weaviate.weaviate.svc.cluster.local:8080), an Internal "
            "LB, or another VPC-reachable address — not a developer LAN IP "
            "such as 192.168.x.x. Set WEAVIATE_URL and WEAVIATE_GRPC_PORT."
        ) from last_err

    def _connect_neo4j(self):
        from neo4j import GraphDatabase
        neo_cfg = self._config.get("neo4j", {})
        uri = neo_cfg.get("uri", "bolt://localhost:7687")
        user = neo_cfg.get("user", "neo4j")
        password = neo_cfg.get("password", "password")
        return GraphDatabase.driver(uri, auth=(user, password))

    # ------------------------------------------------------------------
    # Private — pattern resolution
    # ------------------------------------------------------------------

    @staticmethod
    def _load_patterns(config_path: str) -> dict[str, Any]:
        patterns_path = Path(__file__).parent.parent / "config" / "retrieval_patterns.yaml"
        patterns_path = patterns_path.resolve()
        if not patterns_path.exists():
            return {}
        with patterns_path.open("r", encoding="utf-8") as fh:
            data = yaml.safe_load(fh) or {}
        return data.get("traversal_patterns", {})

    def _resolve_pattern(self, intent: str) -> dict[str, Any]:
        if intent in self._patterns:
            return self._patterns[intent]
        return self._patterns.get("any", dict(_DEFAULT_PATTERN))

    def _max_vector_distance(self) -> float | None:
        return _configured_float(
            self._config.get("retrieval", {}).get("max_vector_distance"),
            name="retrieval.max_vector_distance",
        )

    def _weaviate_hybrid_enabled(self) -> bool:
        return bool(self._config.get("retrieval", {}).get("weaviate_hybrid", False))

    def _weaviate_hybrid_alpha(self) -> float:
        raw = _configured_float(
            self._config.get("retrieval", {}).get("weaviate_hybrid_alpha"),
            name="retrieval.weaviate_hybrid_alpha",
        )
        if raw is None:
            return 0.5
        return min(max(float(raw), 0.0), 1.0)

    def _weaviate_embed_raw_query_enabled(self) -> bool:
        return bool(
            self._config.get("retrieval", {}).get("weaviate_embed_raw_query", False)
        )

    def _quality_cfg(self) -> dict[str, Any]:
        r = self._config.get("retrieval", {})
        return {
            "rerank_min_score": _configured_float(r.get("rerank_min_score"), name="retrieval.rerank_min_score"),
            "max_chunks_for_llm": r.get("max_chunks_for_llm"),
            "max_paths_for_llm": r.get("max_paths_for_llm"),
        }

    def _mmr_cfg(self) -> dict[str, Any]:
        m = self._config.get("retrieval", {}).get("mmr", {})
        return {
            "enabled": m.get("enabled", False),
            "mode": m.get("mode", "lexical"),
            "lambda": float(m.get("lambda", 0.7)),
        }

    # ------------------------------------------------------------------
    # Private — chunk search (v4 API with HTTP GraphQL fallback)
    # ------------------------------------------------------------------

    def _search_chunks(
        self,
        query_vector: list[float],
        limit: int,
        *,
        class_name: str,
        primary_categories: list[str] | None = None,
        secondary_categories: list[str] | None = None,
        trace_id: str = "",
        query_text: str = "",
    ) -> list[dict[str, Any]]:
        if isinstance(query_vector, np.ndarray):
            query_vector = query_vector.tolist()
        elif not isinstance(query_vector, list):
            query_vector = list(query_vector)

        try:
            return self._search_chunks_v4(
                query_vector, limit,
                class_name=class_name,
                primary_categories=primary_categories,
                secondary_categories=secondary_categories,
                trace_id=trace_id,
                query_text=query_text,
            )
        except Exception as exc:
            if _is_missing_weaviate_class_error(exc):
                logger.warning(
                    "[retriever] event=weaviate_class_missing class_name=%s error=%s",
                    class_name, str(exc),
                )
                return []
            if trace_id:
                trace_log(trace_id, "weaviate.step_2.v4_failed_graphql_fallback", {
                    "class_name": class_name,
                    "error": str(exc),
                })
            try:
                return self._search_chunks_graphql(
                    query_vector, limit,
                    class_name=class_name,
                    primary_categories=primary_categories,
                    secondary_categories=secondary_categories,
                    trace_id=trace_id,
                )
            except Exception as graphql_exc:
                if _is_missing_weaviate_class_error(graphql_exc):
                    logger.warning(
                        "[retriever] event=weaviate_class_missing class_name=%s error=%s",
                        class_name, str(graphql_exc),
                    )
                    return []
                raise

    def _search_chunks_v4(
        self,
        query_vector: list[float],
        limit: int,
        *,
        class_name: str,
        primary_categories: list[str] | None = None,
        secondary_categories: list[str] | None = None,
        trace_id: str = "",
        query_text: str = "",
    ) -> list[dict[str, Any]]:
        from weaviate.classes.query import MetadataQuery

        use_hybrid = self._weaviate_hybrid_enabled() and bool((query_text or "").strip())
        alpha = self._weaviate_hybrid_alpha()
        # Hard cosine distance applies to near_vector only. Hybrid BM25 hits must not
        # be wiped by a vector-distance gate (that was zeroing keyword-rescued chunks).
        max_distance = None if use_hybrid else self._max_vector_distance()
        search_type = "hybrid" if use_hybrid else "near_vector"
        logger.debug(
            "[retriever] event=weaviate_search_start class_name=%s limit=%d "
            "query_dim=%d search_type=%s alpha=%s primary_categories=%s "
            "secondary_categories=%s",
            class_name, limit, len(query_vector), search_type,
            alpha if use_hybrid else None,
            primary_categories, secondary_categories,
        )

        if trace_id:
            trace_log(trace_id, "weaviate.step_2.class_query_input", {
                "class_name": class_name,
                "limit": limit,
                "search_type": search_type,
                "weaviate_hybrid_alpha": alpha if use_hybrid else None,
                "bm25_query_text": query_text if use_hybrid else None,
                "query_vector_stats": _vec_stats(query_vector),
                "filters": {
                    "collection": class_name,
                    "domain_constraint": "implicit via Weaviate class/collection",
                    "max_vector_distance": max_distance,
                    "category_boost_only_not_filter": {
                        "primary_categories": primary_categories or [],
                        "secondary_categories": secondary_categories or [],
                    },
                },
            })

        log_retrieval_query(
            logger,
            provider="weaviate",
            operation=search_type,
            query=class_name,
            arguments={
                "collection": class_name,
                "search_type": search_type,
                "limit": limit,
                "max_vector_distance": max_distance,
                "weaviate_hybrid_alpha": alpha if use_hybrid else None,
                "bm25_query_text": query_text if use_hybrid else None,
                "return_properties": _WEAVIATE_PROPS,
                "return_metadata": ["distance", "score"] if use_hybrid else ["distance"],
                "query_vector": query_vector,
                "primary_categories": primary_categories,
                "secondary_categories": secondary_categories,
            },
            source_function="_search_chunks_v4",
        )

        collection = self._wv.collections.get(class_name)
        _t0 = time.perf_counter()
        if use_hybrid:
            query_kwargs: dict[str, Any] = {
                "query": query_text,
                "vector": query_vector,
                "alpha": alpha,
                "limit": limit,
                "return_properties": _WEAVIATE_PROPS,
                "return_metadata": MetadataQuery(distance=True, score=True),
            }
        else:
            query_kwargs = {
                "near_vector": query_vector,
                "limit": limit,
                "return_properties": _WEAVIATE_PROPS,
                "return_metadata": MetadataQuery(distance=True),
            }
            if max_distance is not None:
                query_kwargs["distance"] = max_distance

        _filter_applied = False
        _topped_up_count = 0
        if should_use_category_filter(primary_categories):
            from weaviate.classes.query import Filter
            query_kwargs["filters"] = Filter.by_property("block_category").contains_any(
                primary_categories
            )
            _filter_applied = True

        run_query = collection.query.hybrid if use_hybrid else collection.query.near_vector
        response = run_query(**query_kwargs)

        if _filter_applied and len(response.objects) < limit:
            have_uuids = {str(o.uuid) for o in response.objects}
            unfiltered_kwargs = dict(query_kwargs)
            unfiltered_kwargs.pop("filters")
            unfiltered_response = run_query(**unfiltered_kwargs)
            topup = [o for o in unfiltered_response.objects if str(o.uuid) not in have_uuids]
            needed = limit - len(response.objects)
            _topped_up_count = min(needed, len(topup))
            response.objects = list(response.objects) + topup[:needed]
            logger.info(
                "[retriever] event=category_filter_topup class_name=%s "
                "filtered_count=%d topped_up=%d limit=%d primary_categories=%s",
                class_name, len(have_uuids), _topped_up_count, limit, primary_categories,
            )

        _latency_ms = (time.perf_counter() - _t0) * 1000
        logger.info(
            "[retriever] event=weaviate_search_done class_name=%s results_count=%d "
            "latency_ms=%.1f search_type=%s category_filter_applied=%s",
            class_name, len(response.objects), round(_latency_ms, 1),
            search_type, _filter_applied,
        )

        if trace_id:
            raw_candidates = []
            for i, obj in enumerate(response.objects[:TRACE_TOP_N]):
                props = obj.properties or {}
                meta = obj.metadata
                dist = getattr(meta, "distance", None) if meta else None
                certainty = getattr(meta, "certainty", None) if meta else None
                score = getattr(meta, "score", None) if meta else None
                raw_candidates.append({
                    "rank": i + 1,
                    "uuid": str(obj.uuid) if obj.uuid else "",
                    "title": props.get("source_file") or props.get("kg_node_type") or "",
                    "category": props.get("block_category", ""),
                    "domain": props.get("domain", ""),
                    "distance": _round(dist),
                    "score": _round(score) if score is not None else None,
                    "certainty": _round(certainty) if certainty is not None else None,
                    "masked_text_preview": _short_text(props.get("masked_text")),
                })
            trace_log(trace_id, "weaviate.step_2.class_query_raw_output", {
                "class_name": class_name,
                "raw_count": len(response.objects),
                "search_type": search_type,
                "candidates": raw_candidates,
            })

        for obj in response.objects:
            props = obj.properties or {}
            dist = getattr(obj.metadata, "distance", None) if obj.metadata else None
            logger.debug(
                "[retriever] event=weaviate_chunk class_name=%s weaviate_id=%s "
                "distance=%s category=%s source_file=%s page_number=%s "
                "text='%s'",
                class_name, str(obj.uuid), dist,
                props.get("block_category"), props.get("source_file"),
                props.get("page_number"),
                props.get("masked_text", "") or "",
            )

        return self._chunks_from_objects(
            response.objects,
            primary_categories=primary_categories,
            secondary_categories=secondary_categories,
            trace_id=trace_id,
            class_name=class_name,
        )

    def _search_chunks_graphql(
        self,
        query_vector: list[float],
        limit: int,
        *,
        class_name: str,
        primary_categories: list[str] | None = None,
        secondary_categories: list[str] | None = None,
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        import httpx

        max_distance = self._max_vector_distance()
        logger.warning(
            "[retriever] event=weaviate_v4_fallback_to_graphql class_name=%s",
            class_name,
        )

        if trace_id:
            trace_log(trace_id, "weaviate.step_2.class_query_input", {
                "class_name": class_name,
                "limit": limit,
                "query_vector_stats": _vec_stats(query_vector),
                "filters": {
                    "collection": class_name,
                    "search_type": "graphql_near_vector",
                    "max_vector_distance": max_distance,
                    "category_boost_only_not_filter": {
                        "primary_categories": primary_categories or [],
                        "secondary_categories": secondary_categories or [],
                    },
                },
            })

        wv_cfg = self._config.get("weaviate", {})
        host = wv_cfg.get("host", "localhost")
        port = wv_cfg.get("port", 8080)
        secure = wv_cfg.get("secure", False)
        scheme = "https" if secure else "http"
        graphql_url = f"{scheme}://{host}:{port}/v1/graphql"

        props_str = " ".join(_WEAVIATE_PROPS)
        variable_defs = "$vector: [Float]!, $limit: Int!"
        near_vector = "nearVector: { vector: $vector"
        variables = {"vector": query_vector, "limit": limit}
        if max_distance is not None:
            variable_defs += ", $distance: Float!"
            near_vector += ", distance: $distance"
            variables["distance"] = max_distance
        near_vector += " }"
        query = (
            f"query Get({variable_defs}) {{ "
            "Get { "
            + class_name
            + f"({near_vector}, limit: $limit) {{ "
            "_additional { distance id } "
            + props_str
            + " } } }"
        )
        payload = {"query": query, "variables": variables}

        log_retrieval_query(
            logger,
            provider="weaviate",
            operation="graphql_near_vector",
            query=query,
            arguments={
                "collection": class_name,
                "graphql_url": graphql_url,
                "limit": limit,
                "max_vector_distance": max_distance,
                "variables": payload["variables"],
            },
            source_function="_search_chunks_graphql",
        )

        _t0 = time.perf_counter()
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(graphql_url, json=payload)
            resp.raise_for_status()
        _latency_ms = (time.perf_counter() - _t0) * 1000
        data = resp.json()
        if "errors" in data:
            msgs = [e.get("message", str(e)) for e in data["errors"]]
            raise RuntimeError(f"Weaviate GraphQL errors: {'; '.join(msgs)}")
        items = data.get("data", {}).get("Get", {}).get(class_name, [])
        logger.info(
            "[retriever] event=weaviate_graphql_done class_name=%s results_count=%d "
            "latency_ms=%.1f",
            class_name, len(items), round(_latency_ms, 1),
        )

        if trace_id:
            raw_candidates = []
            for i, item in enumerate(items[:TRACE_TOP_N]):
                additional = item.get("_additional", {})
                raw_candidates.append({
                    "rank": i + 1,
                    "uuid": additional.get("id", ""),
                    "title": item.get("source_file") or item.get("kg_node_type") or "",
                    "category": item.get("block_category", ""),
                    "domain": item.get("domain", ""),
                    "distance": _round(additional.get("distance")),
                    "certainty": None,
                    "masked_text_preview": _short_text(item.get("masked_text")),
                })
            trace_log(trace_id, "weaviate.step_2.graphql_raw_output", {
                "class_name": class_name,
                "raw_count": len(items),
                "candidates": raw_candidates,
            })

        return self._chunks_from_graphql_items(
            items,
            primary_categories=primary_categories,
            secondary_categories=secondary_categories,
            trace_id=trace_id,
            class_name=class_name,
        )

    def _chunks_from_objects(
        self,
        objects: Any,
        *,
        primary_categories: list[str] | None = None,
        secondary_categories: list[str] | None = None,
        trace_id: str = "",
        class_name: str = "",
    ) -> list[dict[str, Any]]:
        primary = set(primary_categories or [])
        secondary = set(secondary_categories or [])
        chunks: list[dict[str, Any]] = []
        base_score_items: list[dict[str, Any]] = []
        boost_items: list[dict[str, Any]] = []

        for obj in objects:
            meta = obj.metadata
            dist = getattr(meta, "distance", None) if meta else None
            hybrid_score = getattr(meta, "score", None) if meta else None
            if dist is not None:
                base_score = max(1.0 - float(dist), 0.0)
                score_calc = f"max(1 - {dist}, 0) = {_round(base_score)}"
            elif hybrid_score is not None:
                base_score = max(min(float(hybrid_score), 1.0), 0.0)
                score_calc = f"hybrid_score={hybrid_score} → {_round(base_score)}"
            else:
                base_score = 0.0
                score_calc = "no distance/score → 0"
            props = obj.properties or {}
            cat = props.get("block_category", "")
            weaviate_id = str(obj.uuid) if obj.uuid else ""
            title = props.get("source_file") or props.get("kg_node_type") or ""

            base_score_items.append({
                "uuid": weaviate_id,
                "title": title,
                "distance": _round(dist),
                "hybrid_score": _round(hybrid_score) if hybrid_score is not None else None,
                "base_score": _round(base_score),
                "calculation": score_calc,
            })

            if primary:
                if cat in primary:
                    boosted = base_score * 1.2
                elif cat in secondary:
                    boosted = base_score * 1.0
                else:
                    boosted = base_score * 0.9
            else:
                boosted = base_score

            rounded_boosted = round(min(boosted, 1.0), 6)
            match_label = _category_match_label(cat, primary, secondary)
            multiplier = _weaviate_boost_multiplier(cat, primary, secondary)
            boost_items.append({
                "uuid": weaviate_id,
                "title": title,
                "category": cat,
                "category_match": match_label,
                "base_score": _round(base_score),
                "boost_multiplier": multiplier,
                "boosted_score": _round(rounded_boosted),
                "calculation": f"{_round(base_score)} * {multiplier} = {_round(rounded_boosted)}",
            })

            chunks.append({
                **dict(props),
                "_base_score": base_score,
                "_boosted_score": rounded_boosted,
                "_weaviate_id": weaviate_id,
            })

        if trace_id:
            trace_log(trace_id, "weaviate.step_3.base_score_calculation", {
                "class_name": class_name,
                "formula": "base_score = max(1 - distance, 0)",
                "items": base_score_items[:TRACE_TOP_N],
            })
            trace_log(trace_id, "weaviate.step_4.category_boost_calculation", {
                "class_name": class_name,
                "primary_categories": list(primary),
                "secondary_categories": list(secondary),
                "boost_rules": {
                    "primary": 1.2,
                    "secondary": 1.0,
                    "other": 0.9,
                    "no_primary_pattern": 1.0,
                },
                "items": boost_items[:TRACE_TOP_N],
            })

        chunks.sort(key=lambda c: c["_boosted_score"], reverse=True)
        return chunks

    def _chunks_from_graphql_items(
        self,
        items: list[dict[str, Any]],
        *,
        primary_categories: list[str] | None = None,
        secondary_categories: list[str] | None = None,
        trace_id: str = "",
        class_name: str = "",
    ) -> list[dict[str, Any]]:
        primary = set(primary_categories or [])
        secondary = set(secondary_categories or [])
        chunks: list[dict[str, Any]] = []
        base_score_items: list[dict[str, Any]] = []
        boost_items: list[dict[str, Any]] = []

        for item in items:
            item_copy = dict(item)
            additional = item_copy.pop("_additional", {})
            dist = additional.get("distance")
            base_score = max(1.0 - (dist or 0.0), 0.0)
            cat = item_copy.get("block_category", "")
            weaviate_id = additional.get("id", "")
            title = item_copy.get("source_file") or item_copy.get("kg_node_type") or ""

            base_score_items.append({
                "uuid": weaviate_id,
                "title": title,
                "distance": _round(dist),
                "base_score": _round(base_score),
                "calculation": f"max(1 - {dist}, 0) = {_round(base_score)}",
            })

            if primary:
                if cat in primary:
                    boosted = base_score * 1.2
                elif cat in secondary:
                    boosted = base_score * 1.0
                else:
                    boosted = base_score * 0.9
            else:
                boosted = base_score

            rounded_boosted = round(min(boosted, 1.0), 6)
            match_label = _category_match_label(cat, primary, secondary)
            multiplier = _weaviate_boost_multiplier(cat, primary, secondary)
            boost_items.append({
                "uuid": weaviate_id,
                "title": title,
                "category": cat,
                "category_match": match_label,
                "base_score": _round(base_score),
                "boost_multiplier": multiplier,
                "boosted_score": _round(rounded_boosted),
                "calculation": f"{_round(base_score)} * {multiplier} = {_round(rounded_boosted)}",
            })

            chunks.append({
                **item_copy,
                "_base_score": base_score,
                "_boosted_score": rounded_boosted,
                "_weaviate_id": weaviate_id,
            })

        if trace_id:
            trace_log(trace_id, "weaviate.step_3.base_score_calculation", {
                "class_name": class_name,
                "formula": "base_score = max(1 - distance, 0)",
                "items": base_score_items[:TRACE_TOP_N],
            })
            trace_log(trace_id, "weaviate.step_4.category_boost_calculation", {
                "class_name": class_name,
                "primary_categories": list(primary),
                "secondary_categories": list(secondary),
                "boost_rules": {
                    "primary": 1.2,
                    "secondary": 1.0,
                    "other": 0.9,
                    "no_primary_pattern": 1.0,
                },
                "items": boost_items[:TRACE_TOP_N],
            })

        chunks.sort(key=lambda c: c["_boosted_score"], reverse=True)
        return chunks

    # ------------------------------------------------------------------
    # Private — graph seed selection (Phase 1)
    # ------------------------------------------------------------------

    # ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====
    LEXICAL_GATE_STOPWORDS = frozenset({
        "a", "an", "the",
        "our", "current", "new",
        "has", "have", "had",
        "if", "we", "would", "need",
        "from", "to", "for", "of", "in", "on", "and", "or",
        "what", "which", "who", "when", "where", "why", "how",
        "is", "are", "was", "were", "be", "been",
        "test", "newly", "around",
    })

    def _graph_seed_config(self) -> dict[str, Any]:
        cfg = self._config.get("retrieval", {}).get("graph_seed", {})
        return {
            "semantic_weight": cfg.get("semantic_weight", 0.55),
            "lexical_weight": cfg.get("lexical_weight", 0.45),
            "structural_weight": cfg.get("structural_weight", 0.15),
            "semantic_candidate_limit": cfg.get("semantic_candidate_limit", 100),
            "lexical_candidate_limit": cfg.get("lexical_candidate_limit", 100),
            "final_seed_limit": cfg.get("final_seed_limit", 8),
            "semantic_scan_limit": cfg.get("semantic_scan_limit"),
            "lexical_gate_min_score": cfg.get("lexical_gate_min_score", 10.0),
            "lexical_gate_top_rank_allowance": cfg.get(
                "lexical_gate_top_rank_allowance", 20,
            ),
            "lexical_gate_min_top_rank_score": cfg.get(
                "lexical_gate_min_top_rank_score", 5.0,
            ),
        }

    def _chunk_scoped_graph_enabled(self) -> bool:
        return bool(
            self._config.get("retrieval", {}).get("chunk_scoped_graph", True)
        )

    def _strict_chunk_path_evidence_enabled(self) -> bool:
        # Default False: allow upstream/downstream from chunk seeds; use evidence boost.
        return bool(
            self._config.get("retrieval", {}).get("strict_chunk_path_evidence", False)
        )

    def _chunk_evidence_path_boost(self) -> float:
        raw = self._config.get("retrieval", {}).get("chunk_evidence_path_boost", 1.25)
        try:
            value = float(raw)
        except (TypeError, ValueError):
            value = 1.25
        return value if value > 1.0 else 1.0

    def _journey_expansion_enabled(self) -> bool:
        """Directed upstream+downstream walks from chunk seeds (leadership journey mode)."""
        return bool(
            self._config.get("retrieval", {}).get("journey_expansion", True)
        )

    def _journey_hop_decay(self) -> float:
        # Default 1.0 = no hop-length scoring (aligned with journey/sequential ask).
        raw = self._config.get("retrieval", {}).get("journey_hop_decay", 1.0)
        try:
            value = float(raw)
        except (TypeError, ValueError):
            value = 1.0
        if value <= 0.0 or value > 1.0:
            return 1.0
        return value

    def _journey_path_limit_multiplier(self) -> int:
        raw = self._config.get("retrieval", {}).get("journey_path_limit_multiplier", 8)
        try:
            value = int(raw)
        except (TypeError, ValueError):
            value = 8
        return max(3, value)

    def _path_decay_for_hops(self, hop_count: int, *, journey: bool) -> float:
        """Base path score before chunk-evidence boost.

        Journey mode defaults to flat hop factor (1.0 ** hops = 1.0): we do not
        rank by path length. Non-journey legacy mode keeps 0.9 ** hops.
        """
        hops = max(int(hop_count), 0)
        if hops <= 0:
            return 1.0
        base = self._journey_hop_decay() if journey else 0.9
        return float(base ** hops)

    @staticmethod
    def _block_ids_from_chunks(chunks: list[dict[str, Any]]) -> list[str]:
        """Deduped Weaviate UUIDs / Neo4j block_ids from chunk hits."""
        seen: set[str] = set()
        block_ids: list[str] = []
        for chunk in chunks:
            bid = str(chunk.get("_weaviate_id") or chunk.get("block_id") or "").strip()
            if bid and bid not in seen:
                seen.add(bid)
                block_ids.append(bid)
        return block_ids

    @staticmethod
    def _path_evidence_block_ids(path: dict[str, Any]) -> list[str]:
        """Collect non-empty source_block_id values from a path's provenance."""
        ids: list[str] = []
        seen: set[str] = set()
        for prov in path.get("_prov_chain") or []:
            if not isinstance(prov, dict):
                continue
            bid = str(prov.get("source_block_id") or "").strip()
            if bid and bid not in seen:
                seen.add(bid)
                ids.append(bid)
        primary = str(path.get("_source_block_id") or "").strip()
        if primary and primary not in seen:
            ids.append(primary)
        return ids

    @classmethod
    def _path_grounded_in_chunk_blocks(
        cls,
        path: dict[str, Any],
        allowed_block_ids: set[str],
    ) -> bool:
        """True when every evidence block_id is in the Weaviate chunk set.

        Requires at least one evidence block_id. Empty provenance fails strict mode.
        """
        if not allowed_block_ids:
            return False
        evidence = cls._path_evidence_block_ids(path)
        if not evidence:
            return False
        return all(bid in allowed_block_ids for bid in evidence)

    def _filter_paths_to_chunk_blocks(
        self,
        paths: list[dict[str, Any]],
        block_ids: list[str],
        *,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """Strict end-goal filter: keep only paths evidenced by Weaviate chunk block_ids."""
        allowed = set(block_ids)
        kept: list[dict[str, Any]] = []
        dropped: list[dict[str, Any]] = []
        for path in paths:
            if self._path_grounded_in_chunk_blocks(path, allowed):
                kept.append(path)
            else:
                dropped.append(path)

        trace_log(trace_id, "neo4j.strict_chunk_path_evidence", {
            "allowed_block_ids_count": len(allowed),
            "allowed_block_ids": list(block_ids)[:TRACE_TOP_N],
            "before_count": len(paths),
            "after_count": len(kept),
            "dropped_count": len(dropped),
            "rule": (
                "keep path only if every non-empty source_block_id on the path "
                "is in the Weaviate chunk block_id set; drop paths with no evidence ids"
            ),
            "kept_preview": [
                {
                    "symbolic": p.get("chain_symbolic"),
                    "evidence_block_ids": self._path_evidence_block_ids(p),
                }
                for p in kept[:TRACE_TOP_N]
            ],
            "dropped_preview": [
                {
                    "symbolic": p.get("chain_symbolic"),
                    "evidence_block_ids": self._path_evidence_block_ids(p),
                }
                for p in dropped[:TRACE_TOP_N]
            ],
        })
        logger.info(
            "[retriever] event=strict_chunk_path_filter request_id=%s trace_id=%s "
            "before=%d after=%d dropped=%d allowed_block_ids=%d",
            request_id, trace_id, len(paths), len(kept), len(dropped), len(allowed),
        )
        return kept

    def _boost_paths_with_chunk_evidence(
        self,
        paths: list[dict[str, Any]],
        block_ids: list[str],
        *,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """Soft grounding: keep all seed-anchored paths; boost those with chunk evidence.

        A path is boosted when any of its provenance source_block_id values overlap the
        retrieved Weaviate chunk block_id set. Paths from sibling pages / linked modules
        remain (unlike strict mode) so upstream/downstream journey is preserved.
        """
        boost = self._chunk_evidence_path_boost()
        allowed = set(block_ids)
        if not paths or not allowed or boost <= 1.0:
            return paths

        boosted_count = 0
        for path in paths:
            evidence = self._path_evidence_block_ids(path)
            grounded = any(bid in allowed for bid in evidence)
            path["_chunk_evidence_grounded"] = grounded
            if not grounded:
                continue
            base = float(path.get("_decay_score") or 0.0)
            path["_decay_score"] = round(base * boost, 4)
            path["_chunk_evidence_boost"] = boost
            boosted_count += 1

        paths.sort(
            key=lambda p: float(p.get("_decay_score") or 0.0),
            reverse=True,
        )

        trace_log(trace_id, "neo4j.chunk_evidence_path_boost", {
            "boost_factor": boost,
            "allowed_block_ids_count": len(allowed),
            "path_count": len(paths),
            "boosted_count": boosted_count,
            "rule": (
                "keep all seed-anchored paths; multiply _decay_score by boost_factor "
                "when any path source_block_id overlaps Weaviate chunk block_ids"
            ),
            "boosted_preview": [
                {
                    "symbolic": p.get("chain_symbolic"),
                    "decay_score": p.get("_decay_score"),
                    "evidence_block_ids": self._path_evidence_block_ids(p),
                }
                for p in paths
                if p.get("_chunk_evidence_grounded")
            ][:TRACE_TOP_N],
        })
        logger.info(
            "[retriever] event=chunk_evidence_path_boost request_id=%s trace_id=%s "
            "paths=%d boosted=%d factor=%.2f",
            request_id, trace_id, len(paths), boosted_count, boost,
        )
        return paths

    @staticmethod
    def _min_max_normalize(values: list[float]) -> list[float]:
        if not values:
            return []

        min_v = min(values)
        max_v = max(values)

        if max_v == min_v:
            return [1.0 if v > 0 else 0.0 for v in values]

        return [(v - min_v) / (max_v - min_v) for v in values]

    @staticmethod
    def _cosine_similarity(a: list[float], b: list[float]) -> float:
        a_np = np.array(a, dtype=float)
        b_np = np.array(b, dtype=float)
        norm_a = float(np.linalg.norm(a_np))
        norm_b = float(np.linalg.norm(b_np))
        if norm_a == 0.0 or norm_b == 0.0:
            return 0.0
        return float(np.dot(a_np, b_np) / (norm_a * norm_b + 1e-9))

    @staticmethod
    def _embedding_to_list(embedding: Any) -> list[float] | None:
        if embedding is None:
            return None
        if isinstance(embedding, list):
            return [float(x) for x in embedding]
        if isinstance(embedding, np.ndarray):
            return [float(x) for x in embedding.tolist()]
        return None

    def _build_lexical_query(self, query: str) -> str:
        tokens = re.findall(r"[A-Za-z0-9_]+", query or "")
        if not tokens:
            return query or ""

        boosted_tokens = []
        for token in tokens:
            if token.isupper() and len(token) <= 6:
                boosted_tokens.append(f"{token}^3")
            else:
                boosted_tokens.append(token)

        return " ".join(boosted_tokens)

    @staticmethod
    def _lexical_terms(raw_query: str) -> list[str]:
        return re.findall(r"[A-Za-z0-9_]+", raw_query or "")

    @staticmethod
    def _exact_entity_name_match(name: str | None, term: str) -> bool:
        if not name:
            return False
        if term.isupper() and len(term) <= 6:
            return name.upper() == term.upper()
        return name.lower() == term.lower()

    @staticmethod
    def _aliases_as_list(aliases: Any) -> list[str]:
        if aliases is None:
            return []
        if isinstance(aliases, list):
            return [str(a) for a in aliases]
        return [str(aliases)]

    @staticmethod
    def _tokenize_for_bm25(text: str) -> list[str]:
        return [t.lower() for t in re.findall(r"[A-Za-z0-9_]+", text or "")]

    @staticmethod
    def _neo4j_description(value: Any) -> str | None:
        """Return Neo4j description only when present/non-blank."""
        text = str(value or "").strip()
        return text or None

    def format_node_for_retrieval(
        self,
        name: str | None,
        *,
        description: str | None = None,
        kg_node_type: str | None = None,
        name_display: str | None = None,
    ) -> tuple[str, str]:
        """Return ``(canonical_name, display_name)`` for retrieval surfaces.

        ``canonical_name`` is the short entity label used as API ``name``.
        ``display_name`` is used for hops / chain_natural / source_evidence:

        1. Neo4j instance ``description`` → ``FR-04 : The system shall…``
        2. bare ID / name / name_display (no ontology fallback)
        """
        canonical = (name or name_display or "").strip() or "unknown"
        instance_desc = (description or "").strip()
        if instance_desc:
            if instance_desc.lower().startswith(canonical.lower()):
                return canonical, instance_desc
            return canonical, f"{canonical} : {instance_desc}"

        display = (name_display or name or "").strip() or canonical
        return canonical, display

    def _node_for_retrieval(self, node: dict[str, Any]) -> dict[str, Any]:
        """Attach canonical vs enriched display fields on a path node.

        ``name`` stays the short entity label; ``description`` is separate.
        ``display_name`` keeps the combined ``Name : description`` form for
        chain_natural / hops / evidence surfaces.
        """
        kg_type = node.get("type") or node.get("kg_node_type")
        description = self._neo4j_description(node.get("description"))
        canonical, display = self.format_node_for_retrieval(
            node.get("name"),
            description=description,
            kg_node_type=kg_type,
            name_display=node.get("name_display"),
        )
        enriched = dict(node)
        enriched["canonical_name"] = canonical
        enriched["name"] = canonical
        enriched["display_name"] = display
        enriched["type"] = kg_type or enriched.get("type") or ""
        if description:
            enriched["description"] = description
        else:
            enriched.pop("description", None)
        return enriched

    def _bm25_query_tokens(self, terms: list[str]) -> list[str]:
        """Build BM25 query tokens; repeat acronyms for term-weight boost."""
        query_tokens: list[str] = []
        for term in terms:
            token = term.lower()
            if term.isupper() and len(term) <= 6:
                query_tokens.extend([token] * 3)
            else:
                query_tokens.append(token)
        return query_tokens

    def _entity_lexical_document(self, row: dict[str, Any]) -> str:
        alias_list = self._aliases_as_list(row.get("aliases"))
        parts = [
            row.get("name") or "",
            row.get("name_display") or "",
            (row.get("description") or "").strip(),
            *alias_list,
        ]
        return " ".join(p for p in parts if p)

    def _bm25_lexical_scores(
        self,
        rows: list[dict[str, Any]],
        terms: list[str],
    ) -> list[float]:
        if not rows or not terms:
            return [0.0] * len(rows)

        docs = [self._tokenize_for_bm25(self._entity_lexical_document(row)) for row in rows]
        bm25 = BM25Okapi(docs)
        query_tokens = self._bm25_query_tokens(terms)
        raw_scores = bm25.get_scores(query_tokens)

        scores: list[float] = []
        for i, row in enumerate(rows):
            bonus = 0.0
            for term in terms:
                if self._exact_entity_name_match(row.get("name"), term):
                    bonus += 2.0
            scores.append(float(raw_scores[i]) + bonus)
        return scores

    def _build_semantic_cypher(
        self, domain_key: str | None, *, with_category_filter: bool,
    ) -> tuple[str, dict[str, Any]]:
        category_clause = "  AND e.kg_node_type IN $primary_categories\n" if with_category_filter else ""
        if domain_key:
            cypher = (
                "// ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====\n"
                "MATCH (e)-[:NODE_IN_DOMAIN]->(:DomainRoot {domain: $domain_key})\n"
                "WHERE e.name IS NOT NULL\n"
                "  AND e.kg_node_type IS NOT NULL\n"
                "  AND e.entity_id IS NOT NULL\n"
                "  AND NOT e:Block\n"
                "  AND NOT e:Document\n"
                + category_clause +
                "RETURN\n"
                "  e.entity_id AS entity_id,\n"
                "  e.name AS name,\n"
                "  coalesce(e.name_display, e.name) AS name_display,\n"
                "  coalesce(e.description, \"\") AS description,\n"
                "  e.kg_node_type AS kg_node_type,\n"
                "  coalesce(e.domain, $domain_key, \"\") AS domain,\n"
                "  e.embedding AS embedding,\n"
                "  coalesce(e.pagerank, 0.0) AS pagerank\n"
                "ORDER BY e.entity_id"
            )
            params: dict[str, Any] = {"domain_key": domain_key}
        else:
            cypher = (
                "// ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====\n"
                "MATCH (e)\n"
                "WHERE e.name IS NOT NULL\n"
                "  AND e.kg_node_type IS NOT NULL\n"
                "  AND e.entity_id IS NOT NULL\n"
                "  AND NOT e:Block\n"
                "  AND NOT e:Document\n"
                + category_clause +
                "RETURN\n"
                "  e.entity_id AS entity_id,\n"
                "  e.name AS name,\n"
                "  coalesce(e.name_display, e.name) AS name_display,\n"
                "  coalesce(e.description, \"\") AS description,\n"
                "  e.kg_node_type AS kg_node_type,\n"
                "  coalesce(e.domain, \"\") AS domain,\n"
                "  e.embedding AS embedding,\n"
                "  coalesce(e.pagerank, 0.0) AS pagerank\n"
                "ORDER BY e.entity_id"
            )
            params = {}
        return cypher, params

    def _run_semantic_candidate_query(
        self, cypher: str, params: dict[str, Any], *, request_id: str = "",
    ) -> list[dict[str, Any]]:
        log_retrieval_query(
            logger, provider="neo4j", operation="seed_semantic_query",
            query=cypher, arguments={"params": params},
            source_function="_retrieve_semantic_entity_candidates", request_id=request_id,
        )
        with self._neo4j.session() as session:
            result = session.run(cypher, **params)
            return [dict(r) for r in result]

    def _score_semantic_rows(
        self, rows: list[dict[str, Any]], query_embedding: list[float], domain_key: str | None,
    ) -> list[dict[str, Any]]:
        missing_indices: list[int] = []
        missing_texts: list[str] = []
        for i, row in enumerate(rows):
            if self._embedding_to_list(row.get("embedding")) is not None:
                continue
            missing_indices.append(i)
            missing_texts.append(
                self._neo4j_description(row.get("description"))
                or row.get("name_display")
                or row.get("name")
                or ""
            )

        fallback_embeddings: dict[int, list[float]] = {}
        if missing_texts:
            encoded = self._embedder.encode(missing_texts)
            for idx, vec in zip(missing_indices, encoded):
                fallback_embeddings[idx] = [float(x) for x in vec]

        scored_rows: list[dict[str, Any]] = []
        for i, row in enumerate(rows):
            entity_embedding = self._embedding_to_list(row.get("embedding"))
            if entity_embedding is None:
                entity_embedding = fallback_embeddings.get(i)
            semantic_score = (
                0.0 if entity_embedding is None
                else self._cosine_similarity(query_embedding, entity_embedding)
            )
            scored_rows.append({
                "entity_id": row.get("entity_id"),
                "name": row.get("name"),
                "name_display": row.get("name_display"),
                "description": self._neo4j_description(row.get("description")),
                "kg_node_type": row.get("kg_node_type"),
                "domain": row.get("domain") or domain_key or "",
                "semantic_score": semantic_score,
                "pagerank": float(row.get("pagerank") or 0.0),
            })
        return scored_rows

    # kg_node_type -> vector index name, matches the per-label indexes already
    # created in Neo4j (SHOW INDEXES WHERE type = 'VECTOR'). Labels not present
    # here (e.g. types with no populated index) fall through to legacy scan only.
    _VECTOR_INDEX_MAP: dict[str, str] = {
        "AcceptanceCriteria": "vector_acceptancecriteria_embedding",
        "Actor": "vector_actor_embedding",
        "Control": "vector_control_embedding",
        "DataEntity": "vector_dataentity_embedding",
        "Defect": "vector_defect_embedding",
        "FormCapture": "vector_formcapture_embedding",
        "Function": "vector_function_embedding",
        "Incident": "vector_incident_embedding",
        "Process": "vector_process_embedding",
        "ProductLine": "vector_productline_embedding",
        "Regulation": "vector_regulation_embedding",
        "Requirement": "vector_requirement_embedding",
        "Risk": "vector_risk_embedding",
        "Rule": "vector_rule_embedding",
        "SubFunction": "vector_subfunction_embedding",
        "System": "vector_system_embedding",
        "TestCase": "vector_testcase_embedding",
        "TestDataSet": "vector_testdataset_embedding",
        "TestScenario": "vector_testscenario_embedding",
        "UserStory": "vector_userstory_embedding",
    }

    def _query_vector_index(
        self, index_name: str, query_embedding: list[float], k: int,
        *, domain_key: str | None, request_id: str = "",
    ) -> list[dict[str, Any]]:
        """Single-index ANN lookup. No domain filter at the index level
        (Neo4j vector indexes don't support it) -- over-fetches k and lets
        the caller filter by domain in Python."""
        cypher = (
            "CALL db.index.vector.queryNodes($index_name, $k, $query_embedding) "
            "YIELD node, score "
            "WHERE node.entity_id IS NOT NULL "
            "RETURN node.entity_id AS entity_id, node.name AS name, "
            "  coalesce(node.name_display, node.name) AS name_display, "
            "  coalesce(node.description, \"\") AS description, "
            "  node.kg_node_type AS kg_node_type, "
            "  coalesce(node.domain, \"\") AS domain, "
            "  coalesce(node.pagerank, 0.0) AS pagerank, "
            "  score AS semantic_score"
        )
        params = {"index_name": index_name, "k": k, "query_embedding": query_embedding}
        log_retrieval_query(
            logger, provider="neo4j", operation="seed_semantic_vector_index_query",
            query=cypher, arguments={"params": {**params, "query_embedding": "<vector>"}},
            source_function="_query_vector_index", request_id=request_id,
        )
        with self._neo4j.session() as session:
            result = session.run(cypher, **params)
            rows = [dict(r) for r in result]
        if domain_key:
            rows = [r for r in rows if (r.get("domain") or domain_key) == domain_key]
        return rows

    def _retrieve_semantic_entity_candidates(
        self,
        query_embedding: list[float],
        domain_key: str | None,
        limit: int,
        *,
        primary_categories: list[str] | None = None,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """Vector-index-first seed retrieval. Tries fast ANN lookup(s) via
        Neo4j's native vector indexes; if that comes up short (index gap,
        domain-filtering shrinkage, or node missing an embedding/index
        coverage), tops up via the legacy full-scan-and-score method as a
        safety net -- same top-up/dedup design as the Rank 3 category
        filter, reused here for a different reason (speed vs correctness
        coverage instead of category coverage)."""
        use_filter = should_use_category_filter(primary_categories)
        if use_filter:
            index_names = [
                self._VECTOR_INDEX_MAP[c] for c in primary_categories
                if c in self._VECTOR_INDEX_MAP
            ]
        else:
            index_names = list(self._VECTOR_INDEX_MAP.values())

        over_fetch = max(limit * 5, limit + 20)
        seen_ids: set[str] = set()
        indexed_rows: list[dict[str, Any]] = []
        # Parallelized: each index query is an independent network round-trip
        # to Neo4j (I/O-bound, releases the GIL), so a thread pool genuinely
        # helps here -- sequential fan-out across up to ~20 indexes (the
        # "any" / no-category-filter case) was the dominant cost pushing
        # total latency over the <3s target.
        max_workers = min(len(index_names), 10) or 1
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_index = {
                executor.submit(
                    self._query_vector_index, index_name, query_embedding, over_fetch,
                    domain_key=domain_key, request_id=request_id,
                ): index_name
                for index_name in index_names
            }
            for future in as_completed(future_to_index):
                index_name = future_to_index[future]
                try:
                    rows = future.result()
                except Exception as exc:
                    logger.warning(
                        "[retriever] event=vector_index_query_failed index=%s error=%s",
                        index_name, exc,
                    )
                    continue
                for r in rows:
                    eid = r.get("entity_id")
                    if eid and eid not in seen_ids:
                        seen_ids.add(eid)
                        indexed_rows.append(r)

        indexed_rows.sort(key=lambda r: r["semantic_score"], reverse=True)
        top_rows = indexed_rows[:limit]

        legacy_topped_up = 0
        if len(top_rows) < limit:
            needed = limit - len(top_rows)
            legacy_candidates = self._retrieve_semantic_entity_candidates_legacy_scan(
                query_embedding, domain_key, limit,
                primary_categories=primary_categories,
                request_id=request_id, trace_id=trace_id,
            )
            legacy_new = [r for r in legacy_candidates if r.get("entity_id") not in seen_ids]
            legacy_topped_up = min(needed, len(legacy_new))
            top_rows = top_rows + legacy_new[:needed]
            top_rows.sort(key=lambda r: r["semantic_score"], reverse=True)
            logger.info(
                "[retriever] event=vector_index_legacy_topup request_id=%s "
                "indexed_count=%d legacy_topped_up=%d limit=%d",
                request_id, len(seen_ids), legacy_topped_up, limit,
            )

        trace_log(trace_id, "semantic_candidates_vector_index", {
            "index_names_queried": index_names,
            "indexed_count": len(indexed_rows),
            "legacy_topped_up": legacy_topped_up,
            "returned_count": len(top_rows),
        })
        logger.debug(
            "[retriever] event=seed_semantic_candidates_vector request_id=%s trace_id=%s "
            "indexed=%d legacy_topped_up=%d returned=%d",
            request_id, trace_id, len(indexed_rows), legacy_topped_up, len(top_rows),
        )
        return top_rows

    def _retrieve_semantic_entity_candidates_legacy_scan(
        self,
        query_embedding: list[float],
        domain_key: str | None,
        limit: int,
        *,
        primary_categories: list[str] | None = None,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        graph_seed_cfg = self._graph_seed_config()
        semantic_scan_limit = graph_seed_cfg.get("semantic_scan_limit")
        use_filter = should_use_category_filter(primary_categories)

        cypher, params = self._build_semantic_cypher(domain_key, with_category_filter=use_filter)
        if use_filter:
            params["primary_categories"] = primary_categories
        if semantic_scan_limit is not None:
            cypher += "\nLIMIT $semantic_scan_limit"
            params["semantic_scan_limit"] = semantic_scan_limit
        cypher += "\n// ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 ====="

        trace_log(trace_id, "semantic_candidates.query_input", {
            "cypher": cypher, "params": params, "domain_filter": domain_key,
            "semantic_scan_limit": semantic_scan_limit, "semantic_candidate_limit": limit,
            "primary_categories": primary_categories,
        })

        rows = self._run_semantic_candidate_query(cypher, params, request_id=request_id)
        scored_rows = self._score_semantic_rows(rows, query_embedding, domain_key)
        scored_rows.sort(key=lambda r: r["semantic_score"], reverse=True)

        topped_up_count = 0
        if use_filter and len(scored_rows) < limit:
            have_ids = {r["entity_id"] for r in scored_rows}
            unfiltered_cypher, unfiltered_params = self._build_semantic_cypher(domain_key, with_category_filter=False)
            if semantic_scan_limit is not None:
                unfiltered_cypher += "\nLIMIT $semantic_scan_limit"
                unfiltered_params["semantic_scan_limit"] = semantic_scan_limit
            unfiltered_cypher += "\n// ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 ====="
            unfiltered_rows = self._run_semantic_candidate_query(unfiltered_cypher, unfiltered_params, request_id=request_id)
            unfiltered_scored = self._score_semantic_rows(unfiltered_rows, query_embedding, domain_key)
            unfiltered_scored.sort(key=lambda r: r["semantic_score"], reverse=True)
            topup = [r for r in unfiltered_scored if r["entity_id"] not in have_ids]
            needed = limit - len(scored_rows)
            topped_up_count = min(needed, len(topup))
            scored_rows = scored_rows + topup[:needed]
            scored_rows.sort(key=lambda r: r["semantic_score"], reverse=True)
            logger.info(
                "[retriever] event=semantic_category_topup request_id=%s "
                "filtered_count=%d topped_up=%d limit=%d primary_categories=%s",
                request_id, len(have_ids), topped_up_count, limit, primary_categories,
            )

        top_rows = scored_rows[:limit]

        trace_log(trace_id, "semantic_candidates", {
            "fetched_count": len(rows),
            "scored_count": len(scored_rows),
            "returned_count": len(top_rows),
            "semantic_candidate_limit": limit,
            "topped_up_count": topped_up_count,
            "candidates": [
                {
                    "entity_id": r.get("entity_id"), "name": r.get("name"),
                    "kg_node_type": r.get("kg_node_type"),
                    "semantic_score": _round(r.get("semantic_score")),
                    "domain": r.get("domain") or "",
                }
                for r in top_rows[:TRACE_TOP_N]
            ],
        })

        logger.debug(
            "[retriever] event=seed_semantic_candidates request_id=%s trace_id=%s "
            "fetched=%d scored=%d returned=%d topped_up=%d",
            request_id, trace_id, len(rows), len(scored_rows), len(top_rows), topped_up_count,
        )

        return top_rows

    def _build_lexical_cypher(
        self, domain_key: str | None, *, with_category_filter: bool,
    ) -> tuple[str, dict[str, Any]]:
        category_clause = "  AND e.kg_node_type IN $primary_categories\n" if with_category_filter else ""
        if domain_key:
            cypher = (
                "// ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====\n"
                "MATCH (e)-[:NODE_IN_DOMAIN]->(:DomainRoot {domain: $domain_key})\n"
                "WHERE e.name IS NOT NULL\n"
                "  AND e.kg_node_type IS NOT NULL\n"
                "  AND e.entity_id IS NOT NULL\n"
                "  AND NOT e:Block\n"
                "  AND NOT e:Document\n"
                + category_clause +
                "  AND any(term IN $terms WHERE\n"
                "    toLower(coalesce(e.name, \"\")) CONTAINS toLower(term)\n"
                "    OR toLower(coalesce(e.name_display, \"\")) CONTAINS toLower(term)\n"
                "    OR toLower(coalesce(e.description, \"\")) CONTAINS toLower(term)\n"
                "    OR any(a IN coalesce(e.aliases, []) WHERE toLower(a) CONTAINS toLower(term))\n"
                "  )\n"
                "RETURN\n"
                "  e.entity_id AS entity_id,\n"
                "  e.name AS name,\n"
                "  coalesce(e.name_display, e.name) AS name_display,\n"
                "  coalesce(e.description, \"\") AS description,\n"
                "  e.kg_node_type AS kg_node_type,\n"
                "  e.aliases AS aliases,\n"
                "  coalesce(e.pagerank, 0.0) AS pagerank\n"
                "ORDER BY e.entity_id\n"
                "// ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 ====="
            )
            params: dict[str, Any] = {"domain_key": domain_key}
        else:
            cypher = (
                "// ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====\n"
                "MATCH (e)\n"
                "WHERE e.name IS NOT NULL\n"
                "  AND e.kg_node_type IS NOT NULL\n"
                "  AND e.entity_id IS NOT NULL\n"
                "  AND NOT e:Block\n"
                "  AND NOT e:Document\n"
                + category_clause +
                "  AND any(term IN $terms WHERE\n"
                "    toLower(coalesce(e.name, \"\")) CONTAINS toLower(term)\n"
                "    OR toLower(coalesce(e.name_display, \"\")) CONTAINS toLower(term)\n"
                "    OR toLower(coalesce(e.description, \"\")) CONTAINS toLower(term)\n"
                "    OR any(a IN coalesce(e.aliases, []) WHERE toLower(a) CONTAINS toLower(term))\n"
                "  )\n"
                "RETURN\n"
                "  e.entity_id AS entity_id,\n"
                "  e.name AS name,\n"
                "  coalesce(e.name_display, e.name) AS name_display,\n"
                "  coalesce(e.description, \"\") AS description,\n"
                "  e.kg_node_type AS kg_node_type,\n"
                "  e.aliases AS aliases,\n"
                "  coalesce(e.pagerank, 0.0) AS pagerank\n"
                "ORDER BY e.entity_id\n"
                "// ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 ====="
            )
            params = {}
        return cypher, params

    def _run_lexical_candidate_query(
        self, cypher: str, params: dict[str, Any], *, request_id: str = "",
    ) -> list[dict[str, Any]]:
        log_retrieval_query(
            logger, provider="neo4j", operation="seed_lexical_query",
            query=cypher, arguments={"params": params},
            source_function="_retrieve_lexical_entity_candidates", request_id=request_id,
        )
        with self._neo4j.session() as session:
            result = session.run(cypher, **params)
            return [dict(r) for r in result]

    def _retrieve_lexical_entity_candidates(
        self,
        raw_query: str,
        domain_key: str | None,
        limit: int,
        *,
        primary_categories: list[str] | None = None,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        terms = self._lexical_terms(raw_query)
        lexical_query_debug = self._build_lexical_query(raw_query)
        use_filter = should_use_category_filter(primary_categories)

        trace_log(trace_id, "lexical_candidates.query_input", {
            "raw_query": raw_query,
            "lexical_query_debug": lexical_query_debug,
            "terms": terms,
            "domain_filter": domain_key,
            "lexical_candidate_limit": limit,
            "primary_categories": primary_categories,
        })

        if not terms:
            trace_log(trace_id, "lexical_candidates", {
                "fetched_count": 0,
                "returned_count": 0,
                "terms": [],
            })
            return []

        cypher, params = self._build_lexical_cypher(domain_key, with_category_filter=use_filter)
        params["terms"] = terms
        if use_filter:
            params["primary_categories"] = primary_categories

        rows = self._run_lexical_candidate_query(cypher, params, request_id=request_id)

        topped_up_count = 0
        all_rows = rows
        if use_filter and len(rows) < limit:
            have_ids = {r.get("entity_id") for r in rows}
            unfiltered_cypher, unfiltered_params = self._build_lexical_cypher(domain_key, with_category_filter=False)
            unfiltered_params["terms"] = terms
            unfiltered_rows = self._run_lexical_candidate_query(unfiltered_cypher, unfiltered_params, request_id=request_id)
            new_rows = [r for r in unfiltered_rows if r.get("entity_id") not in have_ids]
            topped_up_count = min(limit - len(rows), len(new_rows))
            # Combine BEFORE scoring -- BM25 is corpus-relative, so filtered and
            # top-up rows must share one corpus for scores to be comparable.
            all_rows = rows + new_rows
            logger.info(
                "[retriever] event=lexical_category_topup request_id=%s "
                "filtered_count=%d topped_up=%d limit=%d primary_categories=%s",
                request_id, len(have_ids), topped_up_count, limit, primary_categories,
            )

        bm25_scores = self._bm25_lexical_scores(all_rows, terms)
        scored_rows: list[dict[str, Any]] = []
        for row, lexical_score in zip(all_rows, bm25_scores):
            scored_rows.append({
                "entity_id": row.get("entity_id"),
                "name": row.get("name"),
                "name_display": row.get("name_display"),
                "description": self._neo4j_description(row.get("description")),
                "kg_node_type": row.get("kg_node_type"),
                "lexical_score": lexical_score,
            })

        scored_rows.sort(key=lambda r: r["lexical_score"], reverse=True)
        top_rows: list[dict[str, Any]] = []
        for rank, row in enumerate(scored_rows[:limit], start=1):
            top_rows.append({**row, "lexical_rank": rank})

        trace_log(trace_id, "lexical_candidates", {
            "fetched_count": len(all_rows),
            "scored_count": len(scored_rows),
            "returned_count": len(top_rows),
            "terms": terms,
            "bm25_query_tokens": self._bm25_query_tokens(terms),
            "scoring_method": "bm25",
            "lexical_query_debug": lexical_query_debug,
            "topped_up_count": topped_up_count,
            "candidates": [
                {
                    "entity_id": r.get("entity_id"),
                    "name": r.get("name"),
                    "kg_node_type": r.get("kg_node_type"),
                    "lexical_score": _round(r.get("lexical_score")),
                }
                for r in top_rows[:TRACE_TOP_N]
            ],
        })

        logger.debug(
            "[retriever] event=seed_lexical_candidates request_id=%s trace_id=%s "
            "fetched=%d scored=%d returned=%d terms=%s topped_up=%d",
            request_id, trace_id, len(all_rows), len(scored_rows), len(top_rows), terms, topped_up_count,
        )
        return top_rows

    def _merge_seed_candidates(
        self,
        semantic: list[dict[str, Any]],
        lexical: list[dict[str, Any]],
    ) -> list[SeedCandidate]:
        merged: dict[str, SeedCandidate] = {}

        for row in semantic:
            entity_id = row.get("entity_id")
            if not entity_id:
                continue
            candidate = merged.get(entity_id)
            if candidate is None:
                candidate = SeedCandidate(
                    entity_id=entity_id,
                    name=row.get("name"),
                    name_display=row.get("name_display"),
                    description=self._neo4j_description(row.get("description")),
                    kg_node_type=row.get("kg_node_type"),
                    semantic_score=float(row.get("semantic_score") or 0.0),
                    pagerank=float(row.get("pagerank") or 0.0),
                    matched_by=["semantic"],
                )
                merged[entity_id] = candidate
            else:
                candidate.semantic_score = float(row.get("semantic_score") or 0.0)
                candidate.pagerank = candidate.pagerank or float(row.get("pagerank") or 0.0)
                if "semantic" not in candidate.matched_by:
                    candidate.matched_by.append("semantic")
                candidate.name = candidate.name or row.get("name")
                candidate.name_display = candidate.name_display or row.get("name_display")
                candidate.description = (
                    candidate.description
                    or self._neo4j_description(row.get("description"))
                )
                candidate.kg_node_type = candidate.kg_node_type or row.get("kg_node_type")

        for row in lexical:
            entity_id = row.get("entity_id")
            if not entity_id:
                continue
            candidate = merged.get(entity_id)
            if candidate is None:
                candidate = SeedCandidate(
                    entity_id=entity_id,
                    name=row.get("name"),
                    name_display=row.get("name_display"),
                    description=self._neo4j_description(row.get("description")),
                    kg_node_type=row.get("kg_node_type"),
                    lexical_score=float(row.get("lexical_score") or 0.0),
                    lexical_rank=row.get("lexical_rank"),
                    pagerank=float(row.get("pagerank") or 0.0),
                    matched_by=["lexical"],
                )
                merged[entity_id] = candidate
            else:
                candidate.lexical_score = float(row.get("lexical_score") or 0.0)
                if row.get("lexical_rank") is not None:
                    candidate.lexical_rank = int(row["lexical_rank"])
                candidate.pagerank = candidate.pagerank or float(row.get("pagerank") or 0.0)
                if "lexical" not in candidate.matched_by:
                    candidate.matched_by.append("lexical")
                candidate.name = candidate.name or row.get("name")
                candidate.name_display = candidate.name_display or row.get("name_display")
                candidate.description = (
                    candidate.description
                    or self._neo4j_description(row.get("description"))
                )
                candidate.kg_node_type = candidate.kg_node_type or row.get("kg_node_type")

        return list(merged.values())

    def _important_lexical_terms(self, terms: list[str]) -> set[str]:
        """Return query terms that are meaningful for lexical gating."""
        important: set[str] = set()
        for term in terms:
            lowered = term.lower()
            if lowered in self.LEXICAL_GATE_STOPWORDS:
                continue
            if term.isupper() and len(term) <= 6:
                important.add(lowered)
                continue
            if len(lowered) < 3:
                continue
            important.add(lowered)
        return important

    def _has_important_name_overlap(
        self,
        candidate_name: str | None,
        important_terms: set[str],
    ) -> bool:
        """Return True when candidate name contains at least one important query term."""
        if not candidate_name or not important_terms:
            return False
        name_tokens = set(self._tokenize_for_bm25(candidate_name))
        return bool(name_tokens & important_terms)

    def _passes_lexical_gate(
        self,
        candidate: SeedCandidate,
        *,
        lexical_rank: int | None = None,
        important_terms: set[str] | None = None,
        min_score: float = 10.0,
        top_rank_allowance: int = 20,
        min_top_rank_score: float = 5.0,
    ) -> tuple[bool, str]:
        """Decide whether a lexical score should be allowed into lexical normalization."""
        score = float(candidate.lexical_score or 0.0)

        if score <= 0.0:
            return False, "no_lexical_score"

        name_has_overlap = (
            self._has_important_name_overlap(
                getattr(candidate, "name", None),
                important_terms or set(),
            )
            or self._has_important_name_overlap(
                getattr(candidate, "name_display", None),
                important_terms or set(),
            )
            or self._has_important_name_overlap(
                getattr(candidate, "description", None),
                important_terms or set(),
            )
        )

        if score >= min_score:
            return True, "score_threshold"

        if (
            lexical_rank is not None
            and lexical_rank <= top_rank_allowance
            and score >= min_top_rank_score
            and name_has_overlap
        ):
            return True, "top_rank_with_name_overlap"

        if name_has_overlap and score >= min_top_rank_score:
            return True, "important_name_overlap"

        return False, "below_threshold"

    def _normalize_seed_scores(
        self,
        candidates: list[SeedCandidate],
        *,
        query_terms: list[str] | None = None,
        trace_id: str = "",
    ) -> list[SeedCandidate]:
        if not candidates:
            return []

        graph_seed_cfg = self._graph_seed_config()
        min_score = float(
            getattr(self, "lexical_gate_min_score", None)
            or graph_seed_cfg["lexical_gate_min_score"]
        )
        top_rank_allowance = int(
            getattr(self, "lexical_gate_top_rank_allowance", None)
            or graph_seed_cfg["lexical_gate_top_rank_allowance"]
        )
        min_top_rank_score = float(
            getattr(self, "lexical_gate_min_top_rank_score", None)
            or graph_seed_cfg["lexical_gate_min_top_rank_score"]
        )

        important_terms = self._important_lexical_terms(query_terms or [])

        semantic_values = [float(c.semantic_score or 0.0) for c in candidates]
        lexical_values_for_norm: list[float] = []
        lexical_positive_count = 0
        passed_count = 0
        failed_count = 0

        for c in candidates:
            lexical_rank = getattr(c, "lexical_rank", None)
            if float(c.lexical_score or 0.0) > 0.0:
                lexical_positive_count += 1

            passed, reason = self._passes_lexical_gate(
                c,
                lexical_rank=lexical_rank,
                important_terms=important_terms,
                min_score=min_score,
                top_rank_allowance=top_rank_allowance,
                min_top_rank_score=min_top_rank_score,
            )

            c.lexical_gate_passed = passed
            c.lexical_gate_reason = reason
            c.lexical_score_for_norm = (
                float(c.lexical_score or 0.0) if passed else 0.0
            )
            lexical_values_for_norm.append(c.lexical_score_for_norm)

            if passed:
                passed_count += 1
            elif float(c.lexical_score or 0.0) > 0.0:
                failed_count += 1

        if trace_id:
            trace_log(trace_id, "lexical_gate", {
                "total_candidates": len(candidates),
                "lexical_positive_count": lexical_positive_count,
                "passed_count": passed_count,
                "failed_count": failed_count,
                "min_score": min_score,
                "top_rank_allowance": top_rank_allowance,
                "min_top_rank_score": min_top_rank_score,
                "important_terms": sorted(important_terms),
                "examples": [
                    {
                        "entity_id": c.entity_id,
                        "name": c.name,
                        "lexical_score": _round(c.lexical_score),
                        "lexical_rank": c.lexical_rank,
                        "lexical_gate_passed": c.lexical_gate_passed,
                        "lexical_gate_reason": c.lexical_gate_reason,
                        "lexical_score_for_norm": _round(c.lexical_score_for_norm),
                    }
                    for c in sorted(
                        candidates,
                        key=lambda x: float(x.lexical_score or 0.0),
                        reverse=True,
                    )[:TRACE_TOP_N]
                ],
            })

        semantic_norms = self._min_max_normalize(semantic_values)
        lexical_norms = self._min_max_normalize(lexical_values_for_norm)
        pagerank_values = [float(c.pagerank or 0.0) for c in candidates]
        pagerank_norms = self._min_max_normalize(pagerank_values)

        for c, semantic_norm, lexical_norm, pagerank_norm in zip(
            candidates,
            semantic_norms,
            lexical_norms,
            pagerank_norms,
        ):
            c.semantic_norm = semantic_norm
            c.lexical_norm = lexical_norm
            c.pagerank_norm = pagerank_norm

        return candidates

    def _score_seed_candidates(
        self,
        candidates: list[SeedCandidate],
        pattern: dict[str, Any],
    ) -> list[SeedCandidate]:
        graph_seed_cfg = self._graph_seed_config()
        semantic_weight = float(graph_seed_cfg["semantic_weight"])
        lexical_weight = float(graph_seed_cfg["lexical_weight"])
        # structural_weight: how much PageRank (graph-structural importance)
        # nudges seed ranking, applied AFTER semantic/lexical relevance is
        # fused, never before -- a well-connected but textually-irrelevant
        # entity should never outrank a genuinely relevant one. Defaults to
        # 0.15 (relevance stays dominant at 0.85) if not set in config.
        structural_weight = float(graph_seed_cfg.get("structural_weight", 0.15))
        relevance_weight = 1.0 - structural_weight

        primary_cats = set(pattern.get("primary_categories") or [])
        secondary_cats = set(pattern.get("secondary_categories") or [])

        for candidate in candidates:
            candidate.combined_seed_score = (
                semantic_weight * candidate.semantic_norm
                + lexical_weight * candidate.lexical_norm
            )
            relevance_and_structure = (
                relevance_weight * candidate.combined_seed_score
                + structural_weight * candidate.pagerank_norm
            )
            candidate.category_boost_multiplier = _neo4j_boost_multiplier(
                candidate.kg_node_type or "",
                primary_cats,
                secondary_cats,
            )
            candidate.final_seed_score = (
                relevance_and_structure * candidate.category_boost_multiplier
            )

        candidates.sort(key=lambda c: c.final_seed_score, reverse=True)
        return candidates

    def _entities_for_block_ids(
        self,
        block_ids: list[str],
        domain_key: str | None,
        *,
        request_id: str = "",
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """Resolve Neo4j entities linked only to the given Weaviate/Neo4j block_ids."""
        if not block_ids:
            return []

        domain_clause = (
            "  AND (e)-[:NODE_IN_DOMAIN]->(:DomainRoot {domain: $domain_key})\n"
            if domain_key else ""
        )
        return_clause = (
            "RETURN DISTINCT\n"
            "  e.entity_id AS entity_id,\n"
            "  e.name AS name,\n"
            "  coalesce(e.name_display, e.name) AS name_display,\n"
            "  coalesce(e.description, \"\") AS description,\n"
            "  e.kg_node_type AS kg_node_type,\n"
            "  e.aliases AS aliases,\n"
            "  coalesce(e.pagerank, 0.0) AS pagerank,\n"
            "  e.embedding AS embedding\n"
        )

        mentions_cypher = (
            "MATCH (b:Block)-[:BLOCK_MENTIONS_ENTITY]->(e)\n"
            "WHERE b.block_id IN $block_ids\n"
            "  AND e.entity_id IS NOT NULL\n"
            "  AND NOT e:Block AND NOT e:Document\n"
            + domain_clause
            + return_clause
        )
        rel_cypher = (
            "MATCH (a)-[r]->(b)\n"
            "WHERE r.source_block_id IN $block_ids\n"
            "WITH collect(DISTINCT a) + collect(DISTINCT b) AS nodes\n"
            "UNWIND nodes AS e\n"
            "WITH DISTINCT e\n"
            "WHERE e IS NOT NULL\n"
            "  AND e.entity_id IS NOT NULL\n"
            "  AND NOT e:Block AND NOT e:Document\n"
            + domain_clause
            + return_clause
        )
        neighbor_cypher = (
            "MATCH (b:Block)-[r]-(e)\n"
            "WHERE b.block_id IN $block_ids\n"
            "  AND NOT type(r) IN $infra\n"
            "  AND e.entity_id IS NOT NULL\n"
            "  AND NOT e:Block AND NOT e:Document\n"
            + domain_clause
            + return_clause
        )

        params: dict[str, Any] = {
            "block_ids": block_ids,
            "infra": _INFRA_REL_TYPES,
        }
        if domain_key:
            params["domain_key"] = domain_key

        log_retrieval_query(
            logger, provider="neo4j", operation="entities_for_block_ids",
            query=mentions_cypher + "\n---\n" + rel_cypher + "\n---\n" + neighbor_cypher,
            arguments={"params": params},
            source_function="_entities_for_block_ids", request_id=request_id,
        )

        merged: dict[str, dict[str, Any]] = {}
        with self._neo4j.session() as session:
            for cypher in (mentions_cypher, rel_cypher, neighbor_cypher):
                try:
                    result = session.run(cypher, **params)
                    for record in result:
                        row = dict(record)
                        eid = row.get("entity_id")
                        if eid and eid not in merged:
                            merged[eid] = row
                except Exception as exc:
                    logger.warning(
                        "[retriever] event=block_entity_resolve_query_failed "
                        "request_id=%s error=%s",
                        request_id, str(exc),
                    )

        rows = list(merged.values())
        trace_log(trace_id, "neo4j.chunk_scoped_entity_pool", {
            "block_ids_count": len(block_ids),
            "block_ids": block_ids[:TRACE_TOP_N],
            "resolved_entity_count": len(rows),
            "domain_filter": domain_key,
            "entities": [
                {
                    "entity_id": r.get("entity_id"),
                    "name": r.get("name"),
                    "kg_node_type": r.get("kg_node_type"),
                }
                for r in rows[:TRACE_TOP_N]
            ],
        })
        logger.info(
            "[retriever] event=chunk_scoped_entity_pool request_id=%s trace_id=%s "
            "block_ids=%d entities=%d domain_key=%s",
            request_id, trace_id, len(block_ids), len(rows), domain_key,
        )
        return rows

    def _semantic_candidates_from_pool(
        self,
        pool: list[dict[str, Any]],
        query_embedding: list[float],
        limit: int,
        *,
        primary_categories: list[str] | None = None,
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """Cosine-rank pool entities (same scoring idea as global semantic seeds)."""
        use_filter = should_use_category_filter(primary_categories)
        primary = set(primary_categories or [])

        def _score_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
            scored: list[dict[str, Any]] = []
            for row in rows:
                emb = self._embedding_to_list(row.get("embedding"))
                if not emb:
                    continue
                scored.append({
                    "entity_id": row.get("entity_id"),
                    "name": row.get("name"),
                    "name_display": row.get("name_display"),
                    "description": self._neo4j_description(row.get("description")),
                    "kg_node_type": row.get("kg_node_type"),
                    "pagerank": float(row.get("pagerank") or 0.0),
                    "semantic_score": self._cosine_similarity(query_embedding, emb),
                })
            scored.sort(key=lambda r: r["semantic_score"], reverse=True)
            return scored

        if use_filter:
            filtered = [r for r in pool if r.get("kg_node_type") in primary]
            scored = _score_rows(filtered)
            if len(scored) < limit:
                have = {r["entity_id"] for r in scored}
                topup = _score_rows([r for r in pool if r.get("entity_id") not in have])
                scored.extend(topup[: max(0, limit - len(scored))])
        else:
            scored = _score_rows(pool)

        top = scored[:limit]
        trace_log(trace_id, "semantic_candidates_from_pool", {
            "pool_count": len(pool),
            "returned_count": len(top),
            "primary_categories": primary_categories or [],
            "candidates": [
                {
                    "entity_id": r.get("entity_id"),
                    "name": r.get("name"),
                    "semantic_score": _round(r.get("semantic_score")),
                }
                for r in top[:TRACE_TOP_N]
            ],
        })
        return top

    def _lexical_candidates_from_pool(
        self,
        pool: list[dict[str, Any]],
        raw_query: str,
        limit: int,
        *,
        primary_categories: list[str] | None = None,
        trace_id: str = "",
    ) -> list[dict[str, Any]]:
        """BM25-rank pool entities (same scoring as global lexical seeds)."""
        terms = self._lexical_terms(raw_query)
        if not terms or not pool:
            trace_log(trace_id, "lexical_candidates_from_pool", {
                "fetched_count": 0, "returned_count": 0, "terms": terms,
            })
            return []

        use_filter = should_use_category_filter(primary_categories)
        primary = set(primary_categories or [])
        working = (
            [r for r in pool if r.get("kg_node_type") in primary]
            if use_filter else list(pool)
        )
        if use_filter and len(working) < limit:
            have = {r.get("entity_id") for r in working}
            working.extend(r for r in pool if r.get("entity_id") not in have)

        bm25_scores = self._bm25_lexical_scores(working, terms)
        scored_rows: list[dict[str, Any]] = []
        for row, lexical_score in zip(working, bm25_scores):
            scored_rows.append({
                "entity_id": row.get("entity_id"),
                "name": row.get("name"),
                "name_display": row.get("name_display"),
                "description": self._neo4j_description(row.get("description")),
                "kg_node_type": row.get("kg_node_type"),
                "pagerank": float(row.get("pagerank") or 0.0),
                "lexical_score": lexical_score,
            })
        scored_rows.sort(key=lambda r: r["lexical_score"], reverse=True)
        top_rows: list[dict[str, Any]] = []
        for rank, row in enumerate(scored_rows[:limit], start=1):
            top_rows.append({**row, "lexical_rank": rank})

        trace_log(trace_id, "lexical_candidates_from_pool", {
            "pool_count": len(pool),
            "returned_count": len(top_rows),
            "terms": terms,
            "candidates": [
                {
                    "entity_id": r.get("entity_id"),
                    "name": r.get("name"),
                    "lexical_score": _round(r.get("lexical_score")),
                }
                for r in top_rows[:TRACE_TOP_N]
            ],
        })
        return top_rows

    def _select_seed_entities(
        self,
        query_text: str,
        raw_query: str,
        domain_key: str | None,
        pattern: dict[str, Any],
        *,
        request_id: str = "",
        trace_id: str = "",
        block_ids: list[str] | None = None,
    ) -> list[SeedCandidate]:
        graph_seed_cfg = self._graph_seed_config()
        semantic_limit = int(graph_seed_cfg["semantic_candidate_limit"])
        lexical_limit = int(graph_seed_cfg["lexical_candidate_limit"])
        final_seed_limit = int(graph_seed_cfg["final_seed_limit"])

        trace_log(trace_id, "neo4j.step_1.embed_input", {
            "search_text": query_text,
            "raw_query": raw_query,
            "chunk_scoped": block_ids is not None,
            "block_ids_count": len(block_ids or []),
        })
        query_embedding = [
            float(x) for x in self._embedder.encode_single(query_text)
        ]
        trace_log(trace_id, "neo4j.step_1.embed_output", {
            "query_vector_stats": _vec_stats(query_embedding),
        })

        primary_categories = pattern.get("primary_categories") or None

        if block_ids is not None:
            pool = self._entities_for_block_ids(
                block_ids,
                domain_key,
                request_id=request_id,
                trace_id=trace_id,
            )
            if not pool:
                logger.warning(
                    "[retriever] event=neo4j_seed_empty request_id=%s trace_id=%s "
                    "reason=chunk_scoped_no_linked_entities block_ids=%d domain_key=%s",
                    request_id, trace_id, len(block_ids), domain_key,
                )
                trace_log(trace_id, "selected_seeds", {
                    "selection_rule": "chunk_scoped_empty_entity_pool",
                    "selected_count": 0,
                    "selected_seeds": [],
                    "block_ids_count": len(block_ids),
                })
                return []
            semantic_candidates = self._semantic_candidates_from_pool(
                pool, query_embedding, semantic_limit,
                primary_categories=primary_categories, trace_id=trace_id,
            )
            lexical_candidates = self._lexical_candidates_from_pool(
                pool, raw_query, lexical_limit,
                primary_categories=primary_categories, trace_id=trace_id,
            )
        else:
            semantic_candidates = self._retrieve_semantic_entity_candidates(
                query_embedding,
                domain_key,
                semantic_limit,
                primary_categories=primary_categories,
                request_id=request_id,
                trace_id=trace_id,
            )
            lexical_candidates = self._retrieve_lexical_entity_candidates(
                raw_query,
                domain_key,
                lexical_limit,
                primary_categories=primary_categories,
                request_id=request_id,
                trace_id=trace_id,
            )
        merged_candidates = self._merge_seed_candidates(
            semantic_candidates, lexical_candidates,
        )
        trace_log(trace_id, "merged_candidates", {
            "semantic_count": len(semantic_candidates),
            "lexical_count": len(lexical_candidates),
            "merged_count": len(merged_candidates),
            "chunk_scoped": block_ids is not None,
        })

        if not merged_candidates:
            logger.warning(
                "[retriever] event=neo4j_seed_empty request_id=%s trace_id=%s domain_key=%s "
                "query_preview='%s'",
                request_id, trace_id, domain_key, truncate_for_log(query_text, 200),
            )
            trace_log(trace_id, "selected_seeds", {
                "selected_count": 0,
                "selected_seeds": [],
            })
            return []

        normalized_candidates = self._normalize_seed_scores(
            merged_candidates,
            query_terms=self._lexical_terms(raw_query),
            trace_id=trace_id,
        )
        trace_log(trace_id, "normalized_candidates", {
            "count": len(normalized_candidates),
            "items": [
                {
                    "entity_id": c.entity_id,
                    "semantic_score": _round(c.semantic_score),
                    "lexical_score": _round(c.lexical_score),
                    "lexical_rank": c.lexical_rank,
                    "lexical_gate_passed": c.lexical_gate_passed,
                    "lexical_gate_reason": c.lexical_gate_reason,
                    "lexical_score_for_norm": _round(c.lexical_score_for_norm),
                    "semantic_norm": _round(c.semantic_norm),
                    "lexical_norm": _round(c.lexical_norm),
                }
                for c in normalized_candidates[:TRACE_TOP_N]
            ],
        })

        scored_candidates = self._score_seed_candidates(
            normalized_candidates, pattern,
        )
        trace_log(trace_id, "scored_candidates", {
            "count": len(scored_candidates),
            "semantic_weight": graph_seed_cfg["semantic_weight"],
            "lexical_weight": graph_seed_cfg["lexical_weight"],
            "items": [
                {
                    "entity_id": c.entity_id,
                    "name": c.name,
                    "matched_by": list(c.matched_by),
                    "semantic_score": _round(c.semantic_score),
                    "lexical_score": _round(c.lexical_score),
                    "semantic_norm": _round(c.semantic_norm),
                    "lexical_norm": _round(c.lexical_norm),
                    "combined_seed_score": _round(c.combined_seed_score),
                    "category_boost_multiplier": _round(c.category_boost_multiplier),
                    "final_seed_score": _round(c.final_seed_score),
                }
                for c in scored_candidates[:TRACE_TOP_N]
            ],
        })

        selected = scored_candidates[:final_seed_limit]
        selected_debug = [
            {
                "entity_id": c.entity_id,
                "name": c.name,
                "matched_by": list(c.matched_by),
                "semantic_score": _round(c.semantic_score),
                "lexical_score": _round(c.lexical_score),
                "semantic_norm": _round(c.semantic_norm),
                "lexical_norm": _round(c.lexical_norm),
                "combined_seed_score": _round(c.combined_seed_score),
                "category_boost_multiplier": _round(c.category_boost_multiplier),
                "final_seed_score": _round(c.final_seed_score),
            }
            for c in selected
        ]

        selection_rule = (
            "chunk_scoped: resolve entities from Weaviate block_ids; "
            "semantic+BM25 within pool only; "
            f"keep top {final_seed_limit}"
            if block_ids is not None
            else (
                "merge semantic + lexical by entity_id; normalize; "
                "score with graph_seed weights and category boost; "
                f"keep top {final_seed_limit}"
            )
        )
        trace_log(trace_id, "selected_seeds", {
            "selection_rule": selection_rule,
            "selected_count": len(selected),
            "selected_seeds": selected_debug,
            "block_ids_count": len(block_ids or []),
        })

        logger.info(
            "[retriever] event=neo4j_seed_selected request_id=%s trace_id=%s "
            "chunk_scoped=%s semantic_count=%d lexical_count=%d merged_count=%d seed_count=%d",
            request_id, trace_id, block_ids is not None,
            len(semantic_candidates), len(lexical_candidates),
            len(merged_candidates), len(selected),
        )
        for seed in selected:
            logger.debug(
                "[retriever] event=neo4j_seed_entity request_id=%s entity_id=%s "
                "name=%s matched_by=%s final_seed_score=%s",
                request_id, seed.entity_id, seed.name, seed.matched_by,
                _round(seed.final_seed_score),
            )

        return selected
    # ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 =====

    # ------------------------------------------------------------------
    # Private — graph expansion
    # ------------------------------------------------------------------

    def _path_expansion_filters(
        self,
        rel_types: list[str],
        domain_key: str | None,
    ) -> tuple[str, str]:
        if rel_types:
            rel_filter = (
                "AND ALL(r IN relationships(path) WHERE type(r) IN $rel_types)"
            )
        else:
            rel_filter = (
                "AND NONE(r IN relationships(path) "
                "WHERE type(r) IN $infra)"
            )
        # V6 hub guard: a SubFunction can anchor hundreds of nodes. Never walk
        # node -ANCHORED_TO-> SubFunction <-ANCHORED_TO- sibling, or sibling
        # paths fill the LIMIT before any other evidence. A path may still show
        # a node's anchor and climb the spine (SubFunction -PART_OF-> Function).
        rel_filter += (
            " AND NONE(i IN range(0, size(relationships(path)) - 2) "
            "WHERE type(relationships(path)[i]) = 'ANCHORED_TO' "
            "AND type(relationships(path)[i + 1]) = 'ANCHORED_TO')"
        )
        if domain_key:
            path_domain_filter = (
                " AND ALL(n IN nodes(path) "
                "WHERE (n)-[:NODE_IN_DOMAIN]->(:DomainRoot {domain: $domain_key})) "
            )
        else:
            path_domain_filter = " "
        return rel_filter, path_domain_filter

    def _path_expansion_cypher(
        self,
        *,
        max_depth: int,
        direction: str,
        length_order: str,
        rel_filter: str,
        path_domain_filter: str,
    ) -> str:
        """Build Cypher for seed-anchored expansion.

        direction:
          - downstream: follow stored arrows out from seed
          - upstream: follow stored arrows in toward seed (parents / prior journey)
          - undirected: legacy bidirectional walk
        """
        if direction == "downstream":
            match = f"MATCH path = (seed)-[*1..{max_depth}]->(target) "
        elif direction == "upstream":
            match = f"MATCH path = (seed)<-[*1..{max_depth}]-(target) "
        else:
            match = f"MATCH path = (seed)-[*1..{max_depth}]-(target) "
        order = "DESC" if length_order == "desc" else "ASC"
        return (
            f"{match}"
            f"WHERE seed.entity_id IN $seed_eids "
            f"  AND seed <> target "
            f"  AND NOT target:Block AND NOT target:Document "
            f"  {path_domain_filter}"
            f"  {rel_filter} "
            f"WITH path, "
            f"     length(path) AS hop_count, "
            f"     [n IN nodes(path) | {{ "
            f"        name: coalesce(n.name, labels(n)[0]), "
            f"        name_display: coalesce(n.name_display, n.name, labels(n)[0]), "
            f"        description: coalesce(n.description, \"\"), "
            f"        type: coalesce(n.kg_node_type, labels(n)[0]), "
            f"        entity_id: coalesce(n.entity_id, \"\") "
            f"     }}] AS node_chain, "
            f"     [r IN relationships(path) | type(r)] AS rel_chain, "
            f"     [r IN relationships(path) | {{ "
            f"        source_block_id: r.source_block_id, "
            f"        source_file: r.source_file, "
            f"        source_page: r.source_page "
            f"     }}] AS prov_chain "
            f"RETURN node_chain, rel_chain, prov_chain, hop_count "
            f"ORDER BY hop_count {order} "
            f"LIMIT $limit"
        )

    def _run_path_expansion_query(
        self,
        session: Any,
        *,
        cypher: str,
        params: dict[str, Any],
        direction: str,
        request_id: str = "",
    ) -> list[dict[str, Any]]:
        log_retrieval_query(
            logger,
            provider="neo4j",
            operation=f"path_expansion_{direction}",
            query=cypher,
            arguments={"params": params},
            source_function="_expand_paths",
            request_id=request_id,
        )
        raw_records: list[dict[str, Any]] = []
        for record in session.run(cypher, **params):
            rec = dict(record)
            rec["direction"] = direction
            rec["node_chain"] = [
                self._node_for_retrieval(
                    n if isinstance(n, dict) else {"name": str(n)}
                )
                for n in (rec.get("node_chain") or [])
            ]
            raw_records.append(rec)
        return raw_records

    def _render_path_chains(
        self,
        node_chain: list[dict[str, Any]],
        rel_chain: list[str],
    ) -> tuple[str, str]:
        sym_parts: list[str] = []
        natural_parts: list[str] = []
        for i, node in enumerate(node_chain):
            canonical = node.get("canonical_name") or node.get("name") or ""
            display = (
                node.get("display_name")
                or node.get("name")
                or canonical
            )
            sym_parts.append(f'({node.get("type", "")}:"{canonical}")')
            if i < len(rel_chain):
                sym_parts.append(f"-[:{rel_chain[i]}]->")
            if i > 0:
                rt = rel_chain[i - 1]
                verb = self._rel_natural.get(
                    rt, rt.lower().replace("_", " ")
                )
                prev = node_chain[i - 1]
                prev_display = (
                    prev.get("display_name")
                    or prev.get("name")
                    or prev.get("canonical_name")
                    or ""
                )
                natural_parts.append(f"{prev_display} {verb} {display}")
        symbolic = "".join(sym_parts)
        natural = (
            " -> ".join(natural_parts)
            if natural_parts
            else (
                (
                    node_chain[0].get("display_name")
                    or node_chain[0].get("name")
                    or ""
                )
                if node_chain
                else ""
            )
        )
        return symbolic, natural

    def _expand_paths(
        self,
        query_text: str,
        top_k: int,
        pattern: dict[str, Any],
        *,
        domain_key: str | None = None,
        raw_query: str | None = None,
        request_id: str = "",
        trace_id: str = "",
        block_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        rel_types = pattern.get("relationship_types", [])
        max_depth = pattern.get("max_depth", 2)
        journey = self._journey_expansion_enabled() and block_ids is not None

        logger.info(
            "[retriever] event=neo4j_seed_start request_id=%s trace_id=%s domain_key=%s "
            "max_depth=%s rel_types=%s chunk_scoped=%s block_ids=%d journey=%s",
            request_id, trace_id, domain_key, max_depth, rel_types,
            block_ids is not None, len(block_ids or []), journey,
        )

        # ===== RELEASE MARKER START: GRAPH_SEED_RETRIEVAL_PHASE_1 =====
        seed_candidates = self._select_seed_entities(
            query_text=query_text,
            raw_query=raw_query or query_text,
            domain_key=domain_key,
            pattern=pattern,
            request_id=request_id,
            trace_id=trace_id,
            block_ids=block_ids,
        )

        if not seed_candidates:
            return []

        seed_entities = [
            {
                "eid": candidate.entity_id,
                "name": candidate.name,
                "type": candidate.kg_node_type,
            }
            for candidate in seed_candidates
        ]
        seed_eids = [candidate.entity_id for candidate in seed_candidates]
        seed_by_eid = {e["eid"]: e for e in seed_entities}
        # ===== RELEASE MARKER END: GRAPH_SEED_RETRIEVAL_PHASE_1 =====

        if not seed_eids:
            return []

        logger.info(
            "[retriever] event=neo4j_seed_selected request_id=%s trace_id=%s seed_count=%d seed_names=%s",
            request_id, trace_id, len(seed_entities), [e["name"] for e in seed_entities],
        )

        mult = self._journey_path_limit_multiplier() if journey else (
            5 if block_ids is not None else 3
        )
        path_limit = max(top_k * mult, top_k * 3)
        # Per direction: prefer long journeys and also keep near neighbors.
        long_limit = max(path_limit // 2, top_k)
        near_limit = max(path_limit // 2, top_k)

        logger.info(
            "[retriever] event=neo4j_path_start request_id=%s trace_id=%s seed_eids=%s "
            "max_depth=%s limit=%d journey=%s",
            request_id, trace_id, seed_eids, max_depth, path_limit, journey,
        )

        rel_filter, path_domain_filter = self._path_expansion_filters(
            rel_types, domain_key,
        )
        base_params: dict[str, Any] = {
            "seed_eids": seed_eids,
            "infra": _INFRA_REL_TYPES,
        }
        if rel_types:
            base_params["rel_types"] = rel_types
        if domain_key:
            base_params["domain_key"] = domain_key

        query_specs: list[tuple[str, str, int]] = []
        if journey:
            query_specs = [
                ("downstream", "desc", long_limit),
                ("downstream", "asc", near_limit),
                ("upstream", "desc", long_limit),
                ("upstream", "asc", near_limit),
            ]
        else:
            query_specs = [("undirected", "asc", path_limit)]

        raw_records: list[dict[str, Any]] = []
        with self._neo4j.session() as session:
            for direction, length_order, limit in query_specs:
                cypher = self._path_expansion_cypher(
                    max_depth=max_depth,
                    direction=direction,
                    length_order=length_order,
                    rel_filter=rel_filter,
                    path_domain_filter=path_domain_filter,
                )
                params = dict(base_params)
                params["limit"] = limit
                trace_log(trace_id, "neo4j.step_7.path_expansion_query_input", {
                    "seed_entity_ids": seed_eids,
                    "seed_entity_names": [e["name"] for e in seed_entities],
                    "max_depth": max_depth,
                    "relationship_types": rel_types,
                    "domain_filter": domain_key,
                    "direction": direction,
                    "length_order": length_order,
                    "journey_expansion": journey,
                    "cypher": cypher,
                    "params": params,
                })
                raw_records.extend(
                    self._run_path_expansion_query(
                        session,
                        cypher=cypher,
                        params=params,
                        direction=direction,
                        request_id=request_id,
                    )
                )

        trace_log(trace_id, "neo4j.step_7.path_expansion_raw_output", {
            "raw_path_count": len(raw_records),
            "journey_expansion": journey,
            "paths_preview": [
                {
                    "rank": i + 1,
                    "direction": record.get("direction"),
                    "node_names": [
                        n.get("name") if isinstance(n, dict) else str(n)
                        for n in record.get("node_chain", [])
                    ],
                    "relationship_types": list(record.get("rel_chain", [])),
                    "hop_count": len(record.get("rel_chain", [])),
                }
                for i, record in enumerate(raw_records[:TRACE_TOP_N])
            ],
        })
        trace_log(trace_id, "neo4j.step_8.relationship_filter", {
            "pattern_relationship_types": rel_types,
            "infra_relationship_types_excluded": _INFRA_REL_TYPES,
            "filter_rule": (
                "use pattern relationship_types when set; otherwise exclude infra rels"
            ),
            "enforced_in": "Cypher predicate",
            "before_count": len(raw_records),
            "after_count": len(raw_records),
            "removed_count": 0,
        })
        trace_log(trace_id, "neo4j.step_9.domain_constraint", {
            "domain_filter": domain_key,
            "rule": (
                "if domain is provided, all nodes in returned path must link to DomainRoot"
            ),
            "enforced_in": "Cypher predicate",
            "before_count": len(raw_records),
            "after_count": len(raw_records),
            "removed_count": 0,
        })

        paths: list[dict[str, Any]] = []
        hop_decay_items: list[dict[str, Any]] = []
        rendered_items: list[dict[str, Any]] = []
        seen_keys: set[str] = set()

        for path_idx, record in enumerate(raw_records):
            node_chain = list(record.get("node_chain") or [])
            rel_chain = list(record.get("rel_chain") or [])
            prov_chain = list(record.get("prov_chain") or [])
            direction = str(record.get("direction") or "undirected")
            hop_count = len(rel_chain)
            if hop_count <= 0 or len(node_chain) < 2:
                continue

            # Neo4j path starts at seed for directed queries.
            seed_node = node_chain[0]
            seed_eid = str(seed_node.get("entity_id") or "")
            seed_meta = seed_by_eid.get(seed_eid) or {
                "eid": seed_eid,
                "name": seed_node.get("canonical_name") or seed_node.get("name") or "",
                "type": seed_node.get("type") or "",
            }

            # Upstream display: root/parent → … → seed (journey reading).
            if direction == "upstream":
                node_chain = list(reversed(node_chain))
                rel_chain = list(reversed(rel_chain))
                prov_chain = list(reversed(prov_chain))

            symbolic, natural = self._render_path_chains(node_chain, rel_chain)
            dedupe_key = f"{direction}|{symbolic}"
            if dedupe_key in seen_keys:
                continue
            seen_keys.add(dedupe_key)

            decay = self._path_decay_for_hops(hop_count, journey=journey)
            formula = (
                f"{self._journey_hop_decay()} ** {hop_count}"
                if journey
                else f"0.9 ** {hop_count}"
            )

            hop_decay_items.append({
                "path_id": _path_id({"chain_symbolic": symbolic}, path_idx),
                "direction": direction,
                "node_names": [
                    n.get("name") if isinstance(n, dict) else str(n)
                    for n in node_chain
                ],
                "relationship_types": list(rel_chain),
                "hop_count": hop_count,
                "path_score": _round(decay),
                "calculation": f"{formula} = {_round(decay)}",
            })
            rendered_items.append({
                "path_id": _path_id({"chain_symbolic": symbolic}, path_idx),
                "direction": direction,
                "raw_path": symbolic,
                "chain_natural": natural,
                "path_score": _round(decay),
            })

            first_prov = prov_chain[0] if prov_chain else {}
            paths.append({
                "_node_chain": node_chain,
                "_rel_chain": rel_chain,
                "_prov_chain": prov_chain,
                "chain_symbolic": symbolic,
                "chain_natural": natural,
                "_decay_score": round(decay, 4),
                "hops": hop_count,
                "_direction": direction,
                "_seed_entity": {
                    "name": seed_meta.get("name") or "",
                    "description": "",
                    "type": seed_meta.get("type") or "",
                    "canonical_name": seed_meta.get("name") or "",
                    "entity_id": seed_meta.get("eid") or seed_eid,
                },
                "_combined_pr": sum(
                    n.get("pr", 0)
                    for n in node_chain
                    if isinstance(n.get("pr"), (int, float))
                ),
                "_source_block_id": first_prov.get("source_block_id"),
                "_source_file": first_prov.get("source_file"),
                "_source_page": first_prov.get("source_page"),
            })

        paths.sort(
            key=lambda p: float(p.get("_decay_score") or 0.0),
            reverse=True,
        )

        trace_log(trace_id, "neo4j.step_10.hop_decay_calculation", {
            "formula": (
                "journey: hop_decay**hops (default 1.0 = no length scoring); "
                "else 0.9**hops. Chunk-evidence soft boost applied later."
            ),
            "journey_expansion": journey,
            "items": hop_decay_items[:TRACE_TOP_N],
        })
        trace_log(trace_id, "neo4j.step_11.render_chain_natural", {
            "ontology_config": "config/enterprise_banking_ontology.yaml",
            "formatter": "path_formatter.rel_type_to_natural",
            "items": rendered_items[:TRACE_TOP_N],
        })

        up_n = sum(1 for p in paths if p.get("_direction") == "upstream")
        down_n = sum(1 for p in paths if p.get("_direction") == "downstream")
        logger.info(
            "[retriever] event=neo4j_path_done request_id=%s trace_id=%s paths_found=%d "
            "upstream=%d downstream=%d journey=%s",
            request_id, trace_id, len(paths), up_n, down_n, journey,
        )
        for path in paths:
            logger.debug(
                "[retriever] event=neo4j_path request_id=%s direction=%s decay_score=%s "
                "hops=%s symbolic='%s' natural='%s' source_block_id=%s source_file=%s",
                request_id, path.get("_direction"), path["_decay_score"], path["hops"],
                path.get("chain_symbolic", ""),
                path.get("chain_natural", ""),
                path.get("_source_block_id"),
                path.get("_source_file"),
            )

        return paths

    # ------------------------------------------------------------------
    # Private — reranking
    # ------------------------------------------------------------------

    def _rerank_chunks(
        self,
        query: str,
        chunks: list[dict],
        top_k: int,
        *,
        trace_id: str = "",
        search_text: str = "",
    ) -> list[dict]:
        if not chunks:
            return []
        texts = [c.get("masked_text", "") or "" for c in chunks]
        if trace_id:
            trace_log(trace_id, "weaviate.step_7.crossencoder_input", {
                "query": query,
                "search_text_used_for_embedding": search_text,
                "crossencoder_pairs_count": len(texts),
                "top_k_semantic": top_k,
                "pairs_preview": [
                    {
                        "rank_before_rerank": i + 1,
                        "uuid": _chunk_uuid(item),
                        "title": _chunk_title(item),
                        "query": query,
                        "masked_text_preview": _short_text(item.get("masked_text")),
                        "pre_rerank_boosted_score": _round(item.get("_boosted_score", 0.0)),
                    }
                    for i, item in enumerate(chunks[:TRACE_TOP_N])
                ],
            })
        logger.info(
            "[retriever] event=rerank_chunks_start candidates=%d top_k=%d model=%s",
            len(chunks), top_k, self._reranker.model_name,
        )
        ranked = self._reranker.rerank(query, texts, top_k=top_k)
        logger.info(
            "[retriever] event=rerank_chunks_done results=%d", len(ranked),
        )
        reranked: list[dict] = []
        for idx, _doc_text, score in ranked:
            entry = dict(chunks[idx])
            entry["_rerank_score"] = round(float(score), 4)
            reranked.append(entry)
        if trace_id:
            trace_log(trace_id, "weaviate.step_7.crossencoder_output", {
                "rerank_score_name": "crossencoder_score",
                "reranked_chunks": [
                    {
                        "rank_after_rerank": i + 1,
                        "uuid": _chunk_uuid(item),
                        "title": _chunk_title(item),
                        "crossencoder_score": _round(item.get("_rerank_score", 0.0)),
                        "pre_rerank_boosted_score": _round(item.get("_boosted_score", 0.0)),
                        "masked_text_preview": _short_text(item.get("masked_text")),
                    }
                    for i, item in enumerate(reranked[:TRACE_TOP_N])
                ],
            })
        for rank_number, (idx, _doc_text, score) in enumerate(ranked, start=1):
            logger.debug(
                "[retriever] event=rerank_chunk_score rank=%d score=%s "
                "weaviate_id=%s category=%s source_file=%s text='%s'",
                rank_number, score,
                chunks[idx].get("_weaviate_id"),
                chunks[idx].get("block_category"),
                chunks[idx].get("source_file"),
                chunks[idx].get("masked_text", "") or "",
            )
        return reranked

    def _rerank_paths(
        self,
        query: str,
        paths: list[dict],
        top_k: int,
        *,
        trace_id: str = "",
        search_text: str = "",
    ) -> list[dict]:
        if not paths:
            return []
        texts = [p.get("chain_natural", "") for p in paths]
        if trace_id:
            trace_log(trace_id, "neo4j.step_12.crossencoder_input", {
                "query": query,
                "search_text_used_for_embedding": search_text,
                "top_k_graph": top_k,
                "pairs_count": len(texts),
                "pairs_preview": [
                    {
                        "rank_before_rerank": i + 1,
                        "path_id": _path_id(path, i),
                        "query": query,
                        "chain_natural": _short_text(path.get("chain_natural")),
                        "pre_rerank_path_score": _round(path.get("_decay_score", 0.0)),
                    }
                    for i, path in enumerate(paths[:TRACE_TOP_N])
                ],
            })
        logger.info(
            "[retriever] event=rerank_paths_start candidates=%d top_k=%d model=%s",
            len(paths), top_k, self._reranker.model_name,
        )
        ranked = self._reranker.rerank(query, texts, top_k=top_k)
        logger.info(
            "[retriever] event=rerank_paths_done results=%d", len(ranked),
        )
        reranked: list[dict] = []
        for idx, _doc_text, score in ranked:
            entry = dict(paths[idx])
            entry["_rerank_score"] = round(float(score), 4)
            reranked.append(entry)
        if trace_id:
            trace_log(trace_id, "neo4j.step_12.crossencoder_output", {
                "rerank_score_name": "crossencoder_score",
                "reranked_paths": [
                    {
                        "rank_after_rerank": i + 1,
                        "path_id": _path_id(path, i),
                        "crossencoder_score": _round(path.get("_rerank_score", 0.0)),
                        "pre_rerank_path_score": _round(path.get("_decay_score", 0.0)),
                        "chain_natural": _short_text(path.get("chain_natural")),
                        "raw_path": _short_text(path.get("chain_symbolic")),
                    }
                    for i, path in enumerate(reranked[:TRACE_TOP_N])
                ],
            })
        for rank_number, (idx, _doc_text, score) in enumerate(ranked, start=1):
            logger.debug(
                "[retriever] event=rerank_path_score rank=%d score=%s "
                "source_block_id=%s symbolic='%s' natural='%s'",
                rank_number, score,
                paths[idx].get("_source_block_id"),
                paths[idx].get("chain_symbolic", ""),
                paths[idx].get("chain_natural", "") or "",
            )
        return reranked

    # ------------------------------------------------------------------
    # Private — output formatting (clean shapes, no internals leaked)
    # ------------------------------------------------------------------

    @staticmethod
    def _safe_json_str(val: Any) -> str | None:
        """Return a JSON string or None for extracted_fields / extracted_knowledge."""
        if val is None:
            return None
        if isinstance(val, str):
            return val
        return json.dumps(val)

    @classmethod
    def _format_chunk(cls, c: dict) -> dict[str, Any]:
        score = c.get("_rerank_score", c.get("_boosted_score", 0.0))
        return {
            "text": c.get("masked_text") or "",
            "source_file": c.get("source_file") or "",
            "category": c.get("block_category") or "",
            "score": round(float(score), 4),
            "weaviate_uuid": c.get("_weaviate_id") or "",
            "block_id": c.get("_weaviate_id") or "",
            "page_number": c.get("page_number"),
            "block_index": c.get("block_index"),
            "block_type": c.get("block_type") or "",
            "kg_node_type": c.get("kg_node_type") or "",
            "domain": c.get("domain") or "",
            "extracted_fields": cls._safe_json_str(c.get("extracted_fields")),
            "extracted_knowledge": cls._safe_json_str(c.get("extracted_knowledge")),
        }

    @staticmethod
    def _entity_display(node: dict) -> str:
        """Combined Name : description (or short name) for hops / evidence."""
        return (
            node.get("display_name")
            or node.get("name")
            or node.get("canonical_name")
            or ""
        )

    @classmethod
    def _format_entity_ref(cls, node: dict) -> dict[str, Any]:
        """API entity: short name + separate description (may be empty)."""
        name = (
            node.get("canonical_name")
            or node.get("name")
            or ""
        )
        return {
            "name": name,
            "description": (node.get("description") or "").strip(),
            "type": node.get("type", ""),
            "canonical_name": node.get("canonical_name") or name,
        }

    @classmethod
    def _format_path(cls, p: dict) -> dict[str, Any]:
        score = p.get("_rerank_score", p.get("_decay_score", 0.0))
        node_chain = p.get("_node_chain", [])
        rel_chain = p.get("_rel_chain", [])

        from_entity = node_chain[0] if node_chain else {}
        to_entity = node_chain[-1] if len(node_chain) > 1 else {}
        first_rel = rel_chain[0] if rel_chain else ""

        hops = [
            {
                "from": cls._entity_display(node_chain[i]),
                "relationship_type": rel_chain[i],
                "to": cls._entity_display(node_chain[i + 1]),
            }
            for i in range(len(rel_chain))
        ]

        seed_raw = p.get("_seed_entity") or {}
        return {
            "path_text": p.get("chain_symbolic") or "",
            "score": round(float(score), 4),
            "from_entity": cls._format_entity_ref(from_entity),
            "relationship_type": first_rel,
            "to_entity": cls._format_entity_ref(to_entity),
            "source_block_id": p.get("_source_block_id") or "",
            "source_file": p.get("_source_file") or "",
            "source_page": p.get("_source_page"),
            "source_evidence": p.get("chain_natural") or "",
            "hop_count": len(rel_chain),
            "hops": hops,
            "direction": p.get("_direction") or "",
            "seed_entity": cls._format_entity_ref(seed_raw) if seed_raw else {
                "name": "",
                "description": "",
                "type": "",
                "canonical_name": "",
            },
        }
