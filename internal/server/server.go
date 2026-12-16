// Package server sätter ihop HTTP-servern: säkerhetshuvuden, API, hälsokontroll
// och den inbäddade React-appen (med SPA-fallback till index.html).
package server

import (
	"io/fs"
	"net/http"
	"path"
	"strings"

	"github.com/clbi/FilippasSecretMissions/internal/api"
	"github.com/clbi/FilippasSecretMissions/internal/master"
	"github.com/clbi/FilippasSecretMissions/internal/mordgata"
	"github.com/clbi/FilippasSecretMissions/web"
)

// Strikt CSP: inga externa skript, stilar, bilder eller anslutningar.
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
	"img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; " +
	"object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"

// New returnerar hela applikationens http.Handler.
func New(a *api.API, health http.HandlerFunc) http.Handler {
	mux := http.NewServeMux()
	a.Register(mux)
	mordgata.New(a.DB, a.Cfg.BaseURL, a.Cfg.SecureCookies).Register(mux)
	master.New(a.DB, master.Config{
		Email:         a.Cfg.MasterEmail,
		PasswordHash:  a.Cfg.MasterPasswordHash,
		BaseURL:       a.Cfg.BaseURL,
		SecureCookies: a.Cfg.SecureCookies,
	}).Register(mux)
	mux.HandleFunc("GET /healthz", health)
	mux.Handle("/", spa())
	return securityHeaders(mux)
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}

// spa serverar web/dist och faller tillbaka till index.html för klientrutter.
func spa() http.Handler {
	dist, err := fs.Sub(web.Dist, "dist")
	if err != nil {
		panic(err)
	}
	files := http.FileServer(http.FS(dist))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		p := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if p != "" {
			if st, err := fs.Stat(dist, p); err == nil && !st.IsDir() {
				if strings.HasPrefix(p, "assets/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
				files.ServeHTTP(w, r)
				return
			}
		}
		index, err := fs.ReadFile(dist, "index.html")
		if err != nil {
			http.Error(w, "Frontend är inte byggd (kör npm run build i web/).", http.StatusServiceUnavailable)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(index)
	})
}
