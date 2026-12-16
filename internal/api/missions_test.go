package api

// Tester för ström E: uppdrag, utdelning, logg och statistik.
// Handlers anropas direkt med WithGame/WithPlayer i context, så testerna inte
// beror på inloggningen (ström D).

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

type eRecBroker struct {
	mu     sync.Mutex
	events []string
}

func (b *eRecBroker) Publish(_ uuid.UUID, event string, data any) {
	j, _ := json.Marshal(data)
	b.mu.Lock()
	defer b.mu.Unlock()
	b.events = append(b.events, event+" "+string(j))
}

type eFixture struct {
	t      *testing.T
	pool   *pgxpool.Pool
	api    *API
	broker *eRecBroker
	code   string
}

func newEFixture(t *testing.T, difficulty string) *eFixture {
	t.Helper()
	pool := testdb.New(t)
	b := &eRecBroker{}
	a := &API{DB: pool, Q: sqlc.New(pool), Events: b, Now: time.Now}
	f := &eFixture{t: t, pool: pool, api: a, broker: b, code: "ABCDEF"}
	_, err := pool.Exec(context.Background(), `INSERT INTO games (code, name, starts_at, ends_at, difficulty, host_key_hash, goal_count)
		VALUES ($1, 'Test', now(), now() + interval '7 days', $2, $3, 5)`, f.code, difficulty, eRandBytes())
	if err != nil {
		t.Fatal(err)
	}
	return f
}

func eRandBytes() []byte {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return b
}

func (f *eFixture) game() sqlc.Game {
	g, err := f.api.Q.GetGameByCode(context.Background(), f.code)
	if err != nil {
		f.t.Fatal(err)
	}
	return g
}

func (f *eFixture) bank(level string, n int) []string {
	var texts []string
	for i := 0; i < n; i++ {
		text := fmt.Sprintf("Hemligt bankuppdrag %s nummer %02d", level, i)
		_, err := f.pool.Exec(context.Background(),
			`INSERT INTO missions (id, text, category, level) VALUES ($1, $2, 'say', $3)`,
			fmt.Sprintf("%s-%03d", level, i), text, level)
		if err != nil {
			f.t.Fatal(err)
		}
		texts = append(texts, text)
	}
	return texts
}

func (f *eFixture) player(name string, host bool) sqlc.Player {
	var id uuid.UUID
	err := f.pool.QueryRow(context.Background(),
		`INSERT INTO players (game_id, name, pin_hash, token_hash, is_host) VALUES ($1, $2, 'x', $3, $4) RETURNING id`,
		f.game().ID, name, eRandBytes(), host).Scan(&id)
	if err != nil {
		f.t.Fatal(err)
	}
	ps, err := f.api.Q.ListPlayers(context.Background(), f.game().ID)
	if err != nil {
		f.t.Fatal(err)
	}
	for _, p := range ps {
		if p.ID == id {
			return p
		}
	}
	f.t.Fatal("deltagaren hittades inte")
	return sqlc.Player{}
}

// call kör en handler som deltagaren p (nil = utan inloggning, t.ex. spelledaren).
func (f *eFixture) call(h http.HandlerFunc, method, body string, p *sqlc.Player, pathValues ...string) *httptest.ResponseRecorder {
	var rd *bytes.Reader
	if body != "" {
		rd = bytes.NewReader([]byte(body))
	} else {
		rd = bytes.NewReader(nil)
	}
	r := httptest.NewRequest(method, "/", rd)
	for i := 0; i+1 < len(pathValues); i += 2 {
		r.SetPathValue(pathValues[i], pathValues[i+1])
	}
	ctx := WithGame(r.Context(), f.game())
	if p != nil {
		ctx = WithPlayer(ctx, *p)
	}
	w := httptest.NewRecorder()
	h(w, r.WithContext(ctx))
	return w
}

func (f *eFixture) mustStatus(w *httptest.ResponseRecorder, want int) {
	f.t.Helper()
	if w.Code != want {
		f.t.Fatalf("status %d, vill ha %d: %s", w.Code, want, w.Body.String())
	}
}

