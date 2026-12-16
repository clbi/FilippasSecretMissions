#!/bin/bash
# Sets up Postgres for fsm inside a fresh Debian 13 LXC (fsm-db).
# Run as root in that container:  bash fsm-db-setup.sh <fsm address>
# where <fsm address> is the fsm container's IP (only it may connect).
# Prints the FSM_DATABASE_URL for /etc/fsm/fsm.env on the host.
# Safe to run again: it keeps the role's password unless --new-password.
set -euo pipefail

app_ip=${1:?usage: fsm-db-setup.sh <fsm container IP> [--new-password]}
new_pw=0
[ "${2:-}" = "--new-password" ] && new_pw=1

apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -y -q postgresql unattended-upgrades cron
ver=$(ls /etc/postgresql | sort -V | tail -n1)
conf=/etc/postgresql/$ver/main
systemctl enable --now postgresql

psql_() { su postgres -c "psql -v ON_ERROR_STOP=1 -qtA $*"; }
pw=
if [ "$(psql_ "-c \"SELECT 1 FROM pg_roles WHERE rolname = 'fsm'\"")" != 1 ]; then
  pw=$(head -c 512 /dev/urandom | tr -dc 'A-Za-z0-9' | cut -c1-32)
  psql_ "-c \"CREATE ROLE fsm LOGIN PASSWORD '$pw'\""
elif [ "$new_pw" = 1 ]; then
  pw=$(head -c 512 /dev/urandom | tr -dc 'A-Za-z0-9' | cut -c1-32)
  psql_ "-c \"ALTER ROLE fsm PASSWORD '$pw'\""
fi
if [ "$(psql_ "-c \"SELECT 1 FROM pg_database WHERE datname = 'fsm'\"")" != 1 ]; then
  su postgres -c "createdb -O fsm fsm"
fi

# Listen on the network, and let only the fsm container in.
cat > "$conf/conf.d/fsm.conf" <<CONF
listen_addresses = '*'
password_encryption = scram-sha-256
CONF
sed -i '/# fsm$/d' "$conf/pg_hba.conf"
echo "host fsm fsm $app_ip/32 scram-sha-256 # fsm" >> "$conf/pg_hba.conf"
systemctl restart postgresql

# Nightly pg_dump at 03:30, 14 days kept in /var/backups/fsm (also covered by
# vzdump of this container). Restore: see deploy/proxmox/README.md.
install -d -m 700 -o postgres -g postgres /var/backups/fsm
cat > /etc/cron.d/fsm-backup <<'CRON'
30 3 * * * postgres pg_dump -Fc -d fsm -f /var/backups/fsm/fsm-$(date +\%Y\%m\%d).dump && find /var/backups/fsm -name 'fsm-*.dump' -mtime +14 -delete
CRON
chmod 644 /etc/cron.d/fsm-backup

self=$(hostname -I | awk '{print $1}')
echo
if [ -n "$pw" ]; then
  echo "FSM_DATABASE_URL=postgres://fsm:$pw@$self:5432/fsm?sslmode=disable"
else
  echo "Role fsm already existed; its password is unchanged (use --new-password for a new one)."
fi
