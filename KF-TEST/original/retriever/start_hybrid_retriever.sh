#!/bin/bash
set -euo pipefail

# KBFabric Hybrid Retriever -- Start Script
# =========================================
# Starts the hybrid retriever API service.
#
# Usage:
#   ./start_hybrid_retriever.sh                   # foreground (default)
#   ./start_hybrid_retriever.sh --background       # background (nohup)
#   ./start_hybrid_retriever.sh --port 6002        # default: same as ingestion
#   ./start_hybrid_retriever.sh --host 127.0.0.1   # custom bind address
#
# Preferred: run ingestion on 6002 — hybrid routes are mounted at /v2/retriever.

BACKGROUND=false
HOST="0.0.0.0"
PORT="6002"
while [ $# -gt 0 ]; do
    case "$1" in
        --background|-b)
            BACKGROUND=true
            ;;
        --host)
            shift
            HOST="${1:-}"
            ;;
        --port)
            shift
            PORT="${1:-}"
            ;;
        *)
            echo "[ERROR] Unknown argument: $1"
            echo "Usage: ./start_hybrid_retriever.sh [--background|-b] [--host <IP>] [--port <PORT>]"
            exit 1
            ;;
    esac
    shift
done

# Validate port
if ! [[ "$PORT" =~ ^[0-9]+$ ]] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    echo "[ERROR] Invalid port: $PORT (must be 1..65535)"
    exit 1
fi

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=========================================="
echo "KBFabric Hybrid Retriever"
echo "=========================================="
echo "Project : $PROJECT_DIR"
echo "Port    : $PORT"
echo "Mode    : $([ "$BACKGROUND" = true ] && echo 'background' || echo 'foreground')"
echo "Docs    : http://$HOST:$PORT/docs"
echo "Query   : POST http://$HOST:$PORT/v2/retriever/query"
echo "=========================================="

# Activate virtual environment
if [ -z "${VIRTUAL_ENV:-}" ]; then
    if [ ! -d "$PROJECT_DIR/.venv" ]; then
        echo "Creating virtual environment..."
        python3.10 -m venv "$PROJECT_DIR/.venv"
    fi
    echo "Activating virtual environment..."
    source "$PROJECT_DIR/.venv/bin/activate"
    echo "Installing dependencies..."
    pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org --upgrade pip -q
    pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org -r "$PROJECT_DIR/requirements.txt" -q
else
    echo "Using existing virtual environment: $VIRTUAL_ENV"
fi

# Environment variables (defaults = KF-V2 / V3 stores)
export PYTHONPATH="$PROJECT_DIR"
# Prefer V3_* from shared repo env when present; else KF-V2 store defaults.
if [ -n "${V3_WEAVIATE_URL:-}" ]; then
    export WEAVIATE_URL="$V3_WEAVIATE_URL"
else
    export WEAVIATE_URL="${WEAVIATE_URL:-http://192.168.68.17:8089}"
fi
if [ -n "${V3_NEO4J_URI:-}" ]; then
    export NEO4J_URI="$V3_NEO4J_URI"
else
    export NEO4J_URI="${NEO4J_URI:-bolt://192.168.68.17:7689}"
fi
if [ -n "${V3_NEO4J_PASSWORD:-}" ]; then
    export NEO4J_PASSWORD="$V3_NEO4J_PASSWORD"
else
    export NEO4J_PASSWORD="${NEO4J_PASSWORD:-YourNewStrongPassword123}"
fi
export NEO4J_USER="${NEO4J_USER:-neo4j}"

# Bundled model paths (native paths -- avoids Windows/WSL path mismatch)
export KBFABRIC_EMBEDDINGS_MODEL_DIR="${KBFABRIC_EMBEDDINGS_MODEL_DIR:-$PROJECT_DIR/custom_ml/embeddings/models/snowflake-arctic-embed-l-v2.0}"
export KBFABRIC_RERANKER_MODEL_DIR="${KBFABRIC_RERANKER_MODEL_DIR:-$PROJECT_DIR/custom_ml/reranking/models/mmarco-mMiniLMv2-L12-H384-v1}"

# OpenTelemetry (sends traces + metrics to OTel collector via gRPC)
export OTEL_SERVICE_NAME="${OTEL_SERVICE_NAME:-kbfabric-hybrid-retriever}"
export OTEL_EXPORTER_OTLP_ENDPOINT="${OTEL_EXPORTER_OTLP_ENDPOINT:-http://localhost:4317}"
export OTEL_ENABLED="${OTEL_ENABLED:-true}"

echo ""
echo "Environment:"
echo "  WEAVIATE_URL:                 $WEAVIATE_URL"
echo "  NEO4J_URI:                    $NEO4J_URI"
echo "  KBFABRIC_EMBEDDINGS_MODEL_DIR: $KBFABRIC_EMBEDDINGS_MODEL_DIR"
echo "  KBFABRIC_RERANKER_MODEL_DIR:   $KBFABRIC_RERANKER_MODEL_DIR"
echo "  OTEL_ENDPOINT:                $OTEL_EXPORTER_OTLP_ENDPOINT"
echo "  OTEL_ENABLED:                 $OTEL_ENABLED"
echo ""

LOG_FILE="$PROJECT_DIR/logs/hybrid_retriever.log"

if [ "$BACKGROUND" = true ]; then
    echo "Starting in background -- logs: $LOG_FILE"
    nohup python3.10 -m uvicorn kbfabric_hybrid_retriever.api:app \
        --host "$HOST" --port "$PORT" \
        > "$LOG_FILE" 2>&1 &
    BG_PID=$!
    echo "PID: $BG_PID"
    echo "$BG_PID" > "$PROJECT_DIR/logs/hybrid_retriever.pid"
    echo ""
    echo "Stop with:  kill \$(cat $PROJECT_DIR/logs/hybrid_retriever.pid)"
    echo "Logs:       tail -f $LOG_FILE"
else
    echo "Starting in foreground (Ctrl+C to stop)..."
    echo ""
    python3.10 -m uvicorn kbfabric_hybrid_retriever.api:app \
        --host "$HOST" --port "$PORT"
fi
