#!/usr/bin/env bash
# Run ON bnubuqeaipoc3 after tia:poc image is built (skips docker build).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
COMPOSE=(docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.poc.yml --env-file deploy/.env.poc)

chmod +x deploy/*.sh
./deploy/gen-secrets.sh

if [[ ! -f deploy/.env.poc ]]; then
  cat > deploy/.env.poc <<'EOFENV'
TIA_IMAGE=tia:poc
TIA_TENANT_ID=00000000-0000-0000-0000-000000000001
TIA_PUBLIC_URL=http://192.168.68.17:9080
TIA_AUTH_REQUIRED=false
TIA_INSECURE_NO_AUTH=true
EOFENV
fi
# Keep public URL on the LAN bind (do not push secrets; .env.poc is server-local)
grep -q '^TIA_PUBLIC_URL=' deploy/.env.poc || echo 'TIA_PUBLIC_URL=http://192.168.68.17:9080' >> deploy/.env.poc
sed -i 's|^TIA_PUBLIC_URL=.*|TIA_PUBLIC_URL=http://192.168.68.17:9080|' deploy/.env.poc
grep -q '^TIA_IMAGE=' deploy/.env.poc || echo 'TIA_IMAGE=tia:poc' >> deploy/.env.poc
sed -i 's/^TIA_IMAGE=.*/TIA_IMAGE=tia:poc/' deploy/.env.poc

echo '==> start db'
"${COMPOSE[@]}" up -d db
echo '==> wait for postgres'
for i in $(seq 1 30); do
  "${COMPOSE[@]}" exec -T db pg_isready -U tia_owner -d tia && break
  sleep 2
done

echo '==> migrate'
"${COMPOSE[@]}" run --rm --no-deps migrate

echo '==> create tenant'
set +e
OUT=$("${COMPOSE[@]}" run --rm --no-deps migrate tia.tenants create tia-pilot --display-name 'TIA Pilot' 2>&1)
set -e
echo "$OUT"
TID=$(echo "$OUT" | grep -Eo '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)
if [[ -z "${TID:-}" ]]; then
  TID=$("${COMPOSE[@]}" run --rm --no-deps migrate tia.tenants list 2>/dev/null | grep -i pilot | head -1 | grep -Eo '[0-9a-f-]{36}' | head -1 || true)
fi
if [[ -z "${TID:-}" ]]; then
  echo 'Could not determine tenant id'
  exit 1
fi
echo "Tenant id: $TID"
sed -i.bak "s/^TIA_TENANT_ID=.*/TIA_TENANT_ID=$TID/" deploy/.env.poc

echo '==> start api + worker'
"${COMPOSE[@]}" up -d
sleep 5
echo '==> health'
curl -sf http://127.0.0.1:9080/healthz && echo
curl -sf http://127.0.0.1:9080/readyz | head -c 400; echo
echo DONE