func TestMissionLeakNoOtherPlayersMissionBeforeReveal(t *testing.T) {
	f := newEFixture(t, "easy")
	f.bank("easy", 6)
	f.mustStatus(f.call(f.api.addCustomMission, "POST",
		`{"text":"Hemligt eget uppdrag från spelledaren","category":"do","level":"easy"}`, nil), http.StatusCreated)

	players := []sqlc.Player{f.player("Spelledare", true), f.player("Alva", false), f.player("Bo", false), f.player("Cia", false)}

	// Lobby: inga uppdrag alls.
	for _, p := range players {
		w := f.call(f.api.getMyMission, "GET", "", &p)
		f.mustStatus(w, http.StatusConflict)
	}

	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusNoContent)

	own := map[uuid.UUID]string{}
	for _, p := range players {
		w := f.call(f.api.getMyMission, "GET", "", &p)
		f.mustStatus(w, http.StatusOK)
		var m MissionDTO
		if err := json.Unmarshal(w.Body.Bytes(), &m); err != nil {
			t.Fatal(err)
		}
		own[p.ID] = m.Text
	}
	if own[players[0].ID] == "Hemligt eget uppdrag från spelledaren" {
		t.Fatal("spelledaren fick sitt eget uppdrag")
	}

	// Allt varje deltagare kan få från ström E:s endpoints (och SSE) under spelet.
	for _, p := range players {
		bodies := map[string]string{}
		bodies["mission"] = f.call(f.api.getMyMission, "GET", "", &p).Body.String()
		bodies["seen"] = f.call(f.api.markMissionSeen, "POST", "", &p).Body.String()
		bodies["addLog"] = f.call(f.api.addLog, "POST", `{"note":"Gjorde det vid middagen"}`, &p).Body.String()
		bodies["logs"] = f.call(f.api.listMyLogs, "GET", "", &p).Body.String()
		bodies["stats"] = f.call(f.api.getStats, "GET", "", &p).Body.String()
		bodies["statsAnon"] = f.call(f.api.getStats, "GET", "", nil).Body.String()
		for name, body := range bodies {
			for other, text := range own {
				if other == p.ID {
					continue
				}
				if strings.Contains(body, text) {
					t.Errorf("%s: %s innehåller en annan deltagares uppdrag", p.Name, name)
				}
			}
		}
	}
	f.broker.mu.Lock()
	defer f.broker.mu.Unlock()
	for _, e := range f.broker.events {
		for _, text := range own {
			if strings.Contains(e, text) {
				t.Errorf("SSE-händelse innehåller uppdragstext: %s", e)
			}
		}
	}

	// Spelledarens uppdragslista säger aldrig vem som har vad.
	body := f.call(f.api.listHostMissions, "GET", "", nil).Body.String()
	for _, p := range players {
		if strings.Contains(body, p.ID.String()) || strings.Contains(body, p.Name) {
			t.Errorf("spelledarens uppdragslista nämner %s", p.Name)
		}
	}
	if strings.Contains(body, "assign") || strings.Contains(body, "seen") {
		t.Error("spelledarens uppdragslista har fält om utdelning")
	}
}

func TestGetMyMissionAssignsLatePlayer(t *testing.T) {
	f := newEFixture(t, "medium")
	f.bank("easy", 2)
	f.bank("medium", 2)
	f.player("A", true)
	f.player("B", false)
	f.player("C", false)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusNoContent)

	late := f.player("Sen", false)
	f.mustStatus(f.call(f.api.getMyMission, "GET", "", &late), http.StatusOK)
	f.mustStatus(f.call(f.api.markMissionSeen, "POST", "", &late), http.StatusNoContent)

	// Banken är slut.
	later := f.player("Senare", false)
	f.mustStatus(f.call(f.api.getMyMission, "GET", "", &later), http.StatusConflict)
	f.mustStatus(f.call(f.api.markMissionSeen, "POST", "", &later), http.StatusConflict)
}

func TestMissionEndpointsRequireLogin(t *testing.T) {
	f := newEFixture(t, "easy")
	for name, h := range map[string]http.HandlerFunc{
		"getMyMission": f.api.getMyMission, "markMissionSeen": f.api.markMissionSeen,
		"listMyLogs": f.api.listMyLogs, "addLog": f.api.addLog,
	} {
		if w := f.call(h, "POST", `{}`, nil); w.Code != http.StatusUnauthorized {
			t.Errorf("%s utan inloggning: %d", name, w.Code)
		}
	}
	// Deltagare i ett annat spel räknas inte.
	other := sqlc.Player{ID: uuid.New(), GameID: uuid.New()}
	if w := f.call(f.api.getMyMission, "GET", "", &other); w.Code != http.StatusUnauthorized {
		t.Errorf("deltagare i annat spel: %d", w.Code)
	}
}

