// Package mordgata är backend för mordgåtan bakom dödskallen ("Den sista glöggen").
// Den är helt skild från Secret Missions-spelen: egna tabeller, egen cookie.
//
//   - En anonym spelare skapas vid första anklagelsen och känns igen med en
//     HttpOnly-cookie. Bara SHA-256 av token sparas (samma modell som ADR 0002).
//   - Servern avgör om man redan anklagat någon i dag (svensk tid), så det går
//     inte att fuska genom att ändra datum i telefonen.
//   - Vem som är mördaren och avslöjandet lämnar bara servern efter rätt gissning.
package mordgata

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	_ "time/tzdata" // imagen är distroless utan tidszonsdata
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

const (
	cookieName      = "fsm_mordgata"
	cookieMaxAge    = 2 * 365 * 24 * time.Hour
	maxBody         = 4 << 10
	leaderboardSize = 50
	// Nya spelare per IP och dygn. Utan gräns kunde man skapa 20 spelare och
	// pröva alla misstänkta på en dag.
	newPlayersPerDay = 6
	maxNameLen       = 24
)

var stockholm = mustLoad("Europe/Stockholm")

func mustLoad(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// Handler serverar /api/mordgata/*.
type Handler struct {
	q             *sqlc.Queries
	baseURL       string
	secureCookies bool
	now           func() time.Time
	newPlayers    *auth.Limiter
	purger        visitPurger
}

// New skapar en Handler. db är oftast en *pgxpool.Pool.
func New(db sqlc.DBTX, baseURL string, secureCookies bool) *Handler {
	return &Handler{
		q:             sqlc.New(db),
		baseURL:       baseURL,
		secureCookies: secureCookies,
		now:           time.Now,
		newPlayers:    auth.NewLimiter(newPlayersPerDay, 24*time.Hour),
	}
}

// SetClock byter klocka (för tester).
func (h *Handler) SetClock(now func() time.Time) {
	h.now = now
	h.newPlayers.SetClock(now)
}

// Register kopplar endpoints till mux.
func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/mordgata/state", h.getState)
	mux.HandleFunc("POST /api/mordgata/start", h.sameOrigin(h.start))
	mux.HandleFunc("POST /api/mordgata/ping", h.sameOrigin(h.ping))
	mux.HandleFunc("POST /api/mordgata/guesses", h.sameOrigin(h.accuse))
	mux.HandleFunc("POST /api/mordgata/score", h.sameOrigin(h.submitScore))
	mux.HandleFunc("GET /api/mordgata/leaderboard", h.getLeaderboard)
}

// ---- svarstyper (DTO) ----

type GuessDTO struct {
	SuspectID string    `json:"suspectId"`
	Correct   bool      `json:"correct"`
	At        time.Time `json:"at"`
}

type StateDTO struct {
	Guesses       []GuessDTO `json:"guesses"`
	Solved        bool       `json:"solved"`
	CanGuessToday bool       `json:"canGuessToday"`
	NextGuessAt   time.Time  `json:"nextGuessAt"`
	// Solution skickas bara när gåtan är löst.
	Solution []string `json:"solution,omitempty"`
	// ScoreName är namnet på topplistan, om man skrivit in det.
	ScoreName *string `json:"scoreName,omitempty"`
	// StartedAt är när spelaren öppnade telefonen första gången.
	StartedAt *time.Time `json:"startedAt,omitempty"`
	// SolveSeconds är tiden från start till rätt anklagelse.
	SolveSeconds *int64 `json:"solveSeconds,omitempty"`
}

type AccuseRequest struct {
	SuspectID string `json:"suspectId"`
}

type AccuseResponse struct {
	Correct bool     `json:"correct"`
	State   StateDTO `json:"state"`
}

type ScoreRequest struct {
	Name string `json:"name"`
}

type LeaderboardEntryDTO struct {
	Rank         int       `json:"rank"`
	Name         string    `json:"name"`
	Guesses      int       `json:"guesses"`
	SolvedAt     time.Time `json:"solvedAt"`
	SolveSeconds int64     `json:"solveSeconds"`
}

type LeaderboardDTO struct {
	Entries []LeaderboardEntryDTO `json:"entries"`
}

type errorDTO struct {
	Message string `json:"message"`
}

// ---- handlers ----

