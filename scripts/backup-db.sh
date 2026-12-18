#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
# Prevent concurrent cron/manual backups; flock is provided by util-linux on Ubuntu.
exec 9>backups/.backup.lock
flock -n 9 || exit 0
archive="backups/sports-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "${archive}.tmp"' EXIT
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' > "${archive}.tmp"
test -s "${archive}.tmp"
docker compose exec -T postgres pg_restore --list < "${archive}.tmp" > /dev/null
mv "${archive}.tmp" "$archive"
find backups -name 'sports-*.dump' -type f -mtime +6 -delete
printf 'Backup created: %s\n' "$archive"
