package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

func TestJudgingOnlyAfterGuessingClosed(t *testing.T) {
	f := newGuessFixture(t, 3)
	f.guess(1, 2, "HEMLIG-GISSNING")

	// Spelledaren ser inga gissningar eller uppdrag medan gissningen är öppen.
	w := f.call(f.api.getJudging, "GET", -1, nil)
	wantGuessStatus(t, w, http.StatusConflict)
	f.assertNoMissionText(w)
	if strings.Contains(w.Body.String(), "HEMLIG-GISSNING") {
		t.Error("gissningen läcker till spelledaren före judging")
	}
	// Bedömning och avslöjande går inte heller.
	wantGuessStatus(t, f.call(f.api.judgeGuess, "PUT", -1, map[string]any{"correct": true}, "guessId", "1"), http.StatusConflict)
	wantGuessStatus(t, f.call(f.api.startReveal, "POST", -1, nil), http.StatusConflict)
	w = f.call(f.api.getReveal, "GET", -1, nil)
	wantGuessStatus(t, w, http.StatusConflict)
	f.assertNoMissionText(w)
}

func TestJudgingOpensAfterEndDate(t *testing.T) {
	f := newGuessFixture(t, 3)
	f.api.Now = func() time.Time { return f.now.Add(25 * time.Hour) }
	wantGuessStatus(t, f.call(f.api.getJudging, "GET", -1, nil), http.StatusOK)
}

