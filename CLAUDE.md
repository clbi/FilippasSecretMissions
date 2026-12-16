# FilippasSecretMissions

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `clbi/FilippasSecretMissions`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Projektet

Festleken Filippas Secret Missions. Läs `docs/plan.md`, `CONTEXT.md`, `docs/adr/` och `docs/arbetsstrommar.md` (vem äger vilka filer) innan du ändrar något. Allt som användaren ser är på svenska.

- `cmd/fsm` – binären (`serve`, `migrate`, `healthcheck`)
- `internal/api` – HTTP-API enligt `api/openapi.yaml`; svar byggs bara från `dto.go`
- `internal/db/queries/*.sql` → `sqlc generate` → `internal/db/sqlc` (generat, checkas in)
- `migrations/` – goose-migreringar, inbäddade
- `web/` – React + TypeScript + Vite; `npm run gen:api` genererar `src/api/schema.d.ts`

## Kommandon

```sh
go test ./...                     # databastester kräver FSM_TEST_DATABASE_URL
sqlc generate                     # efter ändring i queries/ eller migrations/
cd web && npm run gen:api         # efter ändring i api/openapi.yaml
cd web && npm run build && npm test
docker compose up --build         # hela appen på http://localhost:8080
cd e2e && npm test                # Playwright, hela spelet (se e2e/README.md)
```

Regel: uppdragstext för andra deltagare får aldrig lämna servern före fasen `reveal`, och gissningar syns inte för spelledaren före `judging` (ADR 0003). Varje endpoint som rör uppdrag eller gissningar ska ha ett test för det.
