#!/bin/sh
# Första installationen på en ny Debian 12/13-maskin (LXC eller VM) i Proxmox.
# Körs som root: sh install.sh
# I en LXC: aktivera "nesting" (och "keyctl" om containern är unprivileged) innan Docker installeras.
set -eu
if ! command -v docker >/dev/null; then
  apt-get update
  apt-get install -y ca-certificates curl
  curl -fsSL https://get.docker.com | sh
fi
mkdir -p /opt/fsm/backup
cp -n compose.yml Caddyfile backup.sh restore.sh update.sh /opt/fsm/
cp -rn initdb /opt/fsm/
chmod +x /opt/fsm/*.sh /opt/fsm/initdb/*.sh
if [ ! -f /opt/fsm/.env ]; then
  sed -e "s|^POSTGRES_ADMIN_PASSWORD=.*|POSTGRES_ADMIN_PASSWORD=$(openssl rand -hex 24)|" \
      -e "s|^FSM_DB_PASSWORD=.*|FSM_DB_PASSWORD=$(openssl rand -hex 24)|" .env.example > /opt/fsm/.env
  chmod 600 /opt/fsm/.env
  echo "Skapade /opt/fsm/.env med slumpade lösenord. Fyll i ACME_EMAIL."
fi
( crontab -l 2>/dev/null | grep -v '/opt/fsm/backup.sh'; echo '30 3 * * * /opt/fsm/backup.sh >> /var/log/fsm-backup.log 2>&1' ) | crontab -
echo "Klart. Starta med: cd /opt/fsm && docker compose up -d"
