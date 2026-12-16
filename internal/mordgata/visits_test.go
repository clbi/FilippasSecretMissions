package mordgata_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/clbi/FilippasSecretMissions/internal/mordgata"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

func TestVisitsRecordIPPlaceAndActiveTime(t *testing.T) {
	pool := testdb.New(t)
	h := mordgata.New(pool, "https://missions.tootit.se", true)
	now := time.Date(2026, 12, 19, 18, 0, 0, 0, time.UTC)
	h.SetClock(func() time.Time { return now })
	mux := http.NewServeMux()
	h.Register(mux)

	var cookie *http.Cookie
	send := func(method, path string, viaProxy bool) int {
		req := httptest.NewRequest(method, path, nil)
		req.Header.Set("Origin", "https://missions.tootit.se")
		if viaProxy {
			// Cloudflare → Caddy (lokal adress) → appen.
			req.RemoteAddr = "192.168.200.3:5555"
			req.Header.Set("X-Forwarded-For", "172.70.1.1")
			req.Header.Set("CF-Connecting-IP", "198.51.100.7")
			req.Header.Set("CF-IPCountry", "SE")
			req.Header.Set("CF-IPCity", "Göteborg")
			req.Header.Set("CF-Region", "Västra Götaland")
		} else {
			// Direkt från internet: Cloudflare-huvuden kan vara förfalskade.
			req.RemoteAddr = "203.0.113.9:5555"
			req.Header.Set("CF-Connecting-IP", "10.9.9.9")
			req.Header.Set("CF-IPCountry", "US")
		}
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		for _, c := range rec.Result().Cookies() {
			if c.Name == "fsm_mordgata" {
				cookie = c
			}
		}
		return rec.Code
	}

	// Hjärtslag utan spelare skapar ingenting.
	if code := send("POST", "/api/mordgata/ping", true); code != http.StatusNoContent {
		t.Fatalf("ping utan spelare: %d", code)
	}
	var n int
	_ = pool.QueryRow(context.Background(), "SELECT count(*) FROM mystery_players").Scan(&n)
	if n != 0 {
		t.Fatalf("ping skapade %d spelare", n)
	}

	if code := send("POST", "/api/mordgata/start", true); code != http.StatusOK {
		t.Fatalf("start: %d", code)
	}
	for range 3 {
		now = now.Add(60 * time.Second)
		send("POST", "/api/mordgata/ping", true)
	}
	// En lång paus räknas inte som speltid.
	now = now.Add(20 * time.Minute)
	send("POST", "/api/mordgata/ping", true)
	now = now.Add(30 * time.Second)
	send("GET", "/api/mordgata/state", true)
	send("GET", "/api/mordgata/state", false)

	type row struct {
		ip, country, region, city string
		active, requests          int
	}
	rows, err := pool.Query(context.Background(), "SELECT ip, country, region, city, active_seconds, requests FROM mystery_visits ORDER BY ip")
	if err != nil {
		t.Fatal(err)
	}
	var got []row
	for rows.Next() {
		var r row
		if err := rows.Scan(&r.ip, &r.country, &r.region, &r.city, &r.active, &r.requests); err != nil {
			t.Fatal(err)
		}
		got = append(got, r)
	}
	if len(got) != 2 {
		t.Fatalf("besök: %+v", got)
	}
	cf := row{"198.51.100.7", "SE", "Västra Götaland", "Göteborg", 3*60 + 30, 6}
	direct := row{"203.0.113.9", "", "", "", 0, 1}
	if got[0] != cf || got[1] != direct {
		t.Fatalf("besök: %+v, vill ha %+v och %+v", got, cf, direct)
	}

	// Gamla besök gallras (körs högst en gång i timmen).
	now = now.Add(91 * 24 * time.Hour)
	send("GET", "/api/mordgata/state", false)
	_ = pool.QueryRow(context.Background(), "SELECT count(*) FROM mystery_visits WHERE ip = '198.51.100.7'").Scan(&n)
	if n != 0 {
		t.Fatalf("gamla besök kvar: %d", n)
	}
}
