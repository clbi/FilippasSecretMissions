#!/bin/sh
# Nattlig pg_dump. Körs från cron på värden, se README.
# Sparar 14 dagliga dumpar i /opt/fsm/backup (eller $BACKUP_DIR).
set -eu
cd "$(dirname "$0")"
dir="${BACKUP_DIR:-/opt/fsm/backup}"
keep="${BACKUP_KEEP_DAYS:-14}"
mkdir -p "$dir"
f="$dir/fsm-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T db pg_dump -U postgres -d fsm -Fc > "$f.tmp"
mv "$f.tmp" "$f"
chmod 600 "$f"
find "$dir" -name 'fsm-*.dump' -mtime +"$keep" -delete
echo "backup: $f ($(du -h "$f" | cut -f1))"
