# Plan: Filippas Secret Missions

En festlek på svenska där varje deltagare i hemlighet får ett uppdrag och alla till sist gissar vad de andra haft. Mobilen först, enkel nog för barn, och sparad i Postgres så att alla enheter delar samma spel.

Begrepp (Spel, Spelledare, Deltagare, Uppdrag, Fas osv.) definieras i [`CONTEXT.md`](../CONTEXT.md). Arkitekturbeslut finns i [`docs/adr/`](adr/).

---

## 1. Översikt

| Del | Val |
|---|---|
| Backend | Go (stdlib `net/http` med Go 1.22-routing), `pgx` mot Postgres, `sqlc` för typade frågor, migreringar med `goose` inbäddade i binären |
| Frontend | React + TypeScript + Vite, inbyggd i Go-binären med `go:embed` |
| Databas | Postgres 17 i Claes Proxmox (LXC eller VM) |
| Container | En enda statisk Go-binär i `gcr.io/distroless/static:nonroot` (inget skal, ingen pakethanterare, körs som icke-root) |
| Realtid | Server-Sent Events (SSE) för fasbyten och avslöjandet, annars vanliga REST-anrop |
| Inloggning | Inga konton. Spelkod + personlig PIN + långlivad enhetscookie (se avsnitt 4) |
| CI | GitHub Actions: tester, `govulncheck`, `npm audit`, Trivy-skanning, bygger och publicerar image till `ghcr.io` |

```
 Mobil/surfplatta ──HTTPS──> Reverse proxy (Caddy, TLS) ──> fsm-container (Go + React)
                                                                 │
                                                                 └──> Postgres (Proxmox)
```

Allt i en container gör driften enkel: en image, en port, en databas-URL.

---

## 2. Spelets faser

```
LOBBY ──start──> AKTIV (gissa när som helst) ──slutdatum, eller alla har gissat──> BEDÖMNING ──spelledaren klar──> AVSLÖJANDE ──> AVSLUTAT
```

- **Lobby**: spelet är skapat, deltagare går med och gör sin avatar. Spelledaren kan justera uppdragsbanken. Ett spel har **3–10 deltagare**.
- **Aktiv**: uppdragen delas ut när spelledaren trycker "Starta" (eller automatiskt vid startdatum). Deltagare loggar utförda uppdrag. Startsidan visar nedräkning och gruppens totala antal utföranden. Gissningen är öppen hela tiden (se 3.6). **Man kan gå med sent**, fram till slutdatum, och får då ett uppdrag direkt.
- **Bedömning**: gissningen stängs vid slutdatum, eller tidigare om alla har gissat på alla. Ingen extra chans: den som inte hunnit gissa får inga poäng för de deltagarna. Spelledaren går igenom alla gissningar och trycker Rätt eller Fel.
- **Avslöjande**: spelledaren stegar igenom deltagarna en i taget, alla enheter följer med via SSE.
- **Avslutat**: topplista och konfetti, spelet går att titta på i efterhand.

Fasbyten görs alltid på servern. Klienten får aldrig bestämma fas.

---

## 3. Funktioner

### 3.1 Skapa spel
- Formulär: namn, startdatum, slutdatum (förval en vecka), svårighetsgrad (Lätt / Medel / Svår), **gissningsläge** (bara i slutet eller en gång per dag), valfritt mål ("minst N gånger"), tema (Rymd / Jul).
- Spelet får en kod på 6 tecken utan förväxlingsbara tecken (t.ex. `RYMD7K`) och en länk `https://missions.tootit.se/g/RYMD7K`.
- **Bjud in**: dela länk via Web Share API (öppnar SMS, WhatsApp m.m. i mobilen), en `sms:`-länk med färdig text, en QR-kod som genereras i webbläsaren, och "Kopiera länk".
- Spelledaren får en separat **spelledarnyckel** (hemlig länk) för att styra spelet. Den ger inte tillgång till någons uppdrag.

