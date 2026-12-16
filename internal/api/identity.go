package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/game"
)

// Ström D (spel & identitet) äger den här filen.
//
// Identitet utan konton (ADR 0002):
//   - Deltagare: slumpad token i HttpOnly-cookien fsm_<KOD>. Bara SHA-256 sparas.
//   - Byte av telefon: namn + PIN (argon2id), max 5 misslyckade försök per spel
//     och IP på 15 minuter. Ny inloggning byter token, så den gamla enheten loggas ut.
//   - Personlig länk /p/KOD#<token> byts mot cookie via POST .../session.
//   - Spelledare: Authorization: Bearer <spelledarnyckel>, skild från deltagartoken.
//   - Alla ändrande anrop kräver samma Origin (CSRF-skydd utöver SameSite=Lax).

const (
	cookieMaxAge     = 365 * 24 * time.Hour
	loginMaxFailures = 5
	loginWindow      = 15 * time.Minute
	createMaxPerHour = 30
)

// limits håller hastighetsbegränsningarna. Skapas vid första användning så att
// API-värden byggda utan New (t.ex. i tester) fungerar.
type limits struct {
	once   sync.Once
	login  *auth.Limiter
	create *auth.Limiter
}

func (l *limits) init() {
	l.once.Do(func() {
		l.login = auth.NewLimiter(loginMaxFailures, loginWindow)
		l.create = auth.NewLimiter(createMaxPerHour, time.Hour)
	})
}

func (a *API) loginLimiter() *auth.Limiter  { a.limits.init(); return a.limits.login }
func (a *API) createLimiter() *auth.Limiter { a.limits.init(); return a.limits.create }

// withGame slår upp spelet från {code} och avvisar ändrande anrop från annan origin.
func (a *API) withGame(h http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !auth.SameOrigin(r, a.Cfg.BaseURL) {
			writeError(w, http.StatusForbidden, "Anropet kom från fel webbplats.")
			return
		}
		code := strings.ToUpper(r.PathValue("code"))
		if !auth.ValidGameCode(code) {
			writeError(w, http.StatusNotFound, "Det finns inget spel med den koden.")
			return
		}
		g, err := a.Q.GetGameByCode(r.Context(), code)
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "Det finns inget spel med den koden.")
			return
		}
		if err != nil {
			internalError(w, r, err)
			return
		}
		ctx := WithGame(r.Context(), g)
		// Inloggad deltagare läggs i context om cookien finns (valfritt), så att
		// t.ex. /stats kan visa egna siffror. withPlayer kräver den.
		if c, err := r.Cookie(auth.CookieName(g.Code)); err == nil && c.Value != "" {
			p, err := a.Q.GetPlayerByTokenHash(ctx, auth.HashToken(c.Value))
			if err == nil && p.GameID == g.ID {
				ctx = WithPlayer(ctx, p)
			} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
				internalError(w, r, err)
				return
			}
		}
		h(w, r.WithContext(ctx))
	})
}

// withPlayer kräver deltagarcookie `fsm_<KOD>` som hör till spelet.
func (a *API) withPlayer(h http.HandlerFunc) http.Handler {
	return a.withGame(func(w http.ResponseWriter, r *http.Request) {
		g, _ := GameFrom(r.Context())
		if _, ok := PlayerFrom(r.Context()); ok {
			h(w, r)
			return
		}
		if c, err := r.Cookie(auth.CookieName(g.Code)); err != nil || c.Value == "" {
			writeError(w, http.StatusUnauthorized, "Du är inte med i det här spelet än.")
			return
		}
		writeError(w, http.StatusUnauthorized, "Du är inte inloggad. Logga in med ditt namn och din PIN.")
	})
}

// withHost kräver `Authorization: Bearer <spelledarnyckel>`.
func (a *API) withHost(h http.HandlerFunc) http.Handler {
	return a.withGame(func(w http.ResponseWriter, r *http.Request) {
		g, _ := GameFrom(r.Context())
		key := auth.BearerToken(r)
		if key == "" || !auth.TokenMatches(key, g.HostKeyHash) {
			writeError(w, http.StatusUnauthorized, "Bara spelledaren får göra det här.")
			return
		}
		h(w, r)
	})
}

type joinRequest struct {
	Name    string    `json:"name"`
	Avatar  AvatarDTO `json:"avatar"`
	PIN     string    `json:"pin"`
	HostKey string    `json:"hostKey,omitempty"`
}

type loginRequest struct {
	Name string `json:"name"`
	PIN  string `json:"pin"`
}

type sessionRequest struct {
	Token string `json:"token"`
}

