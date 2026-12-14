#!/usr/bin/env bash
# Run ON bnubuqeaipoc3 from the TIA repo root (e.g. ~/tia).
# Builds image, secrets, migrates, creates tenant, starts stack on 127.0.0.1:9080.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
COMPOSE=(docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.poc.yml --env-file deploy/.env.poc)

echo "==> gen secrets"
chmod +x deploy/gen-secrets.sh
./deploy/gen-secrets.sh

echo "==> build image (this can take several minutes)"
# POC LAN: deb.debian.org returns 403 inside Docker — use offline debs via Dockerfile.poc
docker build -f deploy/Dockerfile.poc -t tia:poc .

# Placeholder tenant id so compose can parse; replaced after create
if [[ ! -f deploy/.env.poc ]]; then
  cat > deploy/.env.poc <<EOF
TIA_IMAGE=tia:poc
TIA_TENANT_ID=00000000-0000-0000-0000-000000000001
TIA_PUBLIC_URL=http://192.168.68.17:9080
TIA_AUTH_REQUIRED=false
TIA_INSECURE_NO_AUTH=true
NEO4J_URI=bolt://neo4j:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=$(cat deploy/secrets/neo4j_password)
TIA_NEO4J_AUTO_SYNC=true
EOF
else
  # Keep Neo4j always on for the persistent live landscape mirror
  grep -q '^NEO4J_URI=' deploy/.env.poc || echo 'NEO4J_URI=bolt://neo4j:7687' >> deploy/.env.poc
  grep -q '^NEO4J_USER=' deploy/.env.poc || echo 'NEO4J_USER=neo4j' >> deploy/.env.poc
  grep -q '^TIA_NEO4J_AUTO_SYNC=' deploy/.env.poc || echo 'TIA_NEO4J_AUTO_SYNC=true' >> deploy/.env.poc
  if ! grep -q '^NEO4J_PASSWORD=' deploy/.env.poc; then
    echo "NEO4J_PASSWORD=$(cat deploy/secrets/neo4j_password)" >> deploy/.env.poc
  fi
fi

echo "==> start db + neo4j"
"${COMPOSE[@]}" up -d db neo4j
echo "==> wait for postgres"
for i in $(seq 1 30); do
  "${COMPOSE[@]}" exec -T db pg_isready -U tia_owner -d tia && break
  sleep 2
done
echo "==> wait for neo4j"
for i in $(seq 1 60); do
  "${COMPOSE[@]}" exec -T neo4j wget -qO- http://127.0.0.1:7474 >/dev/null 2>&1 && break
  sleep 2
done

echo "==> migrate"
"${COMPOSE[@]}" run --rm --no-deps migrate

echo "==> create tenant (idempotent-ish)"
# ensure() via create; ignore if name exists
set +e
OUT=$("${COMPOSE[@]}" run --rm --no-deps migrate tia.tenants create tia-pilot --display-name "TIA Pilot" 2>&1)
EC=$?
set -e
echo "$OUT"
# Prefer ensure if create failed
TID=$(echo "$OUT" | grep -Eo '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)
if [[ -z "${TID:-}" ]]; then
  # JSON list puts id and name on separate lines — parse the whole blob
  LIST=$("${COMPOSE[@]}" run --rm --no-deps migrate tia.tenants list 2>/dev/null || true)
  TID=$(python3 -c '
import json,sys
raw=sys.stdin.read()
try:
    data=json.loads(raw[raw.find("["):])
except Exception:
    sys.exit(0)
for t in data:
    if str(t.get("name","")).lower()=="tia-pilot":
        print(t["id"]); break
' <<<"$LIST" || true)
fi
if [[ -z "${TID:-}" ]]; then
  # Python ensure fallback
  TID=$("${COMPOSE[@]}" run --rm --no-deps -e TIA_ADMIN_DATABASE_URL_FILE=/run/secrets/admin_dsn migrate \
    python -c "from tia.db import TenantAdmin; from tia.credentials import env_secret; import os; print(TenantAdmin(open('/run/secrets/admin_dsn').read().strip()).ensure('tia-pilot'))" 2>/dev/null | tail -1 || true)
fi
if [[ -z "${TID:-}" ]]; then
  echo "Could not determine tenant id. Run: docker compose ... run --rm migrate tia.tenants list"
  exit 1
fi
echo "Tenant id: $TID"
sed -i.bak "s/^TIA_TENANT_ID=.*/TIA_TENANT_ID=$TID/" deploy/.env.poc

echo "==> start api + worker"
"${COMPOSE[@]}" up -d

echo "==> health"
sleep 3
curl -sf http://127.0.0.1:9080/healthz && echo
curl -sf http://127.0.0.1:9080/readyz | head -c 400; echo

echo
echo "TIA is up for LAN testers: http://192.168.68.17:9080"
echo "Health: curl -sf http://192.168.68.17:9080/healthz"