### 3.2 Gå med och avatar
- Öppna länken eller skriv in koden, välj namn, välj figur (färg, hatt/accessoar, valfri emoji) och skapa en 4-siffrig PIN.
- Servern sätter en långlivad cookie (1 år) så att telefonen kommer ihåg deltagaren. Deltagaren får också en personlig länk att spara.
- Byter man telefon: spelkod + namn + PIN.
- Spelledaren går med som vanlig deltagare om hen vill spela.

### 3.3 Uppdragsbank
- **1 200 uppdrag: 400 per nivå** (**Lätt** som passar barn, **Medel**, **Svår**), jämnt fördelade på kategorierna **Säga något** och **Göra något** (200 + 200 per nivå).
- Lagras som en versionerad seed-fil (`missions/bank.sv.yaml`) som läses in vid migrering. Varje uppdrag har id, text, kategori och nivå.
- Svårighetsgrad på spelet styr urvalet: Lätt = bara lätta, Medel = lätta + medel, Svår = medel + svåra.
- Spelledaren kan välja bort uppdrag och lägga till egna. **Egna uppdrag som spelledaren skrivit delas aldrig ut till spelledaren själv**, annars kan hen räkna ut något.
- Banken skrivs i ett eget steg (fas 2 nedan): Claude tar fram ett utkast som Claes granskar.

### 3.4 Hemlig utdelning
- Servern slumpar ett unikt uppdrag per deltagare med kryptografisk slump (`crypto/rand`).
- Deltagaren ser sitt uppdrag bakom en stor "Tryck för att visa"-knapp, som döljs igen efter några sekunder eller vid tryck.
- Spelledaren ser bara status ("5 av 6 har tittat på sitt uppdrag"), aldrig innehållet.

### 3.5 Under spelveckan
- Knapp "Jag gjorde det!" med valfri kort anteckning. Loggen är privat för deltagaren fram till avslöjandet.
- Startsidan: nedräkning till gissningen, gruppens totala antal utföranden, och för deltagaren själv en förloppsmätare mot målet.

### 3.6 Gissning
- **Man får gissa en gång per deltagare, när som helst** från att uppdragen delats ut till att sista gissningen låses. När man skickar in en gissning **låses den** och går inte att ändra.
- **Man får inte veta om man hade rätt förrän vid avslöjandet.** Under spelet visar appen bara "Gissning inlämnad".
- **Bara fritext.** Man skriver med egna ord vad man tror att personen har för uppdrag. Det finns ingen lista att välja ur, så inga uppdrag behöver skickas till någon för att gissa.
- En sen deltagare får ett uppdrag direkt och går att gissa på från att hen gått med.
- **Bedömning**: bara spelledaren bedömer, och först när gissningen har stängts (fasen Bedömning). Spelledarens egna gissningar är då redan låsta. Spelledaren ser uppdraget och alla gissningar på en deltagare i taget och trycker Rätt eller Fel.
- Tidpunkten för varje gissning sparas (används vid lika poäng).

### 3.7 Avslöjande och poäng
- Spelledaren visar avslöjandet på en surfplatta eller dator. Ett kort i taget: trumvirvel, sedan "Kalle hade uppdraget ...!", vilka som gissade rätt, och Kalles logg.
- Efter bedömningen ser alla allas gissningar, om de var rätt eller fel, och när de skickades.
- Poäng:
  - **Rätt gissning på en person**: den som först gissade rätt på personen får **3 poäng**, den andra **2 poäng**, alla senare **1 poäng**. Ordningen avgörs av när gissningen *skickades*, inte när spelledaren bedömde den.
  - **Först i hela spelet**: den allra första rätta gissningen i spelet ger **3 bonuspoäng**.
  - **Smygbonus**: **3 poäng** om ingen gissade rätt på ens eget uppdrag.
  - **Lika poäng**: vinnaren är den vars första rätta gissning skickades tidigast.
- Topplista med vinnare och konfetti.

---

## 4. Säkerhet och hemlighållning

Det viktigaste kravet: **ett uppdrag skickas aldrig till en annan deltagares webbläsare före avslöjandet.**

