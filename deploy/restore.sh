#!/bin/sh
# Återställ en dump: ./restore.sh /opt/fsm/backup/fsm-YYYYMMDD-HHMMSS.dump
# Stoppar appen, skriver över databasen fsm och startar appen igen.
set -eu
cd "$(dirname "$0")"
[ -f "${1:-}" ] || { echo "användning: $0 <fil.dump>"; exit 1; }
docker compose stop app
docker compose exec -T db pg_restore -U postgres -d fsm --clean --if-exists --no-owner --role=fsm < "$1"
docker compose start app
echo "återställt från $1"
