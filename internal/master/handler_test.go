package master_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/api"
	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/config"
	"github.com/clbi/FilippasSecretMissions/internal/master"
	"github.com/clbi/FilippasSecretMissions/internal/server"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

const (
	email    = "claes@tootit.se"
	password = "korrekt-häst-batteri-häftklammer"
	origin   = "https://missions.tootit.se"
)

type env struct {
	t    *testing.T
	pool *pgxpool.Pool
	h    http.Handler
	now  *time.Time
	hm   *master.Handler
}

func newEnv(t *testing.T) *env {
	pool := testdb.New(t)
	now := time.Date(2026, 12, 20, 18, 0, 0, 0, time.UTC)
	hm := master.New(pool, master.Config{
		Email: email, PasswordHash: auth.HashPIN(password), BaseURL: origin, SecureCookies: true,
	})
	hm.SetClock(func() time.Time { return now })
	mux := http.NewServeMux()
	hm.Register(mux)
	return &env{t: t, pool: pool, h: mux, now: &now, hm: hm}
}

type resp struct {
	code    int
	body    string
	cookies []*http.Cookie
}

func (e *env) do(method, path string, body any, mod func(*http.Request)) resp {
	e.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Origin", origin)
	req.RemoteAddr = "203.0.113.9:1234"
	if mod != nil {
		mod(req)
	}
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	return resp{rec.Code, rec.Body.String(), rec.Result().Cookies()}
}

func withCookie(c *http.Cookie) func(*http.Request) {
	return func(r *http.Request) { r.AddCookie(c) }
}

func (e *env) login() *http.Cookie {
	e.t.Helper()
	r := e.do("POST", "/api/master/login", master.LoginRequest{Email: "  Claes@Tootit.se ", Password: password}, nil)
	if r.code != http.StatusOK {
		e.t.Fatalf("inloggning: %d %s", r.code, r.body)
	}
	for _, c := range r.cookies {
		if c.Name == "fsm_master" {
			return c
		}
	}
	e.t.Fatal("ingen fsm_master-cookie")
	return nil
}

func (e *env) exec(sql string, args ...any) {
	e.t.Helper()
	if _, err := e.pool.Exec(context.Background(), sql, args...); err != nil {
		e.t.Fatalf("%s: %v", sql, err)
	}
}

func TestLoginRequiredAndCookie(t *testing.T) {
	e := newEnv(t)
	for _, p := range []string{"/api/master/me", "/api/master/dashboard"} {
		if r := e.do("GET", p, nil, nil); r.code != http.StatusUnauthorized {
			t.Fatalf("%s utan inloggning: %d", p, r.code)
		}
		bad := &http.Cookie{Name: "fsm_master", Value: auth.NewToken()}
		if r := e.do("GET", p, nil, withCookie(bad)); r.code != http.StatusUnauthorized {
			t.Fatalf("%s med påhittad cookie: %d", p, r.code)
		}
	}

	c := e.login()
	if c.Path != "/api/master" || !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteStrictMode {
		t.Fatalf("cookie: %+v", c)
	}
	if r := e.do("GET", "/api/master/me", nil, withCookie(c)); r.code != http.StatusOK || !strings.Contains(r.body, email) {
		t.Fatalf("me: %d %s", r.code, r.body)
	}

	// Sessionen går ut efter 12 timmar.
	*e.now = e.now.Add(13 * time.Hour)
	if r := e.do("GET", "/api/master/me", nil, withCookie(c)); r.code != http.StatusUnauthorized {
		t.Fatalf("utgången session: %d", r.code)
	}
}

func TestLogout(t *testing.T) {
	e := newEnv(t)
	c := e.login()
	if r := e.do("POST", "/api/master/logout", nil, withCookie(c)); r.code != http.StatusNoContent {
		t.Fatalf("logga ut: %d", r.code)
	}
	if r := e.do("GET", "/api/master/dashboard", nil, withCookie(c)); r.code != http.StatusUnauthorized {
		t.Fatalf("efter utloggning: %d", r.code)
	}
}

func TestWrongCredentialsAndRateLimit(t *testing.T) {
	e := newEnv(t)
	cases := []master.LoginRequest{
		{Email: email, Password: "fel"},
		{Email: "annan@tootit.se", Password: password},
		{Email: email, Password: ""},
		{Email: "", Password: ""},
		{Email: email, Password: strings.ToUpper(password)},
	}
	for _, req := range cases {
		r := e.do("POST", "/api/master/login", req, nil)
		if r.code != http.StatusUnauthorized || len(r.cookies) != 0 {
			t.Fatalf("%+v gav %d %v", req, r.code, r.cookies)
		}
	}
	// Efter fem misslyckade försök spärras även rätt lösenord en stund.
	if r := e.do("POST", "/api/master/login", master.LoginRequest{Email: email, Password: password}, nil); r.code != http.StatusTooManyRequests {
		t.Fatalf("spärr: %d", r.code)
	}
	*e.now = e.now.Add(16 * time.Minute)
	e.login()
}