- **Identitet utan konton**
  - Varje deltagare får en slumpad token (256 bitar) som sparas i en `HttpOnly; Secure; SameSite=Lax`-cookie. I databasen lagras bara en SHA-256-hash av token.
  - PIN lagras med argon2id. Inloggning med PIN är hastighetsbegränsad per spel och IP (t.ex. 5 försök per 15 minuter).
  - Spelledarnyckeln är en egen token med eget hashat värde. Den är skild från spelledarens deltagartoken.
- **Ingen läcka via API:t**
  - Uppdragstexter returneras bara av `GET /api/me/mission` (egen token) och, efter avslöjandet, av avslöjande-endpointen.
  - Alla svar byggs från separata DTO-typer per vy, aldrig från databasmodellen direkt. Tester kontrollerar att inga andra endpoints innehåller uppdragstext före fasen `AVSLÖJANDE`.
  - Spelledarens endpoints har inga uppdragstexter för utdelade uppdrag.
  - Gissningar är bara fritext, så inga andras uppdrag behöver skickas ut under spelet. Gissningar syns bara för den som skrev dem fram till avslöjandet; spelledaren ser dem först i fasen Bedömning.
- **Webbsäkerhet**: strikt Content-Security-Policy (inga externa skript), inga tredjepartsanrop, CSRF-skydd via SameSite + `Origin`-kontroll, storleksgränser på inmatning, all text escapad av React.
- **Container**: icke-root, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges`, inget skal, healthcheck via `fsm healthcheck`-subkommando i samma binär.
- **Databas**: egen Postgres-användare med bara de rättigheter appen behöver, TLS mellan app och databas om de ligger på olika värdar, nattlig `pg_dump` på Proxmox.

---

## 5. Datamodell (Postgres)

```
games            id, code (unik), name, starts_at, ends_at, difficulty, goal_count,
                 theme, phase, host_key_hash, created_at
players          id, game_id, name, avatar (jsonb), pin_hash, token_hash, is_host, created_at
missions         id, game_id (NULL = banken), text, category (say|do), level (easy|medium|hard),
                 author_player_id (NULL för banken)
game_excluded    game_id, mission_id
assignments      player_id (PK), mission_id, seen_at
mission_logs     id, player_id, note, done_at
guesses          guesser_id, target_id, free_text,
                 judged_correct (NULL), created_at, judged_at
