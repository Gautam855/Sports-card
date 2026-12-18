#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
# Verify .env exists without printing resolved Compose secrets.
test -f .env || { echo 'Create .env from .env.example first.' >&2; exit 1; }
docker compose config --quiet
docker compose build --pull app
if docker compose ps --status running --services | grep -qx postgres; then
    ./scripts/backup-db.sh
fi
docker compose up -d --wait --wait-timeout 180 postgres
docker compose exec -T postgres sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/migrations/001-article-section.sql
docker compose up -d --wait --wait-timeout 180
curl --fail --silent --show-error http://127.0.0.1:8080/api/health
printf '\nDeployment healthy.\n'