func TestLoginRejectsOtherOrigin(t *testing.T) {
	e := newEnv(t)
	r := e.do("POST", "/api/master/login", master.LoginRequest{Email: email, Password: password}, func(r *http.Request) {
		r.Header.Set("Origin", "https://ond.example")
	})
	if r.code != http.StatusForbidden || len(r.cookies) != 0 {
		t.Fatalf("annan origin: %d", r.code)
	}
}

// Dashboarden räknar men visar aldrig uppdrag eller gissningar från pågående
// spel, och aldrig PIN, tokens eller nycklar (ADR 0003).
func TestDashboardCountsWithoutLeaking(t *testing.T) {
	e := newEnv(t)
	active, done := uuid.New(), uuid.New()
	e.exec(`INSERT INTO games (id, code, name, starts_at, ends_at, difficulty, phase, host_key_hash)
		VALUES ($1, 'AAAAAA', 'Julafton', now(), now() + interval '3 days', 'easy', 'active', '\x01'),
		       ($2, 'BBBBBB', 'Nyår', now() - interval '3 days', now() - interval '1 day', 'hard', 'finished', '\x02')`, active, done)
	e.exec(`INSERT INTO missions (id, text, category, level) VALUES
		('m1', 'HEMLIGT-PAGAENDE säg banan', 'say', 'easy'),
		('m2', 'AVSLOJAT hoppa jämfota', 'do', 'hard')`)
	e.exec(`INSERT INTO missions (id, game_id, text, category, level) VALUES ('c1', $1, 'HEMLIGT-EGET uppdrag', 'do', 'hard')`, done)

	pin := auth.HashPIN("1234")
	var a1, a2, d1, d2 uuid.UUID
	for _, p := range []struct {
		id   *uuid.UUID
		game uuid.UUID
		name string
	}{{&a1, active, "Kalle"}, {&a2, active, "Lisa"}, {&d1, done, "Olle"}, {&d2, done, "Stina"}} {
		*p.id = uuid.New()
		e.exec(`INSERT INTO players (id, game_id, name, pin_hash, token_hash) VALUES ($1, $2, $3, $4, $5)`,
			*p.id, p.game, p.name, pin, auth.HashToken(auth.NewToken()))
	}
	e.exec(`INSERT INTO assignments (player_id, game_id, mission_id, seen_at) VALUES ($1, $2, 'm1', now())`, a1, active)
	e.exec(`INSERT INTO assignments (player_id, game_id, mission_id, seen_at) VALUES ($1, $2, 'm2', now())`, d1, done)
	e.exec(`INSERT INTO assignments (player_id, game_id, mission_id) VALUES ($1, $2, 'c1')`, d2, done)
	e.exec(`INSERT INTO guesses (game_id, guesser_id, target_id, text) VALUES ($1, $2, $3, 'HEMLIG-GISSNING banan')`, active, a2, a1)
	e.exec(`INSERT INTO guesses (game_id, guesser_id, target_id, text, judged_correct, judged_at)
		VALUES ($1, $2, $3, 'HEMLIG-GISSNING hoppar', true, now())`, done, d2, d1)
	e.exec(`INSERT INTO mission_logs (player_id, note) VALUES ($1, 'HEMLIG-LOGG')`, a1)

	mp := uuid.New()
	e.exec(`INSERT INTO mystery_players (id, token_hash) VALUES ($1, '\x03')`, mp)
	e.exec(`INSERT INTO mystery_guesses (player_id, case_id, suspect_id, guess_day, correct) VALUES ($1, 'sista-gloggen', 'maria', '2026-12-19', false)`, mp)
	e.exec(`INSERT INTO mystery_visits (player_id, day, ip, country, city, first_seen, last_seen, active_seconds)
		VALUES ($1, '2026-12-19', '198.51.100.7', 'SE', 'Göteborg', now(), now(), 600)`, mp)
	mp2 := uuid.New()
	e.exec(`INSERT INTO mystery_players (id, token_hash, started_at) VALUES ($1, '\x04', now() - interval '2 hours')`, mp2)
	e.exec(`INSERT INTO mystery_guesses (player_id, case_id, suspect_id, guess_day, correct, created_at)
		VALUES ($1, 'sista-gloggen', 'oskar', '2026-12-19', true, now() - interval '1 hour')`, mp2)
	e.exec(`INSERT INTO mystery_scores (player_id, case_id, name, guesses, solved_at) VALUES ($1, 'sista-gloggen', 'Detektiven', 2, now())`, mp)

	c := e.login()
	r := e.do("GET", "/api/master/dashboard", nil, withCookie(c))
	if r.code != http.StatusOK {
		t.Fatalf("dashboard: %d %s", r.code, r.body)
	}
	for _, s := range []string{"HEMLIGT-PAGAENDE", "HEMLIGT-EGET", "HEMLIG-GISSNING", "HEMLIG-LOGG", "argon2id", "AAAAAA", "BBBBBB"} {
		if strings.Contains(r.body, s) {
			t.Errorf("dashboarden innehåller %q", s)
		}
	}
	var d master.DashboardDTO
	if err := json.Unmarshal([]byte(r.body), &d); err != nil {
		t.Fatal(err)
	}
	tot := d.Totals
	if tot.Games != 2 || tot.GamesByPhase["active"] != 1 || tot.GamesByPhase["finished"] != 1 ||
		tot.Players != 4 || tot.AvgPlayers != 2 || tot.Assignments != 3 || tot.AssignmentsSeen != 2 ||
		tot.CustomMissions != 1 || tot.Guesses != 2 || tot.GuessesCorrect != 1 || tot.MissionLogs != 1 {
		t.Fatalf("totaler: %+v", tot)
	}
	if len(d.TopMissions) != 1 || d.TopMissions[0].Text != "AVSLOJAT hoppa jämfota" || d.TopMissions[0].TimesGuessed != 1 {
		t.Fatalf("toppuppdrag: %+v", d.TopMissions)
	}
	if len(d.RecentGames) != 2 || len(d.Activity) != 30 {
		t.Fatalf("spel %d, dagar %d", len(d.RecentGames), len(d.Activity))
	}
	m := d.Mystery
	if m.Players != 2 || m.Guesses != 2 || len(m.Leaderboard) != 1 || m.Leaderboard[0].Name != "Detektiven" || len(m.Suspects) != 2 {
		t.Fatalf("mordgåta: %+v", m)
	}
	if m.TotalActiveSeconds != 600 || m.FastestSolveSeconds != 3600 || m.MedianSolveSeconds != 3600 || m.VisitRetentionDays != 90 {
		t.Fatalf("tider: %+v", m)
	}
	if len(m.Countries) != 1 || m.Countries[0].Key != "SE" || len(m.Cities) != 1 || m.Cities[0].Key != "Göteborg, SE" {
		t.Fatalf("platser: %+v %+v", m.Countries, m.Cities)
	}
	if len(m.RecentPlayers) != 2 {
		t.Fatalf("utredare: %+v", m.RecentPlayers)
	}
	var withIP, solved int
	for _, p := range m.RecentPlayers {
		if len(p.IPs) == 1 && p.IPs[0] == "198.51.100.7" && p.ActiveSeconds == 600 && p.Places[0] == "Göteborg, SE" {
			withIP++
		}
		if p.Solved && p.SolveSeconds == 3600 && len(p.IPs) == 0 {
			solved++
		}
	}
	if withIP != 1 || solved != 1 {
		t.Fatalf("utredare: %+v", m.RecentPlayers)
	}
}

