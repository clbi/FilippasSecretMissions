package api

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/clbi/FilippasSecretMissions/internal/config"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

// Testhjälp för ström D. Namnen börjar med id för att inte krocka med andra strömmars tester.

type idEnv struct {
	t   *testing.T
	api *API
	srv *httptest.Server
}

func idNewEnv(t *testing.T) *idEnv {
	t.Helper()
	pool := testdb.New(t)
	a := New(pool, config.Config{BaseURL: "https://missions.tootit.se", SecureCookies: true})
	mux := http.NewServeMux()
	a.Register(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return &idEnv{t: t, api: a, srv: srv}
}

// idClient är en "telefon" med egen cookieburk.
type idClient struct {
	env     *idEnv
	http    *http.Client
	hostKey string
}

func (e *idEnv) client() *idClient {
	jar, _ := cookiejar.New(nil)
	return &idClient{env: e, http: &http.Client{Jar: jar}}
}

type idResp struct {
	status int
	body   []byte
	header http.Header
}

func (r idResp) decode(t *testing.T, v any) {
	t.Helper()
	if err := json.Unmarshal(r.body, v); err != nil {
		t.Fatalf("avkoda %s: %v", r.body, err)
	}
}

func (c *idClient) do(method, path string, body any) idResp {
	c.env.t.Helper()
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, c.env.srv.URL+path, rd)
	req.Header.Set("Content-Type", "application/json")
	if method != http.MethodGet {
		req.Header.Set("Origin", "https://missions.tootit.se")
	}
	if c.hostKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.hostKey)
	}
	res, err := c.http.Do(req)
	if err != nil {
		c.env.t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return idResp{status: res.StatusCode, body: b, header: res.Header}
}

func idURL(s string) *url.URL {
	u, err := url.Parse(s)
	if err != nil {
		panic(err)
	}
	return u
}

func idGameReq() map[string]any {
	now := time.Now()
	return map[string]any{
		"name":       "Julmysteriet",
		"startsAt":   now.Format(time.RFC3339),
		"endsAt":     now.Add(7 * 24 * time.Hour).Format(time.RFC3339),
		"difficulty": "easy",
	}
}

// createGame skapar ett spel och returnerar spelledarens klient (med nyckel) och svaret.
func (e *idEnv) createGame() (*idClient, CreateGameResponseDTO) {
	e.t.Helper()
	host := e.client()
	r := host.do("POST", "/api/games", idGameReq())
	if r.status != http.StatusCreated {
		e.t.Fatalf("skapa spel: %d %s", r.status, r.body)
	}
	var cg CreateGameResponseDTO
	r.decode(e.t, &cg)
	host.hostKey = cg.HostKey
	return host, cg
}

func (c *idClient) join(code, name, pin string) idResp {
	c.env.t.Helper()
	return c.do("POST", "/api/games/"+code+"/players", map[string]any{
		"name": name, "pin": pin, "avatar": map[string]string{"color": "red", "hat": "santa", "emoji": "🚀"},
	})
}

func TestCreateGame(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	if len(cg.Code) != 6 || cg.HostKey == "" {
		t.Fatalf("svar %+v", cg)
	}
	if cg.JoinURL != "https://missions.tootit.se/g/"+cg.Code || cg.HostURL != "https://missions.tootit.se/h/"+cg.Code+"#"+cg.HostKey {
		t.Fatalf("länkar %+v", cg)
	}
	// Spelledarnyckeln sparas bara som hash.
	var stored []byte
	_ = e.api.DB.QueryRow(context.Background(), "SELECT host_key_hash FROM games WHERE code=$1", cg.Code).Scan(&stored)
	if bytes.Contains(stored, []byte(cg.HostKey)) || len(stored) != 32 {
		t.Fatal("spelledarnyckeln är inte hashad")
	}

	r := e.client().do("GET", "/api/games/"+cg.Code, nil)
	var g GamePublicDTO
	r.decode(t, &g)
	if r.status != 200 || g.Name != "Julmysteriet" || g.Phase != "lobby" || g.Theme != "space" || g.MaxPlayers != 10 || len(g.Players) != 0 {
		t.Fatalf("publik info %d %+v", r.status, g)
	}
	if strings.Contains(string(r.body), cg.HostKey) {
		t.Fatal("spelledarnyckeln läcker i publik info")
	}
	if r := e.client().do("GET", "/api/games/ABCDEF", nil); r.status != 404 {
		t.Fatalf("okänt spel gav %d", r.status)
	}
	if r := e.client().do("GET", "/api/games/x", nil); r.status != 404 {
		t.Fatalf("ogiltig kod gav %d", r.status)
	}
}

