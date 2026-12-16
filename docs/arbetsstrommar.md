# Arbetsströmmar

Bygget är uppdelat i strömmar som kan köras parallellt. Grunden (A) är klar: schema, API-kontrakt, server, React-skelett, Docker och CI. Varje ström **äger** sina filer och ändrar bara dem. Behöver du ändra något utanför (schema, `api/openapi.yaml`, `routes.go`, `dto.go`, `App.tsx`, `client.ts`), gör det i en liten egen PR först och säg till de andra.

Läs först: `docs/plan.md`, `CONTEXT.md`, `docs/adr/`, `api/openapi.yaml`.

```
A Grund (klar)
├── B Uppdragsbank          (oberoende)
├── C Design & komponenter  ──┬── G Frontend: skapa, gå med, uppdrag, logg
│                             └── H Frontend: gissa, bedöma, avslöja
├── D Backend: spel & identitet ──┬── E Backend: uppdrag, utdelning, logg
│                                 └── F Backend: gissning, bedömning, poäng, faser
└── I Drift på Proxmox
J Helhetstest (när D–H är klara)
```

G och H bygger mot API-kontraktet och kan börja direkt (mocka `api()` i tester). E och F kan börja direkt och sätta deltagaren i context med `api.WithPlayer` i tester; de behöver D:s riktiga inloggning först för helhetstest.

| Ström | Äger | Klar när |
|---|---|---|
| **B Uppdragsbank** | `missions/**`, `internal/missions/bank*.go` (inläsning av YAML till tabellen `missions` vid start, idempotent) | 1 200 uppdrag, 400 per nivå, 200 Säga + 200 Göra per nivå, test som kontrollerar antal, fördelning och dubbletter |
| **C Design** | `web/src/design/**`, `web/src/components/**` (utom `Placeholder.tsx`), `web/public/**` | Rymd- och jultema, egna SVG-figurer (färg, hatt, emoji), stora knappar, "Tryck för att visa", nedräkning, konfetti, PWA-manifest, `/demo`-sida |
| **D Spel & identitet** | `internal/api/{identity,games,events}.go`, `internal/auth/**`, `internal/sse/**`, `internal/db/queries/{games,players}.sql` | Skapa spel, gå med (3–10, sent inträde), PIN (argon2id), cookie `fsm_<KOD>`, inloggning med rate limit, spelledarnyckel som Bearer, Origin-kontroll, SSE-hubb (implementerar `api.Broker`) |
| **E Uppdrag & logg** | `internal/api/{missions,me,stats}.go`, `internal/missions/assign*.go`, `internal/db/queries/{missions,assignments,logs}.sql` | Urval efter nivå, välja bort, egna uppdrag (delas aldrig ut till spelledaren), unik slumpad utdelning, sen deltagare får uppdrag direkt, logg, statistik, läcktest |
| **F Gissning & poäng** | `internal/api/{guesses,judging,reveal}.go`, `internal/game/**`, `internal/db/queries/{guesses,reveal}.sql` | Fritext, en låst gissning per målperson, fasmaskin (slutdatum eller alla gissat → bedömning), spelledarens bedömning, avslöjande en i taget, poäng enligt plan 3.7 (3/2/1 efter skickad tid, +3 först rätt i spelet, +3 smygbonus, lika poäng: tidigaste rätta gissning) |
| **G Frontend 1** | `web/src/pages/{start,create,join,personal-link,home,host}/**` | Skapa spel, dela (Web Share, sms:, QR, kopiera), gå med + avatar + PIN, lobby, spelledarvy, mitt uppdrag, logga, nedräkning |
| **H Frontend 2** | `web/src/pages/{guess,judge,reveal}/**` | Gissa, bedöma (enkelt nog för ett barn), avslöjande på storskärm, allas gissningar och tider, topplista med konfetti |
| **I Drift** | `deploy/**` | Postgres, appen och Caddy (TLS för `missions.tootit.se`) i Proxmox, backup, uppdateringsrutin |
| **J Helhetstest** | `e2e/**` | Playwright med 3 deltagare från skapa till topplista, plus läcktester |

**K. Mordgåtan (dödskallen, fristående)**
Äger `internal/mordgata/`, `internal/db/queries/mordgata.sql`, `migrations/00002_mordgata.sql` och `web/src/mordgata/`. Egna tabeller (`mystery_*`), egna endpoints under `/api/mordgata/` och egen cookie `fsm_mordgata`. Rör inte Secret Missions-spelen. Innehållet (storyn) finns i `web/src/mordgata/content/`; facit och vem som är mördaren finns bara i `internal/mordgata/case.go`.

**L. /master (administratörens dashboard)**
Äger `internal/master/`, `internal/db/queries/master.sql`, `migrations/00003_master.sql` och `web/src/pages/master/`. Egen cookie `fsm_master` (Path=/api/master, SameSite=Strict), egna sessioner i `master_sessions`, endpoints under `/api/master/`. Inloggningen är `FSM_MASTER_EMAIL` + argon2id-hash i `FSM_MASTER_PASSWORD_HASH` (standardvärden i `internal/config`). Lösenordet i klartext finns aldrig i repot; byt genom att sätta en ny hash i miljön. Statistiken räknar bara och visar uppdragstext enbart för spel som nått `reveal`.
