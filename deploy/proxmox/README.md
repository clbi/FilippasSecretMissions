# Drift i Claes Proxmox

Samma upplägg som ProWiki, Fidma och TootitHR på samma värd (192.168.200.3):

```
Internet ─443─> caddy (CT 212) ─> fsm (CT 231, 192.168.200.11:8080, OCI-image) ─> fsm-db (CT 232, 192.168.200.12, Postgres 17)
```

- **fsm** (CT 231) körs direkt från `ghcr.io/clbi/filippassecretmissions:latest` som en OCI-container i LXC (Proxmox VE 9). Ingen Docker.
- **fsm-db** (CT 232) är en Debian 13-LXC med Postgres. Rollen `fsm` är inte superuser, äger bara databasen `fsm` och får bara ansluta från 192.168.200.11.
- **caddy** (CT 212) har TLS för `missions.tootit.se`, blocket finns i `Caddyfile.snippet`.

## Uppdatering

`fsm-oci.timer` kollar var tionde minut om imagen har ändrats. Då tar `fsm-oci.sh` en snapshot av fsm-db, hämtar imagen, byter ut CT 231 och väntar tills `/healthz` svarar. Migreringar körs när appen startar. Tvinga en uppdatering: `fsm-oci.sh --force` (med `CONFIG=/etc/fsm/oci.conf`).

Rulla tillbaka: `pct rollback 232 <snapshot>`, sätt `IMAGE=ghcr.io/clbi/filippassecretmissions:<sha>` i `/etc/fsm/oci.conf` och kör `fsm-oci.sh --force`.

## Backup

- Snapshot av fsm-db före varje ny version (5 sparas).
- `pg_dump` varje natt 03:30 i fsm-db, 14 dagar i `/var/backups/fsm`.
- Återställ en dump: `pct exec 232 -- su postgres -c "pg_restore --clean --if-exists -d fsm /var/backups/fsm/fsm-YYYYMMDD.dump"` med `pct stop 231` före och `pct start 231` efter.

## Installation (gjord 2026-12-16)

På Proxmox-värden:

```sh
# 1. Databasen
pct create 232 local:vztmpl/debian-13-standard_13.6-1_amd64.tar.zst --hostname fsm-db \
  --cores 1 --memory 512 --rootfs local-lvm:4 --unprivileged 1 --features nesting=1 --onboot 1 \
  --net0 name=eth0,bridge=vmbr0,ip=192.168.200.12/24,gw=192.168.200.1 --startup order=1
pct start 232
pct push 232 fsm-db-setup.sh /root/fsm-db-setup.sh
pct exec 232 -- bash /root/fsm-db-setup.sh 192.168.200.11   # skriver ut FSM_DATABASE_URL

# 2. Appen
install -d -m 700 /etc/fsm
cp oci.conf.example /etc/fsm/oci.conf
cp fsm.env.example /etc/fsm/fsm.env && chmod 600 /etc/fsm/fsm.env   # fyll i FSM_DATABASE_URL
install -m 755 fsm-oci.sh /usr/local/sbin/fsm-oci.sh
cp fsm-oci.service fsm-oci.timer /etc/systemd/system/
CONFIG=/etc/fsm/oci.conf fsm-oci.sh --force
systemctl daemon-reload && systemctl enable --now fsm-oci.timer

# 3. Caddy: lägg Caddyfile.snippet sist i /etc/caddy/Caddyfile i CT 212 och ladda om
pct exec 212 -- caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
```

`deploy/compose.yml` i mappen ovanför är ett alternativ för en maskin med Docker och används inte här.
