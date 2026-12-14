# TIA

Technical Impact Analysis — API, worker, and YAML checker.

## Run (Docker Compose)

```bash
cd deploy
./gen-secrets.sh
# Provide env: TIA_TENANT_ID, TIA_PUBLIC_URL, NEO4J_PASSWORD (and ADO hook vars for POC)
docker compose -f docker-compose.yml up -d
```

POC: `TIA_SSH=user@host ../deploy/push_to_poc.sh` then on the host `sudo ./deploy/bootstrap_on_server.sh`.

## Build image

```bash
docker build -f deploy/Dockerfile -t tia:1.0.0 .
```
