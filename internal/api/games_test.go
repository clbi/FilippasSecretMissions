package api

import (
	"bufio"
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestHostAuth(t *testing.T) {
	e := idNewEnv(t)
	host, cg := e.createGame()
	if r := host.do("GET", "/api/host/"+cg.Code, nil); r.status != 200 {
		t.Fatalf("spelledaren: %d %s", r.status, r.body)
	}
	_, cg2 := e.createGame()
	for _, key := range []string{"", "fel", cg2.HostKey} {
		c := e.client()
		c.hostKey = key
		if r := c.do("GET", "/api/host/"+cg.Code, nil); r.status != 401 {
			t.Errorf("nyckel %q gav %d", key, r.status)
		}
	}
	// En deltagarcookie räcker inte som spelledarnyckel.
	p := e.client()
	r := p.join(cg.Code, "Kalle", "1234")
	var s SessionResponseDTO
	r.decode(t, &s)
	p.hostKey = strings.SplitN(s.PersonalURL, "#", 2)[1]
	if r := p.do("GET", "/api/host/"+cg.Code, nil); r.status != 401 {
		t.Fatalf("deltagartoken som spelledarnyckel: %d", r.status)
	}
}

// Spelledarvyn och publik info får aldrig innehålla uppdragstext eller gissningar (ADR 0003).
func TestHostViewNeverLeaksMissionsOrGuesses(t *testing.T) {
	e := idNewEnv(t)
	host, cg := e.createGame()
	var ids []uuid.UUID
	for _, n := range []string{"Kalle", "Lisa", "Olle"} {
		r := e.client().join(cg.Code, n, "1234")
		var s SessionResponseDTO
		r.decode(t, &s)
		ids = append(ids, s.Me.Player.ID)
	}
	ctx := context.Background()
	db := e.api.DB
	var gameID uuid.UUID
	_ = db.QueryRow(ctx, "SELECT id FROM games WHERE code=$1", cg.Code).Scan(&gameID)
	const secret = "HEMLIGT-UPPDRAG-Säg ordet banan"
	const guess = "HEMLIG-GISSNING-han säger banan"
	mustExec(t, e, "INSERT INTO missions (id, text, category, level) VALUES ('t1', $1, 'say', 'easy'), ('t2', 'HEMLIGT-UPPDRAG-2 hoppa', 'do', 'easy')", secret)
	mustExec(t, e, "INSERT INTO missions (id, game_id, text, category, level) VALUES ('c1', $1, 'HEMLIGT-EGET-uppdrag', 'do', 'easy')", gameID)
	mustExec(t, e, "INSERT INTO game_excluded_missions (game_id, mission_id) VALUES ($1, 't2')", gameID)
	mustExec(t, e, "INSERT INTO assignments (player_id, game_id, mission_id, seen_at) VALUES ($1, $2, 't1', now())", ids[0], gameID)
	mustExec(t, e, "INSERT INTO assignments (player_id, game_id, mission_id) VALUES ($1, $2, 'c1')", ids[1], gameID)
	mustExec(t, e, "INSERT INTO guesses (game_id, guesser_id, target_id, text) VALUES ($1, $2, $3, $4)", gameID, ids[1], ids[0], guess)
	mustExec(t, e, "UPDATE games SET phase='active' WHERE id=$1", gameID)

	r := host.do("GET", "/api/host/"+cg.Code, nil)
	if r.status != 200 {
		t.Fatalf("spelledarvy: %d %s", r.status, r.body)
	}
	assertNoSecrets(t, "spelledarvy", string(r.body))
	var hv HostViewDTO
	r.decode(t, &hv)
	if hv.ExcludedCount != 1 || hv.CustomMissionCount != 1 || len(hv.Players) != 3 {
		t.Fatalf("spelledarvy %+v", hv)
	}
	if !hv.Players[0].HasSeenMission || hv.Players[1].HasSeenMission || hv.Players[1].GuessesMade != 1 || hv.Players[0].GuessesMade != 0 {
		t.Fatalf("status per deltagare %+v", hv.Players)
	}
	if hv.Game.Phase != "active" {
		t.Fatalf("fas %q", hv.Game.Phase)
	}

	r = host.do("PATCH", "/api/host/"+cg.Code, map[string]any{"name": "Nytt namn"})
	if r.status != 200 {
		t.Fatalf("ändra: %d %s", r.status, r.body)
	}
	assertNoSecrets(t, "ändra spel", string(r.body))

	r = e.client().do("GET", "/api/games/"+cg.Code, nil)
	assertNoSecrets(t, "publik info", string(r.body))
}

func assertNoSecrets(t *testing.T, what, body string) {
	t.Helper()
	for _, s := range []string{"HEMLIG", "banan", "hoppa"} {
		if strings.Contains(body, s) {
			t.Fatalf("%s läcker %q: %s", what, s, body)
		}
	}
}

func mustExec(t *testing.T, e *idEnv, sql string, args ...any) {
	t.Helper()
	if _, err := e.api.DB.Exec(context.Background(), sql, args...); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
}

func TestUpdateGame(t *testing.T) {
	e := idNewEnv(t)
	host, cg := e.createGame()
	newEnd := time.Now().Add(10 * 24 * time.Hour).UTC().Truncate(time.Second)
	r := host.do("PATCH", "/api/host/"+cg.Code, map[string]any{
		"name": "Påskjakten", "difficulty": "hard", "theme": "christmas", "goalCount": 3, "endsAt": newEnd,
	})
	var hv HostViewDTO
	r.decode(t, &hv)
	g := hv.Game
	if r.status != 200 || g.Name != "Påskjakten" || g.Difficulty != "hard" || g.Theme != "christmas" || g.GoalCount == nil || *g.GoalCount != 3 || !g.EndsAt.Equal(newEnd) {
		t.Fatalf("ändra: %d %s", r.status, r.body)
	}
	// null tar bort målet, ett utelämnat fält lämnas orört.
	r = host.do("PATCH", "/api/host/"+cg.Code, map[string]any{"goalCount": nil})
	r.decode(t, &hv)
	if hv.Game.GoalCount != nil || hv.Game.Name != "Påskjakten" {
		t.Fatalf("null-mål: %s", r.body)
	}
	for _, body := range []map[string]any{
		{"name": ""}, {"difficulty": "x"}, {"theme": "x"}, {"goalCount": 0}, {"goalCount": "tre"},
		{"endsAt": time.Now().Add(-time.Hour)}, {"okänt": 1},
	} {
		if r := host.do("PATCH", "/api/host/"+cg.Code, body); r.status != 400 {
			t.Errorf("%v gav %d", body, r.status)
		}
	}
	// Svårighetsgrad bara i lobby, inget alls efter active.
	mustExec(t, e, "UPDATE games SET phase='active' WHERE code=$1", cg.Code)
	if r := host.do("PATCH", "/api/host/"+cg.Code, map[string]any{"difficulty": "easy"}); r.status != http.StatusConflict {
		t.Fatalf("svårighetsgrad i active: %d", r.status)
	}
	if r := host.do("PATCH", "/api/host/"+cg.Code, map[string]any{"name": "Ok i active"}); r.status != 200 {
		t.Fatalf("namn i active: %d", r.status)
	}
	mustExec(t, e, "UPDATE games SET phase='judging' WHERE code=$1", cg.Code)
	if r := host.do("PATCH", "/api/host/"+cg.Code, map[string]any{"name": "Sent"}); r.status != http.StatusConflict {
		t.Fatalf("ändra i judging: %d", r.status)
	}
	// Deltagare utan nyckel får inte ändra.
	if r := e.client().do("PATCH", "/api/host/"+cg.Code, map[string]any{"name": "Hack"}); r.status != 401 {
		t.Fatalf("utan nyckel: %d", r.status)
	}
}

func TestEventsStream(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	req, _ := http.NewRequest("GET", e.srv.URL+"/api/games/"+cg.Code+"/events", nil)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	res, err := http.DefaultClient.Do(req.WithContext(ctx))
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	if !strings.HasPrefix(res.Header.Get("Content-Type"), "text/event-stream") {
		t.Fatalf("Content-Type %q", res.Header.Get("Content-Type"))
	}
	sc := bufio.NewScanner(res.Body)
	next := func() string {
		var ev string
		for sc.Scan() {
			l := sc.Text()
			if strings.HasPrefix(l, "event: ") {
				ev = strings.TrimPrefix(l, "event: ")
			}
			if strings.HasPrefix(l, "data: ") {
				return ev + " " + strings.TrimPrefix(l, "data: ")
			}
		}
		t.Fatal("strömmen tog slut")
		return ""
	}
	if got := next(); got != `phase {"phase":"lobby"}` {
		t.Fatalf("första händelsen %q", got)
	}
	// Någon går med: alla får antalet deltagare, inget annat.
	go e.client().join(cg.Code, "Kalle", "1234")
	if got := next(); got != `players {"count":1}` {
		t.Fatalf("players-händelse %q", got)
	}
	if r := e.client().do("GET", "/api/games/ZZZZZZ/events", nil); r.status != 404 {
		t.Fatalf("okänt spel: %d", r.status)
	}
}
