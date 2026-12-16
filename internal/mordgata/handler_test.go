package mordgata_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/clbi/FilippasSecretMissions/internal/mordgata"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

type client struct {
	t      *testing.T
	mux    *http.ServeMux
	cookie *http.Cookie
	ip     string
}

func (c *client) do(method, path string, body any) *httptest.ResponseRecorder {
	c.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Origin", "https://missions.tootit.se")
	if c.ip != "" {
		req.RemoteAddr = c.ip + ":1234"
	}
	if c.cookie != nil {
		req.AddCookie(c.cookie)
	}
	rec := httptest.NewRecorder()
	c.mux.ServeHTTP(rec, req)
	for _, ck := range rec.Result().Cookies() {
		if ck.Name == "fsm_mordgata" {
			c.cookie = ck
		}
	}
	return rec
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("avkoda %q: %v", rec.Body.String(), err)
	}
	return v
}

func setup(t *testing.T) (*http.ServeMux, *time.Time) {
	pool := testdb.New(t)
	h := mordgata.New(pool, "https://missions.tootit.se", true)
	// Lördag kväll svensk tid.
	now := time.Date(2026, 12, 19, 22, 0, 0, 0, time.UTC)
	h.SetClock(func() time.Time { return now })
	mux := http.NewServeMux()
	h.Register(mux)
	return mux, &now
}

func TestOneAccusationPerDayAndSolve(t *testing.T) {
	mux, now := setup(t)
	c := &client{t: t, mux: mux, ip: "203.0.113.5"}

	st := decode[mordgata.StateDTO](t, c.do("GET", "/api/mordgata/state", nil))
	if !st.CanGuessToday || len(st.Guesses) != 0 || st.Solution != nil {
		t.Fatalf("ny spelare: %+v", st)
	}

	rec := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"})
	if rec.Code != http.StatusOK {
		t.Fatalf("första anklagelsen: %d %s", rec.Code, rec.Body)
	}
	res := decode[mordgata.AccuseResponse](t, rec)
	if res.Correct || res.State.CanGuessToday || res.State.Solution != nil {
		t.Fatalf("fel svar: %+v", res)
	}
	if c.cookie == nil || !c.cookie.HttpOnly {
		t.Fatal("ingen HttpOnly-cookie sattes")
	}

	// Samma dag: nekas, även på en annan person.
	if rec := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "oskar"}); rec.Code != http.StatusConflict {
		t.Fatalf("andra anklagelsen samma dag: %d", rec.Code)
	}
	// 23.30 UTC = 00.30 svensk tid: ny dag.
	*now = now.Add(90 * time.Minute)
	if rec := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"}); rec.Code != http.StatusConflict {
		t.Fatalf("samma person igen: %d", rec.Code)
	}
	if rec := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "nisse"}); rec.Code != http.StatusBadRequest {
		t.Fatalf("okänd person: %d", rec.Code)
	}

	// Topplistan kräver löst gåta.
	if rec := c.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Claes"}); rec.Code != http.StatusForbidden {
		t.Fatalf("namn före lösning: %d", rec.Code)
	}

	rec = c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"})
	res = decode[mordgata.AccuseResponse](t, rec)
	if !res.Correct || !res.State.Solved || len(res.State.Solution) == 0 || len(res.State.Guesses) != 2 {
		t.Fatalf("rätt svar: %+v", res)
	}

	// Efter lösningen går det inte att anklaga fler.
	*now = now.Add(48 * time.Hour)
	if rec := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "oskar"}); rec.Code != http.StatusConflict {
		t.Fatalf("anklaga efter lösning: %d", rec.Code)
	}

	if rec := c.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "   "}); rec.Code != http.StatusBadRequest {
		t.Fatalf("tomt namn: %d", rec.Code)
	}
	rec = c.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "  Claes  B "})
	if rec.Code != http.StatusOK {
		t.Fatalf("namn: %d %s", rec.Code, rec.Body)
	}
	lb := decode[mordgata.LeaderboardDTO](t, rec)
	if len(lb.Entries) != 1 || lb.Entries[0].Name != "Claes B" || lb.Entries[0].Guesses != 2 || lb.Entries[0].Rank != 1 {
		t.Fatalf("topplista: %+v", lb)
	}
	if rec := c.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Igen"}); rec.Code != http.StatusConflict {
		t.Fatalf("namn två gånger: %d", rec.Code)
	}
	st = decode[mordgata.StateDTO](t, c.do("GET", "/api/mordgata/state", nil))
	if st.ScoreName == nil || *st.ScoreName != "Claes B" {
		t.Fatalf("scoreName: %+v", st)
	}
}