func (h *Handler) getState(w http.ResponseWriter, r *http.Request) {
	p, ok, err := h.player(r)
	if err != nil {
		internalError(w, r, err)
		return
	}
	if !ok {
		writeJSON(w, http.StatusOK, h.emptyState())
		return
	}
	st, err := h.state(r, p)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

// start registrerar när spelaren öppnar telefonen första gången (klockan börjar
// gå). Anrop med en befintlig spelare ändrar ingenting.
func (h *Handler) start(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ensurePlayer(w, r)
	if !ok {
		return
	}
	st, err := h.state(r, p)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

// ensurePlayer hämtar spelaren från cookien eller skapar en ny. Vid fel har
// svaret redan skrivits och ok är false.
func (h *Handler) ensurePlayer(w http.ResponseWriter, r *http.Request) (sqlc.MysteryPlayer, bool) {
	p, found, err := h.player(r)
	if err != nil {
		internalError(w, r, err)
		return p, false
	}
	if found {
		return p, true
	}
	if !h.newPlayers.Allow(auth.ClientIP(r)) {
		writeError(w, http.StatusTooManyRequests, "För många nya utredare från samma nätverk i dag. Försök i morgon.")
		return p, false
	}
	token := auth.NewToken()
	p, err = h.q.CreateMysteryPlayer(r.Context(), sqlc.CreateMysteryPlayerParams{
		TokenHash: auth.HashToken(token),
		StartedAt: h.now(),
	})
	if err != nil {
		internalError(w, r, err)
		return p, false
	}
	h.setCookie(w, token)
	h.recordVisit(r, p)
	return p, true
}

func (h *Handler) accuse(w http.ResponseWriter, r *http.Request) {
	var req AccuseRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	if !IsSuspect(req.SuspectID) {
		writeError(w, http.StatusBadRequest, "Den personen finns inte bland de misstänkta.")
		return
	}

	p, ok := h.ensurePlayer(w, r)
	if !ok {
		return
	}

	guesses, err := h.q.ListMysteryGuesses(r.Context(), sqlc.ListMysteryGuessesParams{PlayerID: p.ID, CaseID: CaseID})
	if err != nil {
		internalError(w, r, err)
		return
	}
	today := h.today()
	for _, g := range guesses {
		switch {
		case g.Correct:
			writeError(w, http.StatusConflict, "Du har redan löst gåtan.")
			return
		case g.SuspectID == req.SuspectID:
			writeError(w, http.StatusConflict, "Du har redan anklagat den personen.")
			return
		case dateOf(g.GuessDay).Equal(today):
			writeError(w, http.StatusConflict, "Du har redan anklagat någon i dag. Nästa chans efter midnatt.")
			return
		}
	}

	correct := IsCulprit(req.SuspectID)
	_, err = h.q.CreateMysteryGuess(r.Context(), sqlc.CreateMysteryGuessParams{
		PlayerID:  p.ID,
		CaseID:    CaseID,
		SuspectID: req.SuspectID,
		GuessDay:  pgtype.Date{Time: today, Valid: true},
		Correct:   correct,
		CreatedAt: h.now(),
	})
	if isUniqueViolation(err) {
		// Två anrop samtidigt: det andra stoppas av databasen.
		writeError(w, http.StatusConflict, "Du har redan anklagat någon i dag. Nästa chans efter midnatt.")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	st, err := h.state(r, p)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, AccuseResponse{Correct: correct, State: st})
}

func (h *Handler) submitScore(w http.ResponseWriter, r *http.Request) {
	var req ScoreRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	name, ok := cleanName(req.Name)
	if !ok {
		writeError(w, http.StatusBadRequest, "Skriv ett namn på 1–24 tecken.")
		return
	}
	p, found, err := h.player(r)
	if err != nil {
		internalError(w, r, err)
		return
	}
	if !found {
		writeError(w, http.StatusForbidden, "Du har inte löst gåtan än.")
		return
	}
	guesses, err := h.q.ListMysteryGuesses(r.Context(), sqlc.ListMysteryGuessesParams{PlayerID: p.ID, CaseID: CaseID})
	if err != nil {
		internalError(w, r, err)
		return
	}
	var solvedAt *time.Time
	for _, g := range guesses {
		if g.Correct {
			t := g.CreatedAt
			solvedAt = &t
		}
	}
	if solvedAt == nil {
		writeError(w, http.StatusForbidden, "Du har inte löst gåtan än.")
		return
	}
	_, err = h.q.CreateMysteryScore(r.Context(), sqlc.CreateMysteryScoreParams{
		PlayerID: p.ID,
		CaseID:   CaseID,
		Name:     name,
		Guesses:  int32(len(guesses)),
		SolvedAt: *solvedAt,
	})
	if isUniqueViolation(err) {
		writeError(w, http.StatusConflict, "Du står redan på topplistan.")
		return
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	h.getLeaderboard(w, r)
}

func (h *Handler) getLeaderboard(w http.ResponseWriter, r *http.Request) {
	rows, err := h.q.ListMysteryLeaderboard(r.Context(), sqlc.ListMysteryLeaderboardParams{CaseID: CaseID, Limit: leaderboardSize})
	if err != nil {
		internalError(w, r, err)
		return
	}
	out := LeaderboardDTO{Entries: make([]LeaderboardEntryDTO, 0, len(rows))}
	for i, row := range rows {
		out.Entries = append(out.Entries, LeaderboardEntryDTO{
			Rank:         i + 1,
			Name:         row.Name,
			Guesses:      int(row.Guesses),
			SolvedAt:     row.SolvedAt,
			SolveSeconds: row.SolveSeconds,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// ---- hjälpfunktioner ----

func (h *Handler) player(r *http.Request) (sqlc.MysteryPlayer, bool, error) {
	c, err := r.Cookie(cookieName)
	if err != nil || c.Value == "" {
		return sqlc.MysteryPlayer{}, false, nil
	}
	p, err := h.q.GetMysteryPlayerByTokenHash(r.Context(), auth.HashToken(c.Value))
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlc.MysteryPlayer{}, false, nil
	}
	if err != nil {
		return sqlc.MysteryPlayer{}, false, err
	}
	h.recordVisit(r, p)
	return p, true, nil
}

func (h *Handler) emptyState() StateDTO {
	return StateDTO{Guesses: []GuessDTO{}, CanGuessToday: true, NextGuessAt: h.now()}
}

func (h *Handler) state(r *http.Request, p sqlc.MysteryPlayer) (StateDTO, error) {
	guesses, err := h.q.ListMysteryGuesses(r.Context(), sqlc.ListMysteryGuessesParams{PlayerID: p.ID, CaseID: CaseID})
	if err != nil {
		return StateDTO{}, err
	}
	started := p.StartedAt
	st := StateDTO{Guesses: make([]GuessDTO, 0, len(guesses)), CanGuessToday: true, NextGuessAt: h.now(), StartedAt: &started}
	today := h.today()
	for _, g := range guesses {
		st.Guesses = append(st.Guesses, GuessDTO{SuspectID: g.SuspectID, Correct: g.Correct, At: g.CreatedAt})
		if g.Correct {
			st.Solved = true
			secs := int64(max(0, g.CreatedAt.Sub(p.StartedAt).Seconds()))
			st.SolveSeconds = &secs
		}
		if dateOf(g.GuessDay).Equal(today) {
			st.CanGuessToday = false
			st.NextGuessAt = today.AddDate(0, 0, 1).In(stockholm)
		}
	}
	if st.Solved {
		st.CanGuessToday = false
		st.Solution = Solution
		score, err := h.q.GetMysteryScore(r.Context(), sqlc.GetMysteryScoreParams{PlayerID: p.ID, CaseID: CaseID})
		switch {
		case err == nil:
			st.ScoreName = &score.Name
		case !errors.Is(err, pgx.ErrNoRows):
			return StateDTO{}, err
		}
	}
	return st, nil
}

// today är dagens datum i svensk tid, som midnatt i Stockholm.
func (h *Handler) today() time.Time {
	t := h.now().In(stockholm)
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, stockholm)
}

func dateOf(d pgtype.Date) time.Time {
	return time.Date(d.Time.Year(), d.Time.Month(), d.Time.Day(), 0, 0, 0, 0, stockholm)
}

func (h *Handler) setCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     cookieName,
		Value:    token,
		Path:     "/api/mordgata",
		MaxAge:   int(cookieMaxAge.Seconds()),
		HttpOnly: true,
		Secure:   h.secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *Handler) sameOrigin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !auth.SameOrigin(r, h.baseURL) {
			writeError(w, http.StatusForbidden, "Anropet kom från fel webbplats.")
			return
		}
		next(w, r)
	}
}

// cleanName trimmar namnet och godtar 1–24 tecken utan styrtecken.
func cleanName(s string) (string, bool) {
	s = strings.Join(strings.Fields(s), " ")
	n := utf8.RuneCountInString(s)
	if n < 1 || n > maxNameLen || !utf8.ValidString(s) {
		return "", false
	}
	for _, r := range s {
		if unicode.IsControl(r) {
			return "", false
		}
	}
	return s, true
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorDTO{Message: msg})
}

func internalError(w http.ResponseWriter, r *http.Request, err error) {
	slog.Error("mordgata", "method", r.Method, "path", r.URL.Path, "err", err)
	writeError(w, http.StatusInternalServerError, "Något gick fel. Försök igen.")
}

func decodeJSON(w http.ResponseWriter, r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(v)
}
