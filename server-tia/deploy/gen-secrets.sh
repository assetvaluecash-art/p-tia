#!/usr/bin/env bash
# Create deploy/secrets/* for Compose (run once on the server).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SEC="$ROOT/secrets"
mkdir -p "$SEC"
umask 077

# hex avoids URL-encoding issues in Postgres DSNs
rand_hex() { openssl rand -hex 24; }

if [[ ! -f "$SEC/db_owner_password" ]]; then
  rand_hex > "$SEC/db_owner_password"
  rand_hex > "$SEC/app_password"
  rand_hex > "$SEC/worker_password"
  rand_hex > "$SEC/audit_key"
  openssl rand -base64 32 | tr -d '\n' > "$SEC/master_key"
  rand_hex > "$SEC/metrics_token"
  rand_hex > "$SEC/backup_key"
fi

# Neo4j auth for the always-on landscape mirror (compose service `neo4j`)
if [[ ! -f "$SEC/neo4j_password" ]]; then
  rand_hex > "$SEC/neo4j_password"
fi

OWNER_PW="$(cat "$SEC/db_owner_password")"
APP_PW="$(cat "$SEC/app_password")"
WORKER_PW="$(cat "$SEC/worker_password")"
NEO4J_PW="$(cat "$SEC/neo4j_password")"

printf 'postgresql://tia_owner:%s@db:5432/tia' "$OWNER_PW" > "$SEC/admin_dsn"
printf 'postgresql://tia_app:%s@db:5432/tia' "$APP_PW" > "$SEC/app_dsn"
printf 'postgresql://tia_worker:%s@db:5432/tia' "$WORKER_PW" > "$SEC/worker_dsn"

# Compose and .env.poc read NEO4J_PASSWORD from the environment / env-file
ENV_POC="$ROOT/.env.poc"
if [[ -f "$ENV_POC" ]]; then
  if grep -q '^NEO4J_PASSWORD=' "$ENV_POC" 2>/dev/null; then
    sed -i.bak "s|^NEO4J_PASSWORD=.*|NEO4J_PASSWORD=$NEO4J_PW|" "$ENV_POC"
  else
    printf '\nNEO4J_PASSWORD=%s\nNEO4J_URI=bolt://neo4j:7687\nNEO4J_USER=neo4j\nTIA_NEO4J_AUTO_SYNC=true\n' "$NEO4J_PW" >> "$ENV_POC"
  fi
fi

echo "Secrets ready under $SEC (including neo4j_password)"