func TestSolutionNeverSentBeforeSolved(t *testing.T) {
	mux, _ := setup(t)
	c := &client{t: t, mux: mux, ip: "203.0.113.6"}
	for _, path := range []string{"/api/mordgata/state", "/api/mordgata/leaderboard"} {
		body := c.do("GET", path, nil).Body.String()
		if strings.Contains(body, "Sofia") || strings.Contains(body, "sofia") {
			t.Fatalf("%s avslöjar mördaren: %s", path, body)
		}
	}
	body := c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"}).Body.String()
	if strings.Contains(body, "Sofia") || strings.Contains(body, "sofia") {
		t.Fatalf("fel gissning avslöjar mördaren: %s", body)
	}
}

func TestLeaderboardOrder(t *testing.T) {
	mux, now := setup(t)
	fast := &client{t: t, mux: mux, ip: "203.0.113.7"}
	slow := &client{t: t, mux: mux, ip: "203.0.113.8"}

	slow.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"})
	*now = now.Add(24 * time.Hour)
	slow.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"})
	slow.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Långsam"})

	*now = now.Add(24 * time.Hour)
	fast.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"})
	fast.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Snabb"})

	lb := decode[mordgata.LeaderboardDTO](t, fast.do("GET", "/api/mordgata/leaderboard", nil))
	if len(lb.Entries) != 2 || lb.Entries[0].Name != "Snabb" || lb.Entries[1].Name != "Långsam" {
		t.Fatalf("ordning: %+v", lb)
	}
}

func TestNewPlayersLimitedPerIP(t *testing.T) {
	mux, _ := setup(t)
	codes := []int{}
	for i := 0; i < 7; i++ {
		c := &client{t: t, mux: mux, ip: "198.51.100.1"}
		codes = append(codes, c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"}).Code)
	}
	if codes[5] != http.StatusOK || codes[6] != http.StatusTooManyRequests {
		t.Fatalf("koder: %v", codes)
	}
}

func TestRejectsOtherOrigin(t *testing.T) {
	mux, _ := setup(t)
	req := httptest.NewRequest("POST", "/api/mordgata/guesses", strings.NewReader(`{"suspectId":"maria"}`))
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("annan origin: %d", rec.Code)
	}
}

func TestCulprit(t *testing.T) {
	n := 0
	for _, s := range mordgata.Suspects {
		if mordgata.IsCulprit(s) {
			n++
		}
	}
	if n != 1 || len(mordgata.Suspects) != 20 {
		t.Fatalf("%d mördare bland %d misstänkta", n, len(mordgata.Suspects))
	}
}

func TestSolveTimeFromStart(t *testing.T) {
	mux, now := setup(t)
	c := &client{t: t, mux: mux, ip: "203.0.113.9"}

	// Klockan börjar när telefonen öppnas.
	rec := c.do("POST", "/api/mordgata/start", nil)
	st := decode[mordgata.StateDTO](t, rec)
	if rec.Code != http.StatusOK || st.StartedAt == nil || !st.StartedAt.Equal(*now) || c.cookie == nil {
		t.Fatalf("start: %d %+v", rec.Code, st)
	}
	// Ett andra start-anrop flyttar inte klockan.
	*now = now.Add(time.Hour)
	st = decode[mordgata.StateDTO](t, c.do("POST", "/api/mordgata/start", nil))
	if !st.StartedAt.Equal(now.Add(-time.Hour)) || st.SolveSeconds != nil {
		t.Fatalf("andra start: %+v", st)
	}

	c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "maria"})
	*now = now.Add(26*time.Hour + 30*time.Minute) // totalt 1 dag 3 tim 30 min
	res := decode[mordgata.AccuseResponse](t, c.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"}))
	want := int64((27*time.Hour + 30*time.Minute).Seconds())
	if !res.Correct || res.State.SolveSeconds == nil || *res.State.SolveSeconds != want {
		t.Fatalf("lösningstid: %+v", res.State)
	}

	lb := decode[mordgata.LeaderboardDTO](t, c.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Tidtagaren"}))
	if len(lb.Entries) != 1 || lb.Entries[0].SolveSeconds != want {
		t.Fatalf("topplista: %+v", lb)
	}
}

func TestEqualGuessesRankedByTime(t *testing.T) {
	mux, now := setup(t)
	slow := &client{t: t, mux: mux, ip: "203.0.113.10"}
	fast := &client{t: t, mux: mux, ip: "203.0.113.11"}

	slow.do("POST", "/api/mordgata/start", nil)
	*now = now.Add(2 * time.Hour)
	fast.do("POST", "/api/mordgata/start", nil)
	*now = now.Add(10 * time.Minute)
	fast.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"})
	fast.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Snabb"})
	slow.do("POST", "/api/mordgata/guesses", mordgata.AccuseRequest{SuspectID: "sofia"})
	slow.do("POST", "/api/mordgata/score", mordgata.ScoreRequest{Name: "Långsam"})

	lb := decode[mordgata.LeaderboardDTO](t, fast.do("GET", "/api/mordgata/leaderboard", nil))
	if len(lb.Entries) != 2 || lb.Entries[0].Name != "Snabb" || lb.Entries[0].SolveSeconds != 600 {
		t.Fatalf("ordning: %+v", lb)
	}
}
