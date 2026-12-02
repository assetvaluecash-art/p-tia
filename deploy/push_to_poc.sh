#!/usr/bin/env bash
# From your Mac: copy CORE only to bnubuqeaipoc3.
# Never syncs secrets, credentials, local env, venv, or data dirs.
#   ./deploy/push_to_poc.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${TIA_SSH:-aurthurj@192.168.68.17}"
REMOTE="${TIA_REMOTE:-~/tia}"

echo "Sync CORE $ROOT -> $HOST:$REMOTE (secrets excluded)"
rsync -avz --progress \
  --exclude '.secrets/' \
  --exclude 'deploy/secrets/' \
  --exclude 'deploy/.env.poc' \
  --exclude 'deploy/.env.poc.bak' \
  --exclude '**/.env' \
  --exclude '**/.env.*' \
  --exclude '**/ado_pat' \
  --exclude '**/ado_netrc' \
  --exclude '**/github_pat' \
  --exclude '**/ssh_password' \
  --exclude '.venv/' \
  --exclude '.tia-data/' \
  --exclude '.git/' \
  --exclude 'deploy/debs/' \
  --exclude '__pycache__/' \
  --exclude '*.pyc' \
  --exclude '.DS_Store' \
  --exclude 'tia.egg-info/' \
  --exclude 'fixtures' \
  --exclude 'tools' \
  "$ROOT/" "$HOST:$REMOTE/"

echo
echo "Next on the server:"
echo "  ssh -o ServerAliveInterval=30 $HOST"
echo "  cd $REMOTE && chmod +x deploy/*.sh && sudo ./deploy/bootstrap_on_server.sh"