reveal_state     game_id, current_index, revealed_player_ids
```

Unika index: `assignments(mission_id)` inom ett spel (via spel-id i nyckeln), `guesses(guesser_id, target_id)` (en låst gissning per par).

---

## 6. API (utkast)

| Metod | Sökväg | Vem |
|---|---|---|
| POST | `/api/games` | vem som helst, skapar spel, returnerar spelledarnyckel |
| GET | `/api/games/{code}` | publik info: namn, fas, datum, deltagare (namn + avatar) |
| POST | `/api/games/{code}/players` | gå med |
| POST | `/api/games/{code}/login` | spelkod + namn + PIN |
| GET | `/api/me` / `/api/me/mission` | deltagaren |
| POST | `/api/me/logs` | deltagaren loggar |
| GET | `/api/games/{code}/stats` | antal utföranden totalt, nedräkning |
| GET/POST | `/api/games/{code}/guesses` | deltagaren: egna gissningar (utan facit) / lämna in en låst gissning |
| GET/POST | `/api/host/{code}/judging` | spelledarnyckel, bara i fasen Bedömning: gissningar per deltagare, sätta Rätt/Fel |
| POST | `/api/host/{code}/start`, `/open-guessing`, `/close-guessing`, `/reveal/next` | spelledarnyckel |
| GET/POST | `/api/host/{code}/missions` | spelledarnyckel: välja bort, lägga till egna |
| GET | `/api/games/{code}/events` | SSE: fasbyten och avslöjande |
| GET | `/api/games/{code}/reveal` | alla, först i fas AVSLÖJANDE |

---

## 7. Design

Ett **eget** rymdtema i den sociala deduktionsgenrens anda, inte en kopia av något befintligt spel:

- **Figurer**: egna runda "rymdkadetter" ritade som SVG, där deltagaren väljer färg, hatt (tomteluva i jultemat) och en emoji på bröstet.
- **Miljö**: mörkblå stjärnhimmel, en "Uppdragskontroll" som startsida, gissningsfasen kallas "Krismötet".
- **Barnvänligt**: knappar minst 56 px höga, stor och tydlig text, få val per skärm, ikoner bredvid all text, hög kontrast.
- **Jultema**: snöfall, tomteluvor, guld och rött i stället för neon.
- **Avslöjandet** har en egen storskärmslayout för surfplatta och dator.
- Installeras som PWA (hemskärmsikon) så att det känns som en app.

En klickbar prototyp av huvudskärmarna tas fram först i fas 1 så att Claes kan godkänna stilen innan allt byggs.

---

## 8. Leveransfaser

Varje fas blir ett antal GitHub-issues och mergas som egna PR:er. Alla faser byggs innan spelet används (ingen nedskalad första version).

| Fas | Innehåll | Klart när |
|---|---|---|
| **0. Grund** | Go-modul, React/Vite, `go:embed`, migreringar, Dockerfile (distroless), `docker-compose.yml` med Postgres för utveckling, GitHub Actions | `docker compose up` visar en startsida och CI är grön |
| **1. Skapa och gå med** | Designprototyp, skapa spel, spelkod, inbjudan (dela/SMS/QR), gå med, avatar, PIN, cookie | Två telefoner kan vara med i samma lobby |
| **2. Uppdragsbank** | 1 200 uppdrag (400 per nivå, hälften Säga, hälften Göra) i seed-fil, filtrering på nivå, välja bort, egna uppdrag | Claes har godkänt banken |
| **3. Utdelning** | Slumpad unik utdelning, "Tryck för att visa", läcktester | Ingen endpoint läcker andras uppdrag (testat) |
| **4. Spelveckan** | Logga utförande, startsida med nedräkning och total, mål, automatisk fasövergång | Ett spel kan köras en vecka |
| **5. Gissning** | Fritextgissning när som helst med låsning, sena deltagare, tidig avslutning när alla gissat, spelledarens bedömning | Alla kan gissa på alla |
| **6. Avslöjande** | SSE, storskärmsvy, animationer, poäng med tidsavgörande, visning av allas gissningar och tider, topplista, konfetti | Ett helt spel spelat från början till slut |
| **7. Finputs** | Jultema, PWA, tillgänglighet, laddningstider | Testat med ett barn och en vuxen |
| **8. Drift** | Image på `ghcr.io`, compose-fil för Proxmox, Caddy med TLS för `missions.tootit.se`, backup | Spelet körs i Claes Proxmox |

---

## 9. Beslut (Claes, 2026-12-16)

1. ~~Gissningsläge väljs när spelet skapas.~~ Ersatt: man gissar en gång per deltagare, när som helst, och gissningen låses. Resultatet visas först vid avslöjandet.
2. Inga falska uppdrag.
3. Tre svårighetsnivåer, 1 200 uppdrag (400 per nivå).
4. Spelet nås från internet på `https://missions.tootit.se`.
5. Spelledaren spelar med och ser inga gissningar förrän gissningen stängts.
6. 3–10 deltagare per spel.
7. Man kan gå med efter att spelet startat.
8. Hela planen byggs direkt, ingen nedskalad första version. Bygget startar när Claes säger till.
9. Bara fritextgissningar, ingen lista och inga lockbeten. Bara spelledaren bedömer, i slutet. Efter det ser alla allas gissningar och tider.
10. Poäng: 3/2/1 per rätt gissning efter ordning (skickad tid), 3 bonus för första rätta gissningen i spelet, 3 smygbonus om ingen gissade ens eget uppdrag, lika poäng avgörs av tidigaste rätta gissning. (Ersätter Q21, bekräftat av Claes 2026-12-16.)
11. Den som inte hunnit gissa får inga poäng för det. Har alla gissat på alla före slutdatum avslutas gissningen tidigare.
12. Ett barn ska också kunna vara spelledare, så spelledarvyn hålls lika enkel som resten.
