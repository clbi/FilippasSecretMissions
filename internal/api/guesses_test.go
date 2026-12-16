package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/config"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

// guessBroker sparar publicerade händelser.
type guessBroker struct{ events []string }

func (b *guessBroker) Publish(_ uuid.UUID, event string, data any) {
	j, _ := json.Marshal(data)
	b.events = append(b.events, event+" "+string(j))
}

type guessFixture struct {
	t       *testing.T
	api     *API
	events  *guessBroker
	gameID  uuid.UUID
	code    string
	players []sqlc.Player
	// missionText[i] är uppdraget för players[i].
	missionText []string
	now         time.Time
}

var guessCodeChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// newGuessFixture skapar ett aktivt spel med n deltagare som alla fått ett uppdrag.
func newGuessFixture(t *testing.T, n int) *guessFixture {
	t.Helper()
	pool := testdb.New(t)
	return seedGuessFixture(t, pool, n)
}

func seedGuessFixture(t *testing.T, pool *pgxpool.Pool, n int) *guessFixture {
	t.Helper()
	ctx := context.Background()
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	ev := &guessBroker{}
	a := New(pool, config.Config{})
	a.Events = ev
	a.Now = func() time.Time { return now }

	b := []byte(uuid.NewString())
	code := ""
	for i := 0; i < 6; i++ {
		code += string(guessCodeChars[int(b[i])%len(guessCodeChars)])
	}
	f := &guessFixture{t: t, api: a, events: ev, code: code, now: now}
	err := pool.QueryRow(ctx, `INSERT INTO games (code, name, starts_at, ends_at, difficulty, phase, host_key_hash)
		VALUES ($1, 'Testspel', $2, $3, 'easy', 'active', $4) RETURNING id`,
		code, now.Add(-24*time.Hour), now.Add(24*time.Hour), []byte(uuid.NewString())).Scan(&f.gameID)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < n; i++ {
		var p sqlc.Player
		err := pool.QueryRow(ctx, `INSERT INTO players (game_id, name, avatar, pin_hash, token_hash, is_host, joined_at)
			VALUES ($1, $2, '{"color":"red","emoji":"🚀"}', 'x', $3, $4, $5) RETURNING id`,
			f.gameID, fmt.Sprintf("Deltagare%d", i), []byte(uuid.NewString()), i == 0, now.Add(time.Duration(i)*time.Second)).Scan(&p.ID)
		if err != nil {
			t.Fatal(err)
		}
		mid := "test-" + uuid.NewString()
		text := fmt.Sprintf("HEMLIGT-UPPDRAG-%d-%s", i, mid[5:13])
		if _, err := pool.Exec(ctx, `INSERT INTO missions (id, game_id, text, category, level) VALUES ($1, $2, $3, 'say', 'easy')`,
			mid, f.gameID, text); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO assignments (player_id, game_id, mission_id) VALUES ($1, $2, $3)`,
			p.ID, f.gameID, mid); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO mission_logs (player_id, note, done_at) VALUES ($1, $2, $3)`,
			p.ID, fmt.Sprintf("logg %d", i), now.Add(-time.Hour)); err != nil {
			t.Fatal(err)
		}
		full, err := a.Q.GetPlayerInGame(ctx, sqlc.GetPlayerInGameParams{ID: p.ID, GameID: f.gameID})
		if err != nil {
			t.Fatal(err)
		}
		f.players = append(f.players, full)
		f.missionText = append(f.missionText, text)
	}
	return f
}

func (f *guessFixture) game() sqlc.Game {
	f.t.Helper()
	g, err := f.api.Q.GetGameByCode(context.Background(), f.code)
	if err != nil {
		f.t.Fatal(err)
	}
	return g
}

func (f *guessFixture) setPhase(p sqlc.GamePhase) {
	f.t.Helper()
	if _, err := f.api.DB.Exec(context.Background(), "UPDATE games SET phase = $2 WHERE id = $1", f.gameID, p); err != nil {
		f.t.Fatal(err)
	}
}

// call anropar en handler som withGame/withPlayer/withHost skulle ha gjort.
// player < 0 betyder ingen inloggad deltagare (spelledaren eller publik).
func (f *guessFixture) call(h http.HandlerFunc, method string, player int, body any, pathValues ...string) *httptest.ResponseRecorder {
	f.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	r := httptest.NewRequest(method, "/", &buf)
	for i := 0; i+1 < len(pathValues); i += 2 {
		r.SetPathValue(pathValues[i], pathValues[i+1])
	}
	ctx := WithGame(r.Context(), f.game())
	if player >= 0 {
		ctx = WithPlayer(ctx, f.players[player])
	}
	w := httptest.NewRecorder()
	h(w, r.WithContext(ctx))
	return w
}

// guess låter deltagare i gissa på deltagare j.
func (f *guessFixture) guess(i, j int, text string) *httptest.ResponseRecorder {
	f.t.Helper()
	return f.call(f.api.submitGuess, "POST", i, map[string]any{"targetId": f.players[j].ID, "text": text})
}

// assertNoMissionText kontrollerar att svaret inte innehåller något uppdrag (ADR 0003).
func (f *guessFixture) assertNoMissionText(w *httptest.ResponseRecorder, except ...int) {
	f.t.Helper()
	body := w.Body.String()
	allowed := map[int]bool{}
	for _, e := range except {
		allowed[e] = true
	}
	for i, m := range f.missionText {
		if !allowed[i] && strings.Contains(body, m) {
			f.t.Errorf("svaret läcker uppdraget för deltagare %d: %s", i, body)
		}
	}
}

