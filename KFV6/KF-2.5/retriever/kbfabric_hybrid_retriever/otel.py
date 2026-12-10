"""
OpenTelemetry bootstrap for KBFabric Hybrid Retriever.

Sends **traces** and **metrics** to an OTLP collector (gRPC).
Gracefully degrades to no-ops if the collector is unreachable.

Configuration is via standard OTel env vars *or* these defaults:

    OTEL_EXPORTER_OTLP_ENDPOINT  = http://localhost:4317
    OTEL_SERVICE_NAME            = kbfabric-hybrid-retriever
    OTEL_ENABLED                 = true          (set "false" to disable)
"""

from __future__ import annotations

import logging
import os

logger = logging.getLogger("hybrid_retriever_otel")

_SERVICE_NAME = os.getenv("OTEL_SERVICE_NAME", "kbfabric-hybrid-retriever")
# remove surrounding quotes 
_raw_otlp = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4317")
_OTLP_ENDPOINT = _raw_otlp.strip('"').strip("'")
_ENABLED = os.getenv("OTEL_ENABLED", "true").lower() not in ("false", "0", "no")


def _setup_tracing():
    from opentelemetry import trace
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.resources import Resource

    resource = Resource.create({"service.name": _SERVICE_NAME})
    provider = TracerProvider(resource=resource)
    exporter = OTLPSpanExporter(endpoint=_OTLP_ENDPOINT, insecure=True)
    provider.add_span_processor(BatchSpanProcessor(exporter))
    trace.set_tracer_provider(provider)
    return provider


def _setup_metrics():
    from opentelemetry import metrics
    from opentelemetry.sdk.metrics import MeterProvider
    from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
    from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
    from opentelemetry.sdk.resources import Resource

    resource = Resource.create({"service.name": _SERVICE_NAME})
    exporter = OTLPMetricExporter(endpoint=_OTLP_ENDPOINT, insecure=True)
    reader = PeriodicExportingMetricReader(exporter, export_interval_millis=15_000)
    provider = MeterProvider(resource=resource, metric_readers=[reader])
    metrics.set_meter_provider(provider)
    return provider


def _instrument_fastapi(app):
    from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

    FastAPIInstrumentor.instrument_app(
        app,
        excluded_urls="health,health/live,health/ready,metrics",
    )


def init_otel(app=None):
    """Call once at startup. Returns (tracer_provider, meter_provider) or (None, None)."""
    if not _ENABLED:
        logger.info("[OTel] Disabled via OTEL_ENABLED=%s", os.getenv("OTEL_ENABLED"))
        return None, None

    try:
        tp = _setup_tracing()
        mp = _setup_metrics()
        if app is not None:
            _instrument_fastapi(app)
        logger.info(
            "[OTel] Initialised — endpoint=%s, service=%s",
            _OTLP_ENDPOINT,
            _SERVICE_NAME,
        )
        return tp, mp
    except Exception:
        logger.warning("[OTel] Failed to initialise — running without telemetry", exc_info=True)
        return None, None


def shutdown_otel(tp, mp):
    """Flush and shut down providers."""
    if tp is not None:
        try:
            tp.shutdown()
        except Exception:
            pass
    if mp is not None:
        try:
            mp.shutdown()
        except Exception:
            pass
