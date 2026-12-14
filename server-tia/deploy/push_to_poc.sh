#!/usr/bin/env bash
# From this machine: copy the TIA product tree to the POC host.
# Never syncs secrets, credentials, local env, venv, or data dirs.
#   TIA_SSH=user@host ./deploy/push_to_poc.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${TIA_SSH:?set TIA_SSH=user@host}"
REMOTE="${TIA_REMOTE:-~/tia}"

echo "Sync TIA $ROOT -> $HOST:$REMOTE (secrets excluded)"
rsync -avz --progress \
  --exclude '.secrets/' \
  --exclude 'deploy/secrets/' \
  --exclude 'deploy/.env.poc' \
  --exclude 'deploy/.env.poc.bak' \
  --exclude '**/.env' \
  --exclude '**/.env.*' \
  --exclude '**/ado_pat' \
  --exclude '**/ado_netrc' \
  --exclude '**/ssh_password' \
  --exclude '.venv/' \
  --exclude '.tia-data/' \
  --exclude '.git/' \
  --exclude 'deploy/debs/' \
  --exclude '__pycache__/' \
  --exclude '*.pyc' \
  --exclude '.DS_Store' \
  --exclude 'tia.egg-info/' \
  "$ROOT/" "$HOST:$REMOTE/"

echo
echo "Next on the server:"
echo "  ssh -o ServerAliveInterval=30 $HOST"
echo "  cd $REMOTE && chmod +x deploy/*.sh && sudo ./deploy/bootstrap_on_server.sh"
