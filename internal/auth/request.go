package auth

import (
	"net"
	"net/http"
	"net/url"
	"strings"
)

// SameOrigin skyddar mot CSRF (plan avsnitt 4): ändrande anrop (allt utom GET,
// HEAD och OPTIONS) måste komma från appens egen origin. Origin jämförs mot
// baseURL och mot värden i anropet. Saknas Origin (t.ex. curl) godtas anropet
// om inte Sec-Fetch-Site säger att det kommer från en annan webbplats.
func SameOrigin(r *http.Request, baseURL string) bool {
	switch r.Method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return true
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return r.Header.Get("Sec-Fetch-Site") != "cross-site"
	}
	o, err := url.Parse(origin)
	if err != nil || o.Host == "" {
		return false
	}
	if b, err := url.Parse(baseURL); err == nil && b.Host != "" &&
		strings.EqualFold(o.Scheme, b.Scheme) && strings.EqualFold(o.Host, b.Host) {
		return true
	}
	return strings.EqualFold(o.Host, r.Host)
}

// ClientIP returnerar klientens IP. Kommer anropet från en lokal adress (Caddy
// framför appen) används sista adressen i X-Forwarded-For, som proxyn själv lagt till.
func ClientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(host)
	if ip != nil && (ip.IsLoopback() || ip.IsPrivate()) {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			parts := strings.Split(xff, ",")
			if last := strings.TrimSpace(parts[len(parts)-1]); net.ParseIP(last) != nil {
				return last
			}
		}
	}
	return host
}

// BearerToken plockar ut token ur `Authorization: Bearer <token>`.
func BearerToken(r *http.Request) string {
	h := r.Header.Get("Authorization")
	const prefix = "bearer "
	if len(h) > len(prefix) && strings.EqualFold(h[:len(prefix)], prefix) {
		return strings.TrimSpace(h[len(prefix):])
	}
	return ""
}

// CookieName är namnet på deltagarcookien för ett spel.
func CookieName(code string) string { return "fsm_" + code }