func TestJudgeRevealAndScore(t *testing.T) {
	f := newGuessFixture(t, 3)
	ids := map[[2]int]int64{}
	step := 0
	guess := func(i, j int) {
		step++
		f.api.Now = func() time.Time { return f.now.Add(time.Duration(step) * time.Minute) }
		w := f.guess(i, j, fmt.Sprintf("gissning %d på %d", i, j))
		wantGuessStatus(t, w, http.StatusCreated)
	}
	guess(1, 0) // rätt, först i spelet
	guess(2, 0) // rätt, andra
	guess(0, 1) // fel
	wantGuessStatus(t, f.call(f.api.closeGuessing, "POST", -1, nil), http.StatusNoContent)

	w := f.call(f.api.getJudging, "GET", -1, nil)
	wantGuessStatus(t, w, http.StatusOK)
	var targets []JudgingTargetDTO
	if err := json.Unmarshal(w.Body.Bytes(), &targets); err != nil {
		t.Fatal(err)
	}
	if len(targets) != 3 {
		t.Fatalf("vill ha 3 målpersoner, fick %d", len(targets))
	}
	for ti, tg := range targets {
		if tg.Mission.Text != f.missionText[ti] || tg.Target.ID != f.players[ti].ID {
			t.Errorf("målperson %d har fel uppdrag eller ordning", ti)
		}
		for _, g := range tg.Guesses {
			if g.Correct != nil {
				t.Error("inget ska vara bedömt än")
			}
			for gi, p := range f.players {
				if p.ID == g.Guesser.ID {
					ids[[2]int{gi, ti}] = g.ID
				}
			}
		}
	}
	if len(ids) != 3 {
		t.Fatalf("vill ha 3 gissningar, fick %v", ids)
	}

	judge := func(pair [2]int, correct bool) int {
		return f.call(f.api.judgeGuess, "PUT", -1, map[string]any{"correct": correct},
			"guessId", fmt.Sprint(ids[pair])).Code
	}
	if c := judge([2]int{1, 0}, true); c != http.StatusNoContent {
		t.Fatalf("bedöm: %d", c)
	}
	// Inte allt bedömt: avslöjandet kan inte börja.
	w = f.call(f.api.startReveal, "POST", -1, nil)
	wantGuessStatus(t, w, http.StatusConflict)
	if !strings.Contains(w.Body.String(), "2 gissningar") {
		t.Errorf("felmeddelandet ska säga hur många som är kvar: %s", w.Body.String())
	}
	judge([2]int{2, 0}, true)
	judge([2]int{0, 1}, true)
	judge([2]int{0, 1}, false) // går att ändra sig under bedömningen
	wantGuessStatus(t, f.call(f.api.judgeGuess, "PUT", -1, map[string]any{"correct": true}, "guessId", "999999"), http.StatusNotFound)
	wantGuessStatus(t, f.call(f.api.judgeGuess, "PUT", -1, map[string]any{}, "guessId", fmt.Sprint(ids[[2]int{0, 1}])), http.StatusBadRequest)

	f.events.events = nil
	wantGuessStatus(t, f.call(f.api.startReveal, "POST", -1, nil), http.StatusNoContent)
	if f.game().Phase != sqlc.GamePhaseReveal {
		t.Fatal("fasen ska vara reveal")
	}
	// Bedömningen är låst när avslöjandet har börjat.
	wantGuessStatus(t, f.call(f.api.judgeGuess, "PUT", -1, map[string]any{"correct": true}, "guessId", fmt.Sprint(ids[[2]int{0, 1}])), http.StatusConflict)

	// Ingen är visad än: inga uppdrag i svaret.
	w = f.call(f.api.getReveal, "GET", -1, nil)
	wantGuessStatus(t, w, http.StatusOK)
	f.assertNoMissionText(w)
	var rv RevealDTO
	_ = json.Unmarshal(w.Body.Bytes(), &rv)
	if rv.Total != 3 || rv.RevealIndex != 0 || len(rv.Entries) != 0 || rv.Scores != nil {
		t.Fatalf("oväntat avslöjande: %+v", rv)
	}

	// Visa en i taget. Bara de visade syns.
	shown := map[int]bool{}
	for n := 1; n <= 3; n++ {
		w = f.call(f.api.revealNext, "POST", -1, nil)
		wantGuessStatus(t, w, http.StatusOK)
		var nx revealNextDTO
		_ = json.Unmarshal(w.Body.Bytes(), &nx)
		if nx.Index != n || nx.Phase != "reveal" {
			t.Fatalf("revealNext %d: %+v", n, nx)
		}
		w = f.call(f.api.getReveal, "GET", -1, nil)
		_ = json.Unmarshal(w.Body.Bytes(), &rv)
		if len(rv.Entries) != n || rv.Scores != nil {
			t.Fatalf("efter %d visade: %d poster", n, len(rv.Entries))
		}
		last := rv.Entries[n-1]
		for i, p := range f.players {
			if p.ID == last.Player.ID {
				shown[i] = true
				if last.Mission.Text != f.missionText[i] || len(last.Logs) != 1 {
					t.Errorf("fel uppdrag eller logg för deltagare %d", i)
				}
			}
		}
		var except []int
		for i := range shown {
			except = append(except, i)
		}
		f.assertNoMissionText(w, except...)
	}

	// Efter den sista: finished och topplista.
	w = f.call(f.api.revealNext, "POST", -1, nil)
	wantGuessStatus(t, w, http.StatusOK)
	if f.game().Phase != sqlc.GamePhaseFinished {
		t.Fatal("fasen ska vara finished")
	}
	wantGuessStatus(t, f.call(f.api.revealNext, "POST", -1, nil), http.StatusConflict)

	w = f.call(f.api.getReveal, "GET", -1, nil)
	wantGuessStatus(t, w, http.StatusOK)
	_ = json.Unmarshal(w.Body.Bytes(), &rv)
	if len(rv.Entries) != 3 || len(rv.Scores) != 3 {
		t.Fatalf("finished ska visa alla och topplistan: %+v", rv)
	}
	// Deltagare1: 3 (först på 0) + 3 (först i spelet) + 3 (smyg, 0:s gissning var fel) = 9
	// Deltagare2: 2 (andra på 0) + 3 (smyg) = 5
	// Deltagare0: 0 (fel), ingen smyg = 0
	want := []struct {
		player, points int
	}{{1, 9}, {2, 5}, {0, 0}}
	for i, wnt := range want {
		s := rv.Scores[i]
		if s.Player.ID != f.players[wnt.player].ID || s.Points != wnt.points {
			t.Errorf("plats %d: %s med %d poäng, vill ha Deltagare%d med %d", i+1, s.Player.Name, s.Points, wnt.player, wnt.points)
		}
	}
	if !rv.Scores[0].FirstInGameBonus || !rv.Scores[0].SneakBonus || rv.Scores[0].FirstCorrectAt == nil {
		t.Errorf("Deltagare1 ska ha båda bonusarna: %+v", rv.Scores[0])
	}
	if rv.Scores[0].Player.Avatar.Emoji != "🚀" {
		t.Errorf("avataren ska följa med: %+v", rv.Scores[0].Player)
	}

	wantEvents := []string{`phase {"phase":"reveal"}`, `reveal {"index":1}`, `reveal {"index":2}`, `reveal {"index":3}`, `phase {"phase":"finished"}`}
	if strings.Join(f.events.events, "|") != strings.Join(wantEvents, "|") {
		t.Errorf("händelser: %v", f.events.events)
	}
}
