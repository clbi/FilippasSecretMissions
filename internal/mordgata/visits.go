package mordgata

import (
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

// Besöksstatistik för /master: IP, plats och aktiv tid per spelare och dag.
// IP-adresser är personuppgifter och sparas bara i visitRetention.
// VisitRetentionDays är hur länge besök (med IP) sparas.
const VisitRetentionDays = 90

const (
	visitRetention = VisitRetentionDays * 24 * time.Hour
	purgeEvery     = time.Hour
	maxHeaderLen   = 64
)

type visitPurger struct {
	mu   sync.Mutex
	last time.Time
}

// recordVisit sparar ett anrop från spelaren. Fel loggas men stoppar inte anropet.
func (h *Handler) recordVisit(r *http.Request, p sqlc.MysteryPlayer) {
	now := h.now()
	ip, country, region, city := visitorInfo(r)
	err := h.q.RecordMysteryVisit(r.Context(), sqlc.RecordMysteryVisitParams{
		PlayerID: p.ID,
		Day:      pgtype.Date{Time: h.today(), Valid: true},
		Ip:       ip,
		Country:  country,
		Region:   region,
		City:     city,
		Now:      now,
	})
	if err != nil {
		slog.Warn("mordgata: kunde inte spara besök", "err", err)
	}

	h.purger.mu.Lock()
	due := now.Sub(h.purger.last) >= purgeEvery
	if due {
		h.purger.last = now
	}
	h.purger.mu.Unlock()
	if due {
		if err := h.q.DeleteOldMysteryVisits(r.Context(), now.Add(-visitRetention)); err != nil {
			slog.Warn("mordgata: kunde inte gallra besök", "err", err)
		}
	}
}

// ping är telefonens hjärtslag (varje minut medan den är öppen). Utan spelare
// görs ingenting, så ett hjärtslag skapar aldrig en ny spelare.
func (h *Handler) ping(w http.ResponseWriter, r *http.Request) {
	// player sparar besöket när spelaren finns.
	if _, _, err := h.player(r); err != nil {
		internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// visitorInfo returnerar klientens IP och plats. Bakom Cloudflare (anropet kommer
// via den lokala proxyn) används CF-Connecting-IP och Cloudflares platshuvuden.
func visitorInfo(r *http.Request) (ip, country, region, city string) {
	ip = auth.ClientIP(r)
	if fromLocalProxy(r) {
		if cf := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); net.ParseIP(cf) != nil {
			ip = cf
		}
		country = cleanHeader(r.Header.Get("CF-IPCountry"))
		if country == "XX" || country == "T1" {
			country = ""
		}
		region = cleanHeader(r.Header.Get("CF-Region"))
		city = cleanHeader(r.Header.Get("CF-IPCity"))
	}
	return ip, country, region, city
}

func fromLocalProxy(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	addr := net.ParseIP(host)
	return addr != nil && (addr.IsLoopback() || addr.IsPrivate())
}

func cleanHeader(s string) string {
	s = strings.TrimSpace(s)
	if len(s) > maxHeaderLen {
		s = s[:maxHeaderLen]
	}
	return strings.ToValidUTF8(s, "")
}