// En master-session ger ingen åtkomst till spelens API, och spelens
// nycklar ger ingen åtkomst till /master.
func TestMasterAndPlayerAccessAreSeparate(t *testing.T) {
	pool := testdb.New(t)
	cfg := config.Config{
		BaseURL: origin, SecureCookies: true,
		MasterEmail: email, MasterPasswordHash: auth.HashPIN(password),
	}
	a := api.New(pool, cfg)
	a.Events = api.NopBroker{}
	h := server.New(a, func(w http.ResponseWriter, _ *http.Request) {})
	e := &env{t: t, pool: pool, h: h}

	// Ett spel med spelledare.
	now := time.Now()
	r := e.do("POST", "/api/games", map[string]any{
		"name": "Test", "startsAt": now.Format(time.RFC3339),
		"endsAt": now.Add(72 * time.Hour).Format(time.RFC3339), "difficulty": "easy",
	}, nil)
	if r.code != http.StatusCreated {
		t.Fatalf("skapa spel: %d %s", r.code, r.body)
	}
	var cg struct {
		Code    string `json:"code"`
		HostKey string `json:"hostKey"`
	}
	_ = json.Unmarshal([]byte(r.body), &cg)

	hostOK := func(req *http.Request) { req.Header.Set("Authorization", "Bearer "+cg.HostKey) }
	if r := e.do("GET", "/api/host/"+cg.Code, nil, hostOK); r.code != http.StatusOK {
		t.Fatalf("kontroll, spelledarnyckeln: %d", r.code)
	}

	c := e.login()
	asEverything := func(req *http.Request) {
		req.AddCookie(c)
		req.AddCookie(&http.Cookie{Name: auth.CookieName(cg.Code), Value: c.Value})
		req.Header.Set("Authorization", "Bearer "+c.Value)
	}
	for _, p := range []string{
		"/api/host/" + cg.Code,
		"/api/host/" + cg.Code + "/missions",
		"/api/host/" + cg.Code + "/judging",
		"/api/games/" + cg.Code + "/me",
		"/api/games/" + cg.Code + "/me/mission",
		"/api/games/" + cg.Code + "/me/guesses",
	} {
		if r := e.do("GET", p, nil, asEverything); r.code != http.StatusUnauthorized {
			t.Errorf("master-token på %s gav %d", p, r.code)
		}
	}

	hk := func(req *http.Request) {
		req.Header.Set("Authorization", "Bearer "+cg.HostKey)
		req.AddCookie(&http.Cookie{Name: "fsm_master", Value: cg.HostKey})
	}
	if r := e.do("GET", "/api/master/dashboard", nil, hk); r.code != http.StatusUnauthorized {
		t.Errorf("spelledarnyckel på /master: %d", r.code)
	}
}
