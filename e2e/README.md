# Helhetstest (ström J)

Playwright spelar hela spelet i riktiga webbläsare mot Go-servern och Postgres, en webbläsare per deltagare:

- `full-game.spec.ts`: tre deltagare (spelledaren spelar med) från skapa och gå med, via uppdrag, logg och gissningar, till bedömning, avslöjande och topplista med kontrollerade poäng.
- `secrets.spec.ts`: spelledare som inte spelar, sen deltagare, gissningen stängd i förtid, och försök att nå spelledarens och avslöjandets endpoints från en deltagares webbläsare.

Varje webbläsare spelar in allt appen får från servern (fetch-svar och SSE-händelser). Testerna kontrollerar att ingen får någon annans uppdrag, logg eller gissning före avslöjandet, och att spelledaren inte ser gissningar före bedömningen (ADR 0003).

## Köra

```sh
cd web && npm ci && npm run build      # appen bäddas in i Go-binären
cd ../e2e && npm ci
npx playwright install chromium        # behövs en gång
FSM_E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/fsm_e2e?sslmode=disable npm test
```

Playwright bygger och startar servern på port 8090 (`FSM_E2E_PORT`). Databasen migreras av servern; varje test skapar egna spel, så samma databas kan återanvändas.
