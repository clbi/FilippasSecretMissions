package auth

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestNewGameCode(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 1000; i++ {
		c := NewGameCode()
		if !ValidGameCode(c) {
			t.Fatalf("ogiltig kod %q", c)
		}
		if strings.ContainsAny(c, "IO01") {
			t.Fatalf("förväxlingsbart tecken i %q", c)
		}
		seen[c] = true
	}
	if len(seen) < 990 {
		t.Fatalf("för många dubbletter: %d unika", len(seen))
	}
	for _, bad := range []string{"", "ABCDE", "ABCDEFG", "abcdef", "ABCDE1", "ABCDEO"} {
		if ValidGameCode(bad) {
			t.Errorf("%q borde vara ogiltig", bad)
		}
	}
}

func TestToken(t *testing.T) {
	a, b := NewToken(), NewToken()
	if a == b || len(a) != 43 {
		t.Fatalf("dålig token %q", a)
	}
	if !TokenMatches(a, HashToken(a)) || TokenMatches(b, HashToken(a)) {
		t.Fatal("TokenMatches fel")
	}
}

func TestPIN(t *testing.T) {
	h := HashPIN("1234")
	if !strings.HasPrefix(h, "$argon2id$v=19$m=19456,t=2,p=1$") {
		t.Fatalf("oväntat format %q", h)
	}
	if h == HashPIN("1234") {
		t.Fatal("saltet saknas")
	}
	if !VerifyPIN("1234", h) {
		t.Fatal("rätt PIN godtogs inte")
	}
	if VerifyPIN("1235", h) || VerifyPIN("1234", "") || VerifyPIN("1234", "skräp") {
		t.Fatal("fel PIN godtogs")
	}
	for pin, ok := range map[string]bool{"0000": true, "9876": true, "123": false, "12345": false, "12a4": false, "": false} {
		if ValidPIN(pin) != ok {
			t.Errorf("ValidPIN(%q) != %v", pin, ok)
		}
	}
}

func TestLimiter(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewLimiter(5, 15*time.Minute)
	l.SetClock(func() time.Time { return now })
	for i := 0; i < 5; i++ {
		if l.Blocked("k") {
			t.Fatalf("spärrad efter %d", i)
		}
		l.Add("k")
	}
	if !l.Blocked("k") || l.Blocked("annan") {
		t.Fatal("gränsen fungerar inte")
	}
	now = now.Add(15*time.Minute + time.Second)
	if l.Blocked("k") {
		t.Fatal("fönstret gick inte ut")
	}
	l.Add("k")
	l.Reset("k")
	if l.Blocked("k") {
		t.Fatal("Reset fungerar inte")
	}
	for i := 0; i < 5; i++ {
		if !l.Allow("a") {
			t.Fatal("Allow nekade för tidigt")
		}
	}
	if l.Allow("a") {
		t.Fatal("Allow släppte igenom för många")
	}
}

func TestSameOrigin(t *testing.T) {
	base := "https://missions.tootit.se"
	cases := []struct {
		method, origin, site, host string
		ok                         bool
	}{
		{"GET", "https://evil.example", "", "missions.tootit.se", true},
		{"POST", "https://missions.tootit.se", "", "missions.tootit.se", true},
		{"POST", "http://localhost:8080", "", "localhost:8080", true},
		{"POST", "https://evil.example", "", "missions.tootit.se", false},
		{"POST", "null", "", "missions.tootit.se", false},
		{"POST", "", "", "missions.tootit.se", true},
		{"POST", "", "cross-site", "missions.tootit.se", false},
		{"PATCH", "https://evil.example", "", "missions.tootit.se", false},
	}
	for _, c := range cases {
		r := httptest.NewRequest(c.method, "http://"+c.host+"/api/games", nil)
		if c.origin != "" {
			r.Header.Set("Origin", c.origin)
		}
		if c.site != "" {
			r.Header.Set("Sec-Fetch-Site", c.site)
		}
		if got := SameOrigin(r, base); got != c.ok {
			t.Errorf("%s origin=%q site=%q: fick %v", c.method, c.origin, c.site, got)
		}
	}
}

func TestClientIP(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "203.0.113.5:1234"
	r.Header.Set("X-Forwarded-For", "1.2.3.4")
	if ClientIP(r) != "203.0.113.5" {
		t.Fatal("litade på X-Forwarded-For från publik adress")
	}
	r.RemoteAddr = "172.18.0.2:1234"
	r.Header.Set("X-Forwarded-For", "9.9.9.9, 198.51.100.7")
	if ClientIP(r) != "198.51.100.7" {
		t.Fatalf("fick %q", ClientIP(r))
	}
}

func TestBearerToken(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.Header.Set("Authorization", "Bearer abc")
	if BearerToken(r) != "abc" {
		t.Fatal("bearer")
	}
	r.Header.Set("Authorization", "Basic abc")
	if BearerToken(r) != "" {
		t.Fatal("basic")
	}
}