func TestStartGameErrors(t *testing.T) {
	f := newEFixture(t, "easy")
	f.bank("easy", 3)
	f.player("A", true)
	f.player("B", false)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusConflict) // för få
	f.player("C", false)
	f.player("D", false)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusConflict) // för få uppdrag
	if f.game().Phase != sqlc.GamePhaseLobby {
		t.Fatal("misslyckad start bytte fas")
	}
	_, _ = f.pool.Exec(context.Background(), `INSERT INTO missions (id, text, category, level) VALUES ('easy-x', 'Ett till', 'do', 'easy')`)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusNoContent)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusConflict) // redan startat

	f.broker.mu.Lock()
	defer f.broker.mu.Unlock()
	if len(f.broker.events) != 1 || f.broker.events[0] != `phase {"phase":"active"}` {
		t.Errorf("händelser = %v", f.broker.events)
	}
}

func TestHostMissionList(t *testing.T) {
	f := newEFixture(t, "hard")
	f.bank("easy", 2)
	f.bank("medium", 2)
	f.bank("hard", 2)

	list := func() []HostMissionDTO {
		w := f.call(f.api.listHostMissions, "GET", "", nil)
		f.mustStatus(w, http.StatusOK)
		var out []HostMissionDTO
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	if got := list(); len(got) != 4 {
		t.Fatalf("svårt spel ska visa medel + svåra, fick %d", len(got))
	}

	// Egna uppdrag: validering och skapande.
	for _, bad := range []string{
		`{"text":"ab","category":"do","level":"easy"}`,
		`{"text":"Hoppa jämfota","category":"sing","level":"easy"}`,
		`{"text":"Hoppa jämfota","category":"do","level":"extreme"}`,
		`{"text":"Hoppa jämfota","category":"do","level":"easy","extra":1}`,
		`{"text":"` + strings.Repeat("å", 201) + `","category":"do","level":"easy"}`,
	} {
		f.mustStatus(f.call(f.api.addCustomMission, "POST", bad, nil), http.StatusBadRequest)
	}
	w := f.call(f.api.addCustomMission, "POST", `{"text":"  Hoppa jämfota  ","category":"do","level":"easy"}`, nil)
	f.mustStatus(w, http.StatusCreated)
	var created HostMissionDTO
	_ = json.Unmarshal(w.Body.Bytes(), &created)
	if !created.Custom || created.Text != "Hoppa jämfota" || !strings.HasPrefix(created.ID, "egen-") {
		t.Fatalf("skapat = %+v", created)
	}

	// Välja bort och ta tillbaka.
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":true}`, nil, "missionId", "hard-000"), http.StatusNoContent)
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":true}`, nil, "missionId", "hard-000"), http.StatusNoContent)
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{}`, nil, "missionId", "hard-000"), http.StatusBadRequest)
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":true}`, nil, "missionId", "finns-inte"), http.StatusNotFound)
	got := list()
	if len(got) != 5 || !got[0].Custom {
		t.Fatalf("lista = %+v", got)
	}
	excluded := 0
	for _, m := range got {
		if m.Excluded {
			excluded++
			if m.ID != "hard-000" {
				t.Errorf("fel uppdrag bortvalt: %s", m.ID)
			}
		}
	}
	if excluded != 1 {
		t.Fatalf("%d bortvalda", excluded)
	}
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":false}`, nil, "missionId", "hard-000"), http.StatusNoContent)

	// Ta bort eget, men inte bankens.
	f.mustStatus(f.call(f.api.deleteCustomMission, "DELETE", "", nil, "missionId", "hard-000"), http.StatusNotFound)
	f.mustStatus(f.call(f.api.deleteCustomMission, "DELETE", "", nil, "missionId", created.ID), http.StatusNoContent)
	if got := list(); len(got) != 4 || got[0].Excluded {
		t.Fatalf("efter borttagning: %+v", got)
	}

	// Efter start går inget att ändra.
	_, _ = f.pool.Exec(context.Background(), `UPDATE games SET phase = 'active'`)
	f.mustStatus(f.call(f.api.addCustomMission, "POST", `{"text":"Hoppa jämfota","category":"do","level":"easy"}`, nil), http.StatusConflict)
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":true}`, nil, "missionId", "hard-000"), http.StatusConflict)
	f.mustStatus(f.call(f.api.deleteCustomMission, "DELETE", "", nil, "missionId", "hard-001"), http.StatusConflict)
}