func TestCreateGameValidation(t *testing.T) {
	e := idNewEnv(t)
	c := e.client()
	bad := []func(m map[string]any){
		func(m map[string]any) { m["name"] = "  " },
		func(m map[string]any) { m["name"] = strings.Repeat("a", 61) },
		func(m map[string]any) { m["difficulty"] = "lätt" },
		func(m map[string]any) { m["theme"] = "halloween" },
		func(m map[string]any) { m["endsAt"] = m["startsAt"] },
		func(m map[string]any) { m["goalCount"] = 0 },
		func(m map[string]any) { m["goalCount"] = 101 },
		func(m map[string]any) { m["endsAt"] = time.Now().Add(90 * 24 * time.Hour).Format(time.RFC3339) },
		func(m map[string]any) { m["extra"] = true },
	}
	for i, f := range bad {
		m := idGameReq()
		f(m)
		if r := c.do("POST", "/api/games", m); r.status != 400 {
			t.Errorf("fall %d: %d %s", i, r.status, r.body)
		}
	}
	m := idGameReq()
	m["theme"] = "christmas"
	m["goalCount"] = 5
	if r := c.do("POST", "/api/games", m); r.status != 201 {
		t.Fatalf("giltigt spel: %d %s", r.status, r.body)
	}
}

func TestOriginCheck(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	for _, path := range []string{"/api/games", "/api/games/" + cg.Code + "/players", "/api/games/" + cg.Code + "/login"} {
		req, _ := http.NewRequest("POST", e.srv.URL+path, strings.NewReader("{}"))
		req.Header.Set("Origin", "https://evil.example")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != http.StatusForbidden {
			t.Errorf("%s från annan origin gav %d", path, res.StatusCode)
		}
	}
}

func TestJoinAndMe(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	kalle := e.client()
	r := kalle.join(cg.Code, "  Kalle ", "1234")
	if r.status != http.StatusCreated {
		t.Fatalf("gå med: %d %s", r.status, r.body)
	}
	var s SessionResponseDTO
	r.decode(t, &s)
	if s.Me.Player.Name != "Kalle" || s.Me.GameCode != cg.Code || s.Me.Player.IsHost || s.Me.Player.Avatar.Hat != "santa" {
		t.Fatalf("session %+v", s)
	}
	if !strings.HasPrefix(s.PersonalURL, "https://missions.tootit.se/p/"+cg.Code+"#") {
		t.Fatalf("personlig länk %q", s.PersonalURL)
	}
	sc := r.header.Get("Set-Cookie")
	for _, want := range []string{"fsm_" + cg.Code + "=", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=31536000", "Path=/"} {
		if !strings.Contains(sc, want) {
			t.Errorf("cookie saknar %q: %s", want, sc)
		}
	}
	// httptest-servern kör http, så Secure-cookien skickas inte av cookieburken.
	// Sätt den för hand som webbläsaren gör över https.
	token := strings.SplitN(s.PersonalURL, "#", 2)[1]
	me := e.client()
	me.http.Jar.SetCookies(idURL(e.srv.URL), []*http.Cookie{{Name: "fsm_" + cg.Code, Value: token}})
	r = me.do("GET", "/api/games/"+cg.Code+"/me", nil)
	var m MeDTO
	r.decode(t, &m)
	if r.status != 200 || m.Player.ID != s.Me.Player.ID {
		t.Fatalf("me: %d %s", r.status, r.body)
	}
	// Token sparas bara som hash, PIN bara som argon2id.
	var th []byte
	var ph string
	_ = e.api.DB.QueryRow(context.Background(), "SELECT token_hash, pin_hash FROM players WHERE id=$1", s.Me.Player.ID).Scan(&th, &ph)
	if len(th) != 32 || !strings.HasPrefix(ph, "$argon2id$") || strings.Contains(ph, "1234") {
		t.Fatal("token eller PIN sparas inte hashat")
	}
	// Utan cookie, med fel cookie, och med cookie från ett annat spel.
	if r := e.client().do("GET", "/api/games/"+cg.Code+"/me", nil); r.status != 401 {
		t.Fatalf("utan cookie: %d", r.status)
	}
	_, cg2 := e.createGame()
	other := e.client()
	other.http.Jar.SetCookies(idURL(e.srv.URL), []*http.Cookie{{Name: "fsm_" + cg2.Code, Value: token}})
	if r := other.do("GET", "/api/games/"+cg2.Code+"/me", nil); r.status != 401 {
		t.Fatalf("token från annat spel: %d", r.status)
	}

	// Dubblettnamn (skiftlägesokänsligt).
	if r := e.client().join(cg.Code, "KALLE", "1111"); r.status != http.StatusConflict {
		t.Fatalf("dubblettnamn: %d %s", r.status, r.body)
	}
	// Ogiltig inmatning.
	for _, tc := range []struct{ name, pin string }{{"", "1234"}, {"Lisa", "12"}, {"Lisa", "abcd"}, {strings.Repeat("x", 31), "1234"}, {"Li\x00sa", "1234"}} {
		if r := e.client().join(cg.Code, tc.name, tc.pin); r.status != 400 {
			t.Errorf("%q/%q gav %d", tc.name, tc.pin, r.status)
		}
	}
	bad := e.client().do("POST", "/api/games/"+cg.Code+"/players", map[string]any{"name": "Lisa", "pin": "1234", "avatar": map[string]string{"color": "<script>"}})
	if bad.status != 400 {
		t.Fatalf("ogiltig avatar: %d", bad.status)
	}

	// Publik info visar deltagaren, utan PIN eller token.
	r = e.client().do("GET", "/api/games/"+cg.Code, nil)
	if !strings.Contains(string(r.body), "Kalle") || strings.Contains(string(r.body), "argon2") || strings.Contains(string(r.body), token) {
		t.Fatalf("publik info: %s", r.body)
	}
}