// joinGame: POST /api/games/{code}/players. Går att gå med i lobby och, för sena
// deltagare, i fasen active fram till slutdatum. Max MaxPlayers deltagare.
func (a *API) joinGame(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	var req joinRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	name, msg := cleanName(req.Name, 30)
	if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	if !auth.ValidPIN(req.PIN) {
		writeError(w, http.StatusBadRequest, "PIN ska vara fyra siffror.")
		return
	}
	if msg := validAvatar(req.Avatar); msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	isHost := false
	if req.HostKey != "" {
		if !auth.TokenMatches(req.HostKey, g.HostKeyHash) {
			writeError(w, http.StatusUnauthorized, "Spelledarnyckeln stämmer inte.")
			return
		}
		isHost = true
	}
	avatar, _ := json.Marshal(req.Avatar)
	pinHash := auth.HashPIN(req.PIN) // dyrt: görs före transaktionen
	token := auth.NewToken()

	var p sqlc.Player
	var count int64
	status, msg, err := a.inTx(r.Context(), func(tx pgx.Tx) (int, string, error) {
		q := a.Q.WithTx(tx)
		cur, err := q.GetGameForUpdate(r.Context(), g.ID)
		if err != nil {
			return 0, "", err
		}
		g = cur
		switch game.Phase(g.Phase) {
		case game.PhaseLobby, game.PhaseActive:
		default:
			return http.StatusConflict, "Spelet har redan slutat, det går inte att gå med längre.", nil
		}
		if !a.Now().Before(g.EndsAt) {
			return http.StatusConflict, "Spelet har redan slutat, det går inte att gå med längre.", nil
		}
		n, err := q.CountPlayers(r.Context(), g.ID)
		if err != nil {
			return 0, "", err
		}
		if n >= MaxPlayers {
			return http.StatusConflict, "Spelet är fullt (max 10 deltagare).", nil
		}
		if isHost {
			has, err := q.HasHostPlayer(r.Context(), g.ID)
			if err != nil {
				return 0, "", err
			}
			if has {
				return http.StatusConflict, "Spelledaren är redan med i spelet.", nil
			}
		}
		p, err = q.CreatePlayer(r.Context(), sqlc.CreatePlayerParams{
			GameID:    g.ID,
			Name:      name,
			Avatar:    avatar,
			PinHash:   pinHash,
			TokenHash: auth.HashToken(token),
			IsHost:    isHost,
		})
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return http.StatusConflict, "Det namnet är redan taget i spelet. Välj ett annat.", nil
		}
		if err != nil {
			return 0, "", err
		}
		if a.OnJoin != nil {
			if err := a.OnJoin(r.Context(), tx, g, p); err != nil {
				return 0, "", err
			}
		}
		count = n + 1
		return 0, "", nil
	})
	if err != nil {
		internalError(w, r, err)
		return
	}
	if status != 0 {
		writeError(w, status, msg)
		return
	}
	a.Events.Publish(g.ID, "players", map[string]int64{"count": count})
	a.setSession(w, g, p, token, http.StatusCreated)
}

// login: POST /api/games/{code}/login med namn och PIN, för byte av telefon.
func (a *API) login(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	key := g.Code + "|" + auth.ClientIP(r)
	if a.loginLimiter().Blocked(key) {
		w.Header().Set("Retry-After", "900")
		writeError(w, http.StatusTooManyRequests, "För många försök. Vänta en kvart och försök igen.")
		return
	}
	var req loginRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	name := strings.TrimSpace(req.Name)
	var p sqlc.Player
	var hash string
	if name != "" && utf8.RuneCountInString(name) <= 30 && auth.ValidPIN(req.PIN) {
		var err error
		p, err = a.Q.GetPlayerByName(r.Context(), sqlc.GetPlayerByNameParams{GameID: g.ID, Name: name})
		switch {
		case err == nil:
			hash = p.PinHash
		case !errors.Is(err, pgx.ErrNoRows):
			internalError(w, r, err)
			return
		}
	}
	// VerifyPIN tar lika lång tid även när deltagaren saknas (tom hash).
	if !auth.VerifyPIN(req.PIN, hash) {
		a.loginLimiter().Add(key)
		writeError(w, http.StatusUnauthorized, "Fel namn eller PIN.")
		return
	}
	a.loginLimiter().Reset(key)
	token := auth.NewToken()
	if err := a.Q.SetPlayerTokenHash(r.Context(), sqlc.SetPlayerTokenHashParams{ID: p.ID, TokenHash: auth.HashToken(token)}); err != nil {
		internalError(w, r, err)
		return
	}
	a.setSession(w, g, p, token, http.StatusOK)
}