func wantGuessStatus(t *testing.T, w *httptest.ResponseRecorder, status int) {
	t.Helper()
	if w.Code != status {
		t.Fatalf("status %d, vill ha %d: %s", w.Code, status, w.Body.String())
	}
}

func TestSubmitGuessLocksAndHidesResult(t *testing.T) {
	f := newGuessFixture(t, 3)

	w := f.guess(1, 2, "  Säga ordet banan  ")
	wantGuessStatus(t, w, http.StatusCreated)
	f.assertNoMissionText(w)
	var got MyGuessDTO
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Text != "Säga ordet banan" || got.TargetID != f.players[2].ID || !got.CreatedAt.Equal(f.now) {
		t.Errorf("oväntad gissning: %+v", got)
	}

	// Låst: en andra gissning på samma person nekas.
	wantGuessStatus(t, f.guess(1, 2, "Något annat"), http.StatusConflict)

	// Egna gissningar: bara mina, utan facit och utan uppdragstext.
	f.guess(2, 1, "Hoppa")
	w = f.call(f.api.listMyGuesses, "GET", 1, nil)
	wantGuessStatus(t, w, http.StatusOK)
	f.assertNoMissionText(w)
	if strings.Contains(w.Body.String(), "correct") || strings.Contains(w.Body.String(), "Hoppa") {
		t.Errorf("listan visar facit eller andras gissningar: %s", w.Body.String())
	}
	var mine []MyGuessDTO
	_ = json.Unmarshal(w.Body.Bytes(), &mine)
	if len(mine) != 1 || mine[0].Text != "Säga ordet banan" {
		t.Errorf("oväntade egna gissningar: %+v", mine)
	}
}

func TestSubmitGuessValidation(t *testing.T) {
	f := newGuessFixture(t, 3)
	wantGuessStatus(t, f.guess(0, 0, "mig själv"), http.StatusBadRequest)
	wantGuessStatus(t, f.guess(0, 1, "   "), http.StatusBadRequest)
	wantGuessStatus(t, f.guess(0, 1, strings.Repeat("å", 301)), http.StatusBadRequest)
	w := f.call(f.api.submitGuess, "POST", 0, map[string]any{"targetId": uuid.New(), "text": "x"})
	wantGuessStatus(t, w, http.StatusNotFound)

	// Deltagare i ett annat spel går inte att gissa på.
	other := seedGuessFixture(t, f.api.DB, 3)
	w = f.call(f.api.submitGuess, "POST", 0, map[string]any{"targetId": other.players[1].ID, "text": "x"})
	wantGuessStatus(t, w, http.StatusNotFound)

	f.setPhase(sqlc.GamePhaseLobby)
	wantGuessStatus(t, f.guess(0, 1, "för tidigt"), http.StatusConflict)
}

func TestSubmitGuessAfterEndClosesGuessing(t *testing.T) {
	f := newGuessFixture(t, 3)
	f.api.Now = func() time.Time { return f.now.Add(48 * time.Hour) }
	w := f.guess(0, 1, "för sent")
	wantGuessStatus(t, w, http.StatusConflict)
	if f.game().Phase != sqlc.GamePhaseJudging {
		t.Errorf("fasen ska ha bytts till judging efter slutdatum")
	}
	if len(f.events.events) != 1 || f.events.events[0] != `phase {"phase":"judging"}` {
		t.Errorf("oväntade händelser: %v", f.events.events)
	}
}

func TestAllGuessedClosesGuessingEarly(t *testing.T) {
	f := newGuessFixture(t, 3)
	pairs := [][2]int{{0, 1}, {0, 2}, {1, 0}, {1, 2}, {2, 0}}
	for _, p := range pairs {
		wantGuessStatus(t, f.guess(p[0], p[1], "gissning"), http.StatusCreated)
	}
	if f.game().Phase != sqlc.GamePhaseActive {
		t.Fatal("fasen ska vara active tills alla gissat på alla")
	}
	wantGuessStatus(t, f.guess(2, 1, "sista"), http.StatusCreated)
	if f.game().Phase != sqlc.GamePhaseJudging {
		t.Errorf("när alla gissat på alla ska gissningen stängas")
	}
	if len(f.events.events) != 1 || f.events.events[0] != `phase {"phase":"judging"}` {
		t.Errorf("oväntade händelser: %v", f.events.events)
	}
}

func TestCloseGuessing(t *testing.T) {
	f := newGuessFixture(t, 3)
	wantGuessStatus(t, f.call(f.api.closeGuessing, "POST", -1, nil), http.StatusNoContent)
	if f.game().Phase != sqlc.GamePhaseJudging {
		t.Error("fasen ska vara judging")
	}
	wantGuessStatus(t, f.call(f.api.closeGuessing, "POST", -1, nil), http.StatusConflict)
	wantGuessStatus(t, f.guess(0, 1, "efter stängning"), http.StatusConflict)
}

func TestCloseExpiredGuessing(t *testing.T) {
	f := newGuessFixture(t, 3)
	if err := f.api.CloseExpiredGuessing(context.Background()); err != nil {
		t.Fatal(err)
	}
	if f.game().Phase != sqlc.GamePhaseActive {
		t.Fatal("spelet har inte nått slutdatum")
	}
	f.api.Now = func() time.Time { return f.now.Add(24 * time.Hour) }
	if err := f.api.CloseExpiredGuessing(context.Background()); err != nil {
		t.Fatal(err)
	}
	if f.game().Phase != sqlc.GamePhaseJudging {
		t.Error("spelet ska ha stängts vid slutdatum")
	}
}
