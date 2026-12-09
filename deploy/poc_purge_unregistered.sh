#!/usr/bin/env bash
# On the POC host (after SSH): purge analyses/scans/PRs for deleted repos and sweep scan workspaces.
#   cd ~/tia && bash deploy/poc_purge_unregistered.sh
set -euo pipefail
cd "$(dirname "$0")/.."
API="${TIA_API:-http://127.0.0.1:9080}"
COMPOSE=(docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.poc.yml --env-file deploy/.env.poc)

echo "==> rebuild image with purge endpoint (if source updated)"
if [[ "${TIA_SKIP_REBUILD:-}" != "1" ]]; then
  sudo docker build -f deploy/Dockerfile.poc -t tia:poc .
  sudo "${COMPOSE[@]}" up -d api worker
  sleep 5
fi

echo "==> POST /api/v1/admin/purge-unregistered"
curl -sf -X POST "$API/api/v1/admin/purge-unregistered" | tee /tmp/tia_purge.json
echo

echo "==> trends applications"
curl -sf "$API/api/v1/trends?group=application&period=month" \
  | python3 -c 'import json,sys; print([r["application"] for r in json.load(sys.stdin).get("rows",[])])'

echo "==> stored-code / leftovers"
curl -sf "$API/api/v1/admin/stored-code"
echo