func TestCustomMissionOfOtherGameIsInvisible(t *testing.T) {
	f := newEFixture(t, "easy")
	_, err := f.pool.Exec(context.Background(), `
		WITH g AS (INSERT INTO games (code, name, starts_at, ends_at, difficulty, host_key_hash)
		           VALUES ('ZZZZZZ', 'Annat', now(), now() + interval '1 day', 'easy', $1) RETURNING id)
		INSERT INTO missions (id, game_id, text, category, level) SELECT 'egen-annat', id, 'Annat spels uppdrag', 'do', 'easy' FROM g`, eRandBytes())
	if err != nil {
		t.Fatal(err)
	}
	if body := f.call(f.api.listHostMissions, "GET", "", nil).Body.String(); strings.Contains(body, "egen-annat") {
		t.Fatal("annat spels egna uppdrag syns")
	}
	f.mustStatus(f.call(f.api.setMissionExcluded, "PATCH", `{"excluded":true}`, nil, "missionId", "egen-annat"), http.StatusNotFound)
	f.mustStatus(f.call(f.api.deleteCustomMission, "DELETE", "", nil, "missionId", "egen-annat"), http.StatusNotFound)
}

func TestLogsAndStats(t *testing.T) {
	f := newEFixture(t, "easy")
	f.bank("easy", 5)
	a, b, c := f.player("A", true), f.player("B", false), f.player("C", false)

	// Logga går bara när spelet är aktivt.
	f.mustStatus(f.call(f.api.addLog, "POST", `{"note":""}`, &a), http.StatusConflict)
	f.mustStatus(f.call(f.api.startGame, "POST", "", nil), http.StatusNoContent)

	f.mustStatus(f.call(f.api.addLog, "POST", `{"note":"`+strings.Repeat("x", 201)+`"}`, &a), http.StatusBadRequest)
	f.mustStatus(f.call(f.api.addLog, "POST", `{"note":"Första"}`, &a), http.StatusCreated)
	f.mustStatus(f.call(f.api.addLog, "POST", `{}`, &a), http.StatusCreated)
	w := f.call(f.api.addLog, "POST", `{"note":"  Vid frukost "}`, &b)
	f.mustStatus(w, http.StatusCreated)
	var entry LogEntryDTO
	_ = json.Unmarshal(w.Body.Bytes(), &entry)
	if entry.Note != "Vid frukost" || entry.ID == 0 || entry.DoneAt.IsZero() {
		t.Fatalf("logg = %+v", entry)
	}

	// Loggen är privat.
	var logsA, logsC []LogEntryDTO
	_ = json.Unmarshal(f.call(f.api.listMyLogs, "GET", "", &a).Body.Bytes(), &logsA)
	_ = json.Unmarshal(f.call(f.api.listMyLogs, "GET", "", &c).Body.Bytes(), &logsC)
	if len(logsA) != 2 || logsA[0].Note != "Första" || len(logsC) != 0 {
		t.Fatalf("A = %+v, C = %+v", logsA, logsC)
	}
	if body := f.call(f.api.listMyLogs, "GET", "", &c).Body.String(); strings.TrimSpace(body) != "[]" {
		t.Fatalf("tom logg ska vara [], fick %s", body)
	}

	var s StatsDTO
	_ = json.Unmarshal(f.call(f.api.getStats, "GET", "", &a).Body.Bytes(), &s)
	if s.TotalLogs != 3 || s.PlayerCount != 3 || s.MyLogs == nil || *s.MyLogs != 2 ||
		s.GoalCount == nil || *s.GoalCount != 5 || s.Phase != "active" {
		t.Fatalf("stats A = %+v", s)
	}
	var anon StatsDTO
	_ = json.Unmarshal(f.call(f.api.getStats, "GET", "", nil).Body.Bytes(), &anon)
	if anon.MyLogs != nil || anon.TotalLogs != 3 {
		t.Fatalf("stats utan inloggning = %+v", anon)
	}

	// Varje loggning skickar gruppens siffror, utan egna.
	f.broker.mu.Lock()
	defer f.broker.mu.Unlock()
	n := 0
	for _, e := range f.broker.events {
		if strings.HasPrefix(e, "stats ") {
			n++
			if !strings.Contains(e, `"myLogs":null`) {
				t.Errorf("SSE stats med egna siffror: %s", e)
			}
		}
	}
	if n != 3 {
		t.Fatalf("%d stats-händelser, vill ha 3", n)
	}
}