func TestJoinLimitsAndPhases(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	for i := 0; i < MaxPlayers; i++ {
		if r := e.client().join(cg.Code, "Deltagare "+string(rune('A'+i)), "1234"); r.status != 201 {
			t.Fatalf("deltagare %d: %d %s", i, r.status, r.body)
		}
	}
	if r := e.client().join(cg.Code, "Elva", "1234"); r.status != http.StatusConflict {
		t.Fatalf("elfte deltagaren: %d", r.status)
	}

	// Sent inträde i active går bra, i judging inte.
	_, cg2 := e.createGame()
	ctx := context.Background()
	_, _ = e.api.DB.Exec(ctx, "UPDATE games SET phase='active' WHERE code=$1", cg2.Code)
	var hookCalled bool
	e.api.OnJoin = func(_ context.Context, _ pgx.Tx, g sqlc.Game, p sqlc.Player) error {
		hookCalled = g.Code == cg2.Code && p.Name == "Sen"
		return nil
	}
	if r := e.client().join(cg2.Code, "Sen", "1234"); r.status != 201 || !hookCalled {
		t.Fatalf("sent inträde: %d %s hook=%v", r.status, r.body, hookCalled)
	}
	e.api.OnJoin = nil
	_, _ = e.api.DB.Exec(ctx, "UPDATE games SET phase='judging' WHERE code=$1", cg2.Code)
	if r := e.client().join(cg2.Code, "Försent", "1234"); r.status != http.StatusConflict {
		t.Fatalf("gå med i judging: %d", r.status)
	}
	// Efter slutdatum går det inte heller, även om fasen fortfarande är active.
	_, _ = e.api.DB.Exec(ctx, "UPDATE games SET phase='active', starts_at=now()-interval '2 days', ends_at=now()-interval '1 minute' WHERE code=$1", cg2.Code)
	if r := e.client().join(cg2.Code, "Försent", "1234"); r.status != http.StatusConflict {
		t.Fatalf("gå med efter slutdatum: %d", r.status)
	}
}

