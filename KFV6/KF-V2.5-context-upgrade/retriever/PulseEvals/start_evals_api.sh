#!/bin/bash
set -euo pipefail

# Local / dev: standalone PulseEvals on port 6005 (venv + uvicorn).
# Production: evaluation is merged into the main app uvicorn — use that launcher, not this script.
#
# Usage: ./start_evals_api.sh [--tmux] [--host <IP>] [--port <PORT>]

USE_TMUX=false
HOST="0.0.0.0"
PORT="6005"
while [ $# -gt 0 ]; do
    case "$1" in
        --tmux)
            USE_TMUX=true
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
            echo "Usage: ./start_evals_api.sh [--tmux] [--host <IP>] [--port <PORT>]"
            exit 1
            ;;
    esac
    shift
done

# Validate port (1..65535)
if ! [[ "$PORT" =~ ^[0-9]+$ ]] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    echo "[ERROR] Invalid port: $PORT (must be 1..65535)"
    exit 1
fi

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=========================================="
echo "Pulse Knowledge Fabric - Evaluation API"
echo "=========================================="
echo "Project : $PROJECT_DIR"
echo "Port    : $PORT"
echo "Mode    : $([ "$USE_TMUX" = true ] && echo 'tmux background' || echo 'foreground')"
echo "Docs    : http://$HOST:$PORT/docs  (evaluate: POST /pulse-evals/evaluate)"
echo "=========================================="

# Activate virtual environment if needed
if [ -z "${VIRTUAL_ENV:-}" ]; then
    if [ ! -d "$PROJECT_DIR/.venv" ]; then
        echo "Creating virtual environment..."
        python3.10 -m venv "$PROJECT_DIR/.venv"
    fi
    echo "Activating virtual environment and installing dependencies..."
    source "$PROJECT_DIR/.venv/bin/activate"
    pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org --upgrade pip -q
    pip install --trusted-host pypi.org --trusted-host files.pythonhosted.org -r "$PROJECT_DIR/requirements.txt" -q
else
    echo "Using existing virtual environment: $VIRTUAL_ENV"
fi

# Set environment variables
HYBRID_ROOT="$(cd "$PROJECT_DIR/.." && pwd)"
QIBA_ROOT="$(cd "$HYBRID_ROOT/.." && pwd)"
export PYTHONPATH="$QIBA_ROOT:$HYBRID_ROOT:$HYBRID_ROOT/custom_ml:$PROJECT_DIR"
export RETRIEVAL_API_URL="${RETRIEVAL_API_URL:-http://localhost:6002/v2/retriever}"
# QiBa .env (LITELLM_* / PULSE_EVALS_*) is loaded by api.py via python-dotenv

echo "Environment variables:"
echo "  RETRIEVAL_API_URL: $RETRIEVAL_API_URL"
echo ""

if [ "$USE_TMUX" = true ]; then
    echo "Starting evaluation API service in tmux background session..."
    tmux new-session -d -s "kbfabric-evals-api" "cd '$PROJECT_DIR' && export PYTHONPATH='$PYTHONPATH' && python3.10 -m uvicorn api:app --host $HOST --port $PORT"
    echo "Service started in tmux session: kbfabric-evals-api"
    echo "Attach with: tmux attach-session -t kbfabric-evals-api"
    echo "Detach with: Ctrl+B, D"
else
    echo "Starting evaluation API service in foreground (Ctrl+C to stop)..."
    echo "To run in tmux background: $0 --tmux"
    echo ""
    python3.10 -m uvicorn api:app --host "$HOST" --port "$PORT"
fi