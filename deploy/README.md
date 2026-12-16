# Drift i Proxmox

Allt körs med Docker Compose på en Debian-maskin (LXC eller VM) i Proxmox:

```
Internet ──443──> Caddy (TLS, Let's Encrypt) ──> app (ghcr.io/clbi/filippassecretmissions) ──> Postgres 17
```

- **db**: Postgres 17 på ett internt nätverk utan publicerad port. Appen loggar in som rollen `fsm`, som inte är superuser och bara äger databasen `fsm` (`initdb/01-fsm.sh`).
- **app**: skrivskyddat filsystem, inga capabilities. Kör migreringar själv när den startar.
- **caddy**: TLS för `missions.tootit.se`, HSTS, komprimering. SSE flushas direkt. Startas bara med profilen `caddy`.

## Två sätt att köra Caddy

1. **Caddy i samma compose** (standard, `COMPOSE_PROFILES=caddy`). Port 80 och 443 i routern pekas till den här maskinen.
2. **En Caddy som redan finns i Proxmox.** Sätt `COMPOSE_PROFILES=` (tomt) och `FSM_PUBLISH=0.0.0.0:8080` i `.env`, och lägg in blocket i `Caddyfile.extern` i den befintliga Caddyfilen med rätt IP. Släpp bara in port 8080 från Caddy-maskinen.

## Förutsättningar

- DNS: `missions.tootit.se` A/AAAA till den publika IP:n, och port 80 + 443 vidarebefordrade till Caddy.
- Imagen på ghcr.io är privat tills paketet görs publikt. Antingen gör paketet publikt (GitHub → Packages → filippassecretmissions → Package settings → Change visibility), eller logga in på maskinen med en token som bara har `read:packages`:
  `echo <token> | docker login ghcr.io -u clbi --password-stdin`
- LXC: slå på `nesting` (och `keyctl` för unprivileged) under Options → Features. 2 GB RAM och 8 GB disk räcker gott.

## Installera

```sh
git clone https://github.com/clbi/FilippasSecretMissions.git /tmp/fsm
cd /tmp/fsm/deploy && sh install.sh     # Docker, /opt/fsm, .env med slumpade lösenord, cron för backup
nano /opt/fsm/.env                       # fyll i ACME_EMAIL, välj Caddy-läge
cd /opt/fsm && docker compose up -d
docker compose logs -f caddy app         # vänta på "certificate obtained"
curl -I https://missions.tootit.se
```

## Uppdatera

CI publicerar `:latest` och `:<commit-sha>` vid varje merge till `main`.

```sh
/opt/fsm/update.sh
```

Skriptet tar en backup, hämtar ny image, startar om och kontrollerar `/healthz`. Lås till en viss version genom att sätta `FSM_IMAGE=ghcr.io/clbi/filippassecretmissions:<sha>` i `.env`. Rulla tillbaka genom att sätta förra sha:n och köra `update.sh` igen (och vid behov `restore.sh`, eftersom migreringar bara går framåt).

## Backup och återställning

- `backup.sh` körs 03:30 varje natt via cron och sparar `pg_dump -Fc` i `/opt/fsm/backup`, 14 dagar bakåt. Logg: `/var/log/fsm-backup.log`.
- Kopiera gärna `/opt/fsm/backup` vidare, till exempel med Proxmox Backup Server eller en NAS, så att backupen inte bara finns på samma disk.
- Återställ: `/opt/fsm/restore.sh /opt/fsm/backup/fsm-YYYYMMDD-HHMMSS.dump`

## Felsökning

```sh
cd /opt/fsm
docker compose ps
docker compose logs --tail=100 app
docker compose exec db psql -U postgres -d fsm
```