func TestHostJoinsAsPlayer(t *testing.T) {
	e := idNewEnv(t)
	host, cg := e.createGame()
	r := host.do("POST", "/api/games/"+cg.Code+"/players", map[string]any{
		"name": "Filippa", "pin": "4321", "avatar": map[string]string{"color": "pink"}, "hostKey": cg.HostKey,
	})
	var s SessionResponseDTO
	r.decode(t, &s)
	if r.status != 201 || !s.Me.Player.IsHost {
		t.Fatalf("spelledaren går med: %d %s", r.status, r.body)
	}
	// Deltagartoken är skild från spelledarnyckeln.
	if strings.Contains(s.PersonalURL, cg.HostKey) {
		t.Fatal("deltagartoken är spelledarnyckeln")
	}
	r = e.client().do("POST", "/api/games/"+cg.Code+"/players", map[string]any{
		"name": "Lurig", "pin": "1111", "avatar": map[string]string{"color": "red"}, "hostKey": "fel",
	})
	if r.status != 401 {
		t.Fatalf("fel spelledarnyckel: %d", r.status)
	}
	r = host.do("POST", "/api/games/"+cg.Code+"/players", map[string]any{
		"name": "Filippa2", "pin": "4321", "avatar": map[string]string{"color": "pink"}, "hostKey": cg.HostKey,
	})
	if r.status != http.StatusConflict {
		t.Fatalf("två spelledare: %d", r.status)
	}
}

func TestLoginAndRateLimit(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	r := e.client().join(cg.Code, "Kalle", "1234")
	var first SessionResponseDTO
	r.decode(t, &first)
	oldToken := strings.SplitN(first.PersonalURL, "#", 2)[1]

	phone := e.client()
	r = phone.do("POST", "/api/games/"+cg.Code+"/login", map[string]string{"name": "kalle", "pin": "1234"})
	var s SessionResponseDTO
	r.decode(t, &s)
	if r.status != 200 || s.Me.Player.ID != first.Me.Player.ID || !strings.Contains(r.header.Get("Set-Cookie"), "fsm_"+cg.Code+"=") {
		t.Fatalf("inloggning: %d %s", r.status, r.body)
	}
	newToken := strings.SplitN(s.PersonalURL, "#", 2)[1]
	if newToken == oldToken {
		t.Fatal("token byttes inte vid inloggning")
	}
	// Den gamla länken slutar fungera, den nya fungerar.
	if r := e.client().do("POST", "/api/games/"+cg.Code+"/session", map[string]string{"token": oldToken}); r.status != 401 {
		t.Fatalf("gammal token: %d", r.status)
	}
	if r := e.client().do("POST", "/api/games/"+cg.Code+"/session", map[string]string{"token": newToken}); r.status != 200 {
		t.Fatalf("ny token: %d %s", r.status, r.body)
	}

	// Fem fel ger spärr, även för rätt PIN, men bara för det spelet och den IP:n.
	for i := 0; i < loginMaxFailures; i++ {
		if r := phone.do("POST", "/api/games/"+cg.Code+"/login", map[string]string{"name": "Kalle", "pin": "0000"}); r.status != 401 {
			t.Fatalf("fel PIN %d: %d", i, r.status)
		}
	}
	r = phone.do("POST", "/api/games/"+cg.Code+"/login", map[string]string{"name": "Kalle", "pin": "1234"})
	if r.status != http.StatusTooManyRequests || r.header.Get("Retry-After") == "" {
		t.Fatalf("spärr: %d", r.status)
	}
	// Okänt namn ger samma svar som fel PIN.
	_, cg2 := e.createGame()
	r = phone.do("POST", "/api/games/"+cg2.Code+"/login", map[string]string{"name": "Ingen", "pin": "1234"})
	if r.status != 401 {
		t.Fatalf("okänt namn: %d", r.status)
	}
	var er ErrorDTO
	r.decode(t, &er)
	if er.Message != "Fel namn eller PIN." {
		t.Fatalf("meddelande %q", er.Message)
	}
}

func TestSessionFromLinkWrongGame(t *testing.T) {
	e := idNewEnv(t)
	_, cg := e.createGame()
	_, cg2 := e.createGame()
	r := e.client().join(cg.Code, "Kalle", "1234")
	var s SessionResponseDTO
	r.decode(t, &s)
	token := strings.SplitN(s.PersonalURL, "#", 2)[1]
	if r := e.client().do("POST", "/api/games/"+cg2.Code+"/session", map[string]string{"token": token}); r.status != 401 {
		t.Fatalf("token i fel spel: %d", r.status)
	}
	if r := e.client().do("POST", "/api/games/"+cg.Code+"/session", map[string]string{"token": ""}); r.status != 401 {
		t.Fatalf("tom token: %d", r.status)
	}
}
