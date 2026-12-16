#!/bin/sh
# Uppdatera till senaste image (eller den som står i FSM_IMAGE i .env).
# Tar en backup först. Migreringar körs automatiskt när appen startar.
set -eu
cd "$(dirname "$0")"
./backup.sh
docker compose pull
docker compose up -d --remove-orphans
docker image prune -f >/dev/null
sleep 5
docker compose exec -T app /fsm healthcheck && echo "healthz: ok"
docker compose ps