// sessionFromLink: POST /api/games/{code}/session byter den personliga länkens
// token mot en cookie (t.ex. på en ny telefon eller i en annan webbläsare).
func (a *API) sessionFromLink(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	var req sessionRequest
	if err := decodeJSON(w, r, &req); err != nil || req.Token == "" || len(req.Token) > 100 {
		writeError(w, http.StatusUnauthorized, "Länken fungerar inte längre. Logga in med ditt namn och din PIN.")
		return
	}
	p, err := a.Q.GetPlayerByTokenHash(r.Context(), auth.HashToken(req.Token))
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && p.GameID != g.ID) {
		writeError(w, http.StatusUnauthorized, "Länken fungerar inte längre. Logga in med ditt namn och din PIN.")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	a.setSession(w, g, p, req.Token, http.StatusOK)
}

// getMe: GET /api/games/{code}/me.
func (a *API) getMe(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	p, _ := PlayerFrom(r.Context())
	writeJSON(w, http.StatusOK, MeDTO{Player: toPlayerPublic(p), GameCode: g.Code})
}

// setSession sätter deltagarcookien och svarar med SessionResponse.
func (a *API) setSession(w http.ResponseWriter, g sqlc.Game, p sqlc.Player, token string, status int) {
	http.SetCookie(w, &http.Cookie{
		Name:     auth.CookieName(g.Code),
		Value:    token,
		Path:     "/",
		MaxAge:   int(cookieMaxAge / time.Second),
		HttpOnly: true,
		Secure:   a.Cfg.SecureCookies,
		SameSite: http.SameSiteLaxMode,
	})
	writeJSON(w, status, SessionResponseDTO{
		Me:          MeDTO{Player: toPlayerPublic(p), GameCode: g.Code},
		PersonalURL: a.publicURL("/p/" + g.Code + "#" + token),
	})
}

// toPlayerPublic bygger den publika bilden av en deltagare. Använd den överallt
// där en deltagare visas för andra.
func toPlayerPublic(p sqlc.Player) PlayerPublicDTO {
	return PlayerPublicDTO{ID: p.ID, Name: p.Name, Avatar: parseAvatar(p.Avatar), IsHost: p.IsHost}
}

func parseAvatar(b []byte) AvatarDTO {
	var av AvatarDTO
	_ = json.Unmarshal(b, &av)
	if av.Color == "" {
		av.Color = "blue"
	}
	return av
}

// publicURL bygger en absolut länk från BaseURL.
func (a *API) publicURL(path string) string {
	return strings.TrimRight(a.Cfg.BaseURL, "/") + path
}

// inTx kör f i en transaktion. f returnerar (status, meddelande, fel): status
// skilt från 0 betyder ett fel som ska visas för användaren och rullar tillbaka.
func (a *API) inTx(ctx context.Context, f func(pgx.Tx) (int, string, error)) (int, string, error) {
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		return 0, "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	status, msg, err := f(tx)
	if err != nil || status != 0 {
		return status, msg, err
	}
	return 0, "", tx.Commit(ctx)
}

// cleanName tar bort blanksteg runt namnet och kontrollerar längd och tecken.
func cleanName(s string, max int) (string, string) {
	s = strings.TrimSpace(s)
	if s == "" {
		return "", "Skriv ett namn."
	}
	if utf8.RuneCountInString(s) > max {
		return "", "Namnet är för långt."
	}
	for _, r := range s {
		if unicode.IsControl(r) || r == utf8.RuneError {
			return "", "Namnet innehåller otillåtna tecken."
		}
	}
	return s, ""
}

func validAvatar(av AvatarDTO) string {
	if !isSlug(av.Color, true) || !isSlug(av.Hat, false) {
		return "Välj en färg och en hatt till din figur."
	}
	if utf8.RuneCountInString(av.Emoji) > 16 {
		return "Emojin är för lång."
	}
	for _, r := range av.Emoji {
		if unicode.IsControl(r) {
			return "Emojin innehåller otillåtna tecken."
		}
	}
	return ""
}

// isSlug: 1–20 tecken a–z, 0–9 och bindestreck (namn ur designsystemet).
func isSlug(s string, required bool) bool {
	if s == "" {
		return !required
	}
	if len(s) > 20 {
		return false
	}
	for _, r := range s {
		if !(r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r == '-') {
			return false
		}
	}
	return true
}

// internalError loggar felet och svarar 500 utan detaljer.
func internalError(w http.ResponseWriter, r *http.Request, err error) {
	slog.Error("api", "method", r.Method, "path", r.URL.Path, "err", err)
	writeError(w, http.StatusInternalServerError, "Något gick fel. Försök igen.")
}
