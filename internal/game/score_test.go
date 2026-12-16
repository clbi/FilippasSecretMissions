package game

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestPointsForOrder(t *testing.T) {
	want := []int{3, 2, 1, 1, 1}
	for n, w := range want {
		if got := PointsForOrder(n); got != w {
			t.Errorf("PointsForOrder(%d) = %d, vill ha %d", n, got, w)
		}
	}
}

func TestScores(t *testing.T) {
	a, b, c, d := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	t0 := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	at := func(m int) time.Time { return t0.Add(time.Duration(m) * time.Minute) }

	guesses := []JudgedGuess{
		// På D: B först (3), C sedan (2), A sist (1). Skickad tid avgör, inte id.
		{ID: 10, GuesserID: a, TargetID: d, CreatedAt: at(30), Correct: true},
		{ID: 11, GuesserID: b, TargetID: d, CreatedAt: at(5), Correct: true},
		{ID: 12, GuesserID: c, TargetID: d, CreatedAt: at(20), Correct: true},
		// På A: C rätt (3), B fel.
		{ID: 13, GuesserID: c, TargetID: a, CreatedAt: at(40), Correct: true},
		{ID: 14, GuesserID: b, TargetID: a, CreatedAt: at(1), Correct: false},
		// På B och C: bara fel. B och C får smygbonus.
		{ID: 15, GuesserID: a, TargetID: b, CreatedAt: at(2), Correct: false},
		{ID: 16, GuesserID: d, TargetID: c, CreatedAt: at(3), Correct: false},
	}
	got := Scores([]uuid.UUID{a, b, c, d}, guesses)
	by := map[uuid.UUID]Score{}
	for _, s := range got {
		by[s.PlayerID] = s
	}

	check := func(name string, id uuid.UUID, points, guessPoints, correct int, first, sneak bool) {
		t.Helper()
		s := by[id]
		if s.Points != points || s.GuessPoints != guessPoints || s.CorrectGuesses != correct ||
			s.FirstInGameBonus != first || s.SneakBonus != sneak {
			t.Errorf("%s: fick %+v", name, s)
		}
	}
	// B: 3 (först på D) + 3 (först i spelet) + 3 (smyg) = 9
	check("B", b, 9, 3, 1, true, true)
	// C: 2 (på D) + 3 (på A) + 3 (smyg) = 8
	check("C", c, 8, 5, 2, false, true)
	// A: 1 (på D), ingen smyg (C gissade rätt på A) = 1
	check("A", a, 1, 1, 1, false, false)
	// D: inga rätt, ingen smyg = 0
	check("D", d, 0, 0, 0, false, false)

	order := []uuid.UUID{b, c, a, d}
	for i, id := range order {
		if got[i].PlayerID != id {
			t.Fatalf("plats %d: fel deltagare", i+1)
		}
	}
	if by[c].FirstCorrectAt == nil || !by[c].FirstCorrectAt.Equal(at(20)) {
		t.Errorf("C:s första rätta gissning ska vara %v, fick %v", at(20), by[c].FirstCorrectAt)
	}
}

func TestScoresTieBreakEarliestCorrect(t *testing.T) {
	a, b, c := uuid.New(), uuid.New(), uuid.New()
	t0 := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	// A och B gissar rätt på C. B gissar först: B 3 + 3 (först i spelet), A 2.
	// Lägg till så att A och B får lika: A gissar också rätt på B (3), B ingen smyg då.
	guesses := []JudgedGuess{
		{ID: 1, GuesserID: b, TargetID: c, CreatedAt: t0, Correct: true},
		{ID: 2, GuesserID: a, TargetID: c, CreatedAt: t0.Add(time.Minute), Correct: true},
		{ID: 3, GuesserID: a, TargetID: b, CreatedAt: t0.Add(2 * time.Minute), Correct: true},
		{ID: 4, GuesserID: c, TargetID: a, CreatedAt: t0.Add(3 * time.Minute), Correct: false},
	}
	// A: 2 + 3 + 3 (smyg) = 8. B: 3 + 3 (först) = 6. C: 0.
	got := Scores([]uuid.UUID{a, b, c}, guesses)
	if got[0].PlayerID != a || got[0].Points != 8 || got[1].PlayerID != b || got[1].Points != 6 {
		t.Fatalf("oväntad topplista: %+v", got)
	}

	// Rena lika poäng: den vars första rätta gissning skickades tidigast vinner.
	x, y, z := uuid.New(), uuid.New(), uuid.New()
	guesses = []JudgedGuess{
		{ID: 1, GuesserID: y, TargetID: z, CreatedAt: t0, Correct: true},                  // y: 3 + 3 först
		{ID: 2, GuesserID: x, TargetID: y, CreatedAt: t0.Add(time.Minute), Correct: true}, // x: 3, + smyg 3
		{ID: 3, GuesserID: z, TargetID: x, CreatedAt: t0.Add(time.Hour), Correct: false},
	}
	got = Scores([]uuid.UUID{x, y, z}, guesses)
	if got[0].Points != got[1].Points {
		t.Fatalf("testet kräver lika poäng: %+v", got)
	}
	if got[0].PlayerID != y {
		t.Errorf("vid lika poäng ska tidigaste rätta gissning vinna")
	}
}

func TestScoresSameTimeUsesID(t *testing.T) {
	a, b, c := uuid.New(), uuid.New(), uuid.New()
	t0 := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	got := Scores([]uuid.UUID{a, b, c}, []JudgedGuess{
		{ID: 7, GuesserID: a, TargetID: c, CreatedAt: t0, Correct: true},
		{ID: 6, GuesserID: b, TargetID: c, CreatedAt: t0, Correct: true},
	})
	for _, s := range got {
		if s.PlayerID == b && (s.GuessPoints != 3 || !s.FirstInGameBonus) {
			t.Errorf("lägst id ska räknas först vid exakt samma tid: %+v", s)
		}
	}
}

func TestScoresNoGuesses(t *testing.T) {
	a, b, c := uuid.New(), uuid.New(), uuid.New()
	for _, s := range Scores([]uuid.UUID{a, b, c}, nil) {
		if s.Points != SneakBonus || !s.SneakBonus || s.FirstInGameBonus {
			t.Errorf("utan gissningar ska alla bara ha smygbonus: %+v", s)
		}
	}
}

func TestGuessingRules(t *testing.T) {
	now := time.Now()
	if !GuessingOpen(PhaseActive, now, now.Add(time.Hour)) {
		t.Error("aktiv före slutdatum ska vara öppen")
	}
	if GuessingOpen(PhaseActive, now, now) || GuessingOpen(PhaseLobby, now, now.Add(time.Hour)) ||
		GuessingOpen(PhaseJudging, now, now.Add(time.Hour)) {
		t.Error("stängd efter slutdatum och i andra faser")
	}
	if !AllGuessed(3, 6) || AllGuessed(3, 5) || AllGuessed(1, 0) {
		t.Error("AllGuessed räknar fel")
	}
}
