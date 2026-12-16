// Package master är /master: administratörens inloggning och dashboard med
// statistik över hela appen.
//
// Den är helt skild från spelen:
//   - Egen cookie (fsm_master) med Path=/api/master, så den skickas aldrig till
//     spelens endpoints. Ingen mellanvara i internal/api läser den.
//   - Bara SHA-256 av sessionstoken sparas (tabellen master_sessions).
//   - Lösenordet jämförs mot en argon2id-hash från konfigurationen.
//   - Statistiken räknar. Uppdragstext visas bara för spel som nått
//     avslöjandet, och gissningstext, PIN, tokens och nycklar hämtas aldrig (ADR 0003).
package master

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/mordgata"
)

const (
	cookieName          = "fsm_master"
	cookiePath          = "/api/master"
	sessionTTL          = 12 * time.Hour
	maxBody             = 4 << 10
	activityLen         = 30 // dagar i aktivitetsgrafen
	recentGames         = 25
	topMissions         = 10
	topScores           = 10
	recentInvestigators = 50
	// Misslyckade inloggningar per IP inom loginWindow, och totalt (mot
	// gissningar från många adresser).
	loginFailuresPerIP  = 5
	loginFailuresGlobal = 30
	loginWindow         = 15 * time.Minute
)

// Handler serverar /api/master/*.
type Handler struct {
	q             *sqlc.Queries
	email         string
	passwordHash  string
	baseURL       string
	secureCookies bool
	now           func() time.Time
	failsIP       *auth.Limiter
	failsAll      *auth.Limiter
}

// Config är det Handler behöver från appens konfiguration.
type Config struct {
	Email         string
	PasswordHash  string
	BaseURL       string
	SecureCookies bool
}

// New skapar en Handler. db är oftast en *pgxpool.Pool.
func New(db sqlc.DBTX, cfg Config) *Handler {
	return &Handler{
		q:             sqlc.New(db),
		email:         strings.ToLower(strings.TrimSpace(cfg.Email)),
		passwordHash:  cfg.PasswordHash,
		baseURL:       cfg.BaseURL,
		secureCookies: cfg.SecureCookies,
		now:           time.Now,
		failsIP:       auth.NewLimiter(loginFailuresPerIP, loginWindow),
		failsAll:      auth.NewLimiter(loginFailuresGlobal, loginWindow),
	}
}

// SetClock byter klocka (för tester).
func (h *Handler) SetClock(now func() time.Time) {
	h.now = now
	h.failsIP.SetClock(now)
	h.failsAll.SetClock(now)
}

// Register kopplar endpoints till mux.
func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/master/login", h.sameOrigin(h.login))
	mux.HandleFunc("POST /api/master/logout", h.sameOrigin(h.logout))
	mux.HandleFunc("GET /api/master/me", h.requireSession(h.me))
	mux.HandleFunc("GET /api/master/dashboard", h.requireSession(h.dashboard))
}

// ---- svarstyper (DTO) ----

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type MeDTO struct {
	Email     string    `json:"email"`
	ExpiresAt time.Time `json:"expiresAt"`
}

type TotalsDTO struct {
	Games            int64            `json:"games"`
	GamesByPhase     map[string]int64 `json:"gamesByPhase"`
	GamesLast7Days   int64            `json:"gamesLast7Days"`
	Players          int64            `json:"players"`
	PlayersLast7Days int64            `json:"playersLast7Days"`
	AvgPlayers       float64          `json:"avgPlayersPerGame"`
	Assignments      int64            `json:"assignments"`
	AssignmentsSeen  int64            `json:"assignmentsSeen"`
	BankMissions     int64            `json:"bankMissions"`
	CustomMissions   int64            `json:"customMissions"`
	ExcludedMissions int64            `json:"excludedMissions"`
	MissionLogs      int64            `json:"missionLogs"`
	Guesses          int64            `json:"guesses"`
	GuessesJudged    int64            `json:"guessesJudged"`
	GuessesCorrect   int64            `json:"guessesCorrect"`
}

type DayDTO struct {
	Day            string `json:"day"` // ÅÅÅÅ-MM-DD, svensk tid
	Games          int64  `json:"games"`
	Players        int64  `json:"players"`
	Guesses        int64  `json:"guesses"`
	MysteryGuesses int64  `json:"mysteryGuesses"`
}

type CountDTO struct {
	Key   string `json:"key"`
	Count int64  `json:"count"`
}

type GameSizeDTO struct {
	Players int64 `json:"players"`
	Games   int64 `json:"games"`
}

type CategoryCountDTO struct {
	Level    string `json:"level"`
	Category string `json:"category"`
	Count    int64  `json:"count"`
}

type GameSummaryDTO struct {
	Name           string    `json:"name"`
	Phase          string    `json:"phase"`
	Difficulty     string    `json:"difficulty"`
	Theme          string    `json:"theme"`
	CreatedAt      time.Time `json:"createdAt"`
	StartsAt       time.Time `json:"startsAt"`
	EndsAt         time.Time `json:"endsAt"`
	PhaseChangedAt time.Time `json:"phaseChangedAt"`
	Players        int64     `json:"players"`
	MissionsSeen   int64     `json:"missionsSeen"`
	Logs           int64     `json:"logs"`
	Guesses        int64     `json:"guesses"`
	GuessesCorrect int64     `json:"guessesCorrect"`
}

type TopMissionDTO struct {
	Text         string `json:"text"`
	Level        string `json:"level"`
	Category     string `json:"category"`
	Times        int64  `json:"times"`
	TimesGuessed int64  `json:"timesGuessed"`
}

type MysteryScoreDTO struct {
	Rank         int       `json:"rank"`
	Name         string    `json:"name"`
	Guesses      int       `json:"guesses"`
	SolvedAt     time.Time `json:"solvedAt"`
	SolveSeconds int64     `json:"solveSeconds"`
}

type MysteryPlayerDTO struct {
	StartedAt     time.Time `json:"startedAt"`
	LastSeen      time.Time `json:"lastSeen"`
	ActiveSeconds int64     `json:"activeSeconds"`
	Requests      int64     `json:"requests"`
	Guesses       int64     `json:"guesses"`
	Solved        bool      `json:"solved"`
	SolveSeconds  int64     `json:"solveSeconds"`
	ScoreName     string    `json:"scoreName"`
	IPs           []string  `json:"ips"`
	Places        []string  `json:"places"`
}

type MysteryDTO struct {
	Players           int64             `json:"players"`
	Investigators     int64             `json:"investigators"`
	Guesses           int64             `json:"guesses"`
	Solved            int64             `json:"solved"`
	OnLeaderboard     int64             `json:"onLeaderboard"`
	AvgGuessesToSolve float64           `json:"avgGuessesToSolve"`
	Suspects          []CountDTO        `json:"suspects"`
	Leaderboard       []MysteryScoreDTO `json:"leaderboard"`

	TotalActiveSeconds  int64              `json:"totalActiveSeconds"`
	AvgActiveSeconds    float64            `json:"avgActiveSeconds"`
	AvgSolveSeconds     float64            `json:"avgSolveSeconds"`
	MedianSolveSeconds  float64            `json:"medianSolveSeconds"`
	FastestSolveSeconds int64              `json:"fastestSolveSeconds"`
	Countries           []CountDTO         `json:"countries"`
	Cities              []CountDTO         `json:"cities"`
	RecentPlayers       []MysteryPlayerDTO `json:"recentPlayers"`
	VisitRetentionDays  int                `json:"visitRetentionDays"`
}

type DashboardDTO struct {
	GeneratedAt           time.Time          `json:"generatedAt"`
	Totals                TotalsDTO          `json:"totals"`
	Activity              []DayDTO           `json:"activity"`
	GamesByDifficulty     []CountDTO         `json:"gamesByDifficulty"`
	GamesByTheme          []CountDTO         `json:"gamesByTheme"`
	GameSizes             []GameSizeDTO      `json:"gameSizes"`
	AssignmentsByCategory []CategoryCountDTO `json:"assignmentsByCategory"`
	RecentGames           []GameSummaryDTO   `json:"recentGames"`
	TopMissions           []TopMissionDTO    `json:"topMissions"`
	Mystery               MysteryDTO         `json:"mystery"`
}

type errorDTO struct {
	Message string `json:"message"`
}

// ---- handlers ----

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	ip := auth.ClientIP(r)
	if h.failsIP.Blocked(ip) || h.failsAll.Blocked("all") {
		writeError(w, http.StatusTooManyRequests, "För många försök. Vänta en kvart och försök igen.")
		return
	}
	var req LoginRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	emailOK := h.email != "" &&
		subtle.ConstantTimeCompare([]byte(strings.ToLower(strings.TrimSpace(req.Email))), []byte(h.email)) == 1
	// Lösenordet kontrolleras alltid, så att svarstiden inte avslöjar e-posten.
	passOK := auth.VerifyPIN(req.Password, h.passwordHash) && req.Password != ""
	if !emailOK || !passOK {
		h.failsIP.Add(ip)
		h.failsAll.Add("all")
		slog.Warn("master: misslyckad inloggning", "ip", ip)
		writeError(w, http.StatusUnauthorized, "Fel e-post eller lösenord.")
		return
	}
	h.failsIP.Reset(ip)

	now := h.now()
	_ = h.q.DeleteExpiredMasterSessions(r.Context(), now)
	token := auth.NewToken()
	expires := now.Add(sessionTTL)
	if err := h.q.CreateMasterSession(r.Context(), sqlc.CreateMasterSessionParams{
		TokenHash: auth.HashToken(token), ExpiresAt: expires,
	}); err != nil {
		internalError(w, r, err)
		return
	}
	slog.Info("master: inloggad", "ip", ip)
	http.SetCookie(w, &http.Cookie{
		Name:     cookieName,
		Value:    token,
		Path:     cookiePath,
		Expires:  expires,
		MaxAge:   int(sessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.secureCookies,
		SameSite: http.SameSiteStrictMode,
	})
	writeJSON(w, http.StatusOK, MeDTO{Email: h.email, ExpiresAt: expires})
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(cookieName); err == nil && c.Value != "" {
		if err := h.q.DeleteMasterSession(r.Context(), auth.HashToken(c.Value)); err != nil {
			internalError(w, r, err)
			return
		}
	}
	http.SetCookie(w, &http.Cookie{
		Name: cookieName, Value: "", Path: cookiePath, MaxAge: -1,
		HttpOnly: true, Secure: h.secureCookies, SameSite: http.SameSiteStrictMode,
	})
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) me(w http.ResponseWriter, r *http.Request, s sqlc.MasterSession) {
	writeJSON(w, http.StatusOK, MeDTO{Email: h.email, ExpiresAt: s.ExpiresAt})
}

func (h *Handler) dashboard(w http.ResponseWriter, r *http.Request, _ sqlc.MasterSession) {
	ctx := r.Context()
	now := h.now()
	d := DashboardDTO{GeneratedAt: now}

	t, err := h.q.MasterTotals(ctx, now.Add(-7*24*time.Hour))
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.Totals = TotalsDTO{
		Games: t.Games,
		GamesByPhase: map[string]int64{
			"lobby": t.GamesLobby, "active": t.GamesActive, "judging": t.GamesJudging,
			"reveal": t.GamesReveal, "finished": t.GamesFinished,
		},
		GamesLast7Days:   t.GamesLast7Days,
		Players:          t.Players,
		PlayersLast7Days: t.PlayersLast7Days,
		Assignments:      t.Assignments,
		AssignmentsSeen:  t.AssignmentsSeen,
		BankMissions:     t.BankMissions,
		CustomMissions:   t.CustomMissions,
		ExcludedMissions: t.ExcludedMissions,
		MissionLogs:      t.MissionLogs,
		Guesses:          t.Guesses,
		GuessesJudged:    t.GuessesJudged,
		GuessesCorrect:   t.GuessesCorrect,
	}
	if t.Games > 0 {
		d.Totals.AvgPlayers = float64(t.Players) / float64(t.Games)
	}

	days, err := h.q.MasterActivityByDay(ctx, sqlc.MasterActivityByDayParams{
		Since: now.AddDate(0, 0, -(activityLen - 1)), Now: now,
	})
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.Activity = make([]DayDTO, 0, len(days))
	for _, x := range days {
		d.Activity = append(d.Activity, DayDTO{
			Day: x.Day.Time.Format("2006-01-02"), Games: x.Games, Players: x.Players,
			Guesses: x.Guesses, MysteryGuesses: x.MysteryGuesses,
		})
	}

	diff, err := h.q.MasterGamesByDifficulty(ctx)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.GamesByDifficulty = make([]CountDTO, 0, len(diff))
	for _, x := range diff {
		d.GamesByDifficulty = append(d.GamesByDifficulty, CountDTO{Key: x.Key, Count: x.Count})
	}

	themes, err := h.q.MasterGamesByTheme(ctx)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.GamesByTheme = make([]CountDTO, 0, len(themes))
	for _, x := range themes {
		d.GamesByTheme = append(d.GamesByTheme, CountDTO{Key: x.Key, Count: x.Count})
	}

	sizes, err := h.q.MasterGameSizes(ctx)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.GameSizes = make([]GameSizeDTO, 0, len(sizes))
	for _, x := range sizes {
		d.GameSizes = append(d.GameSizes, GameSizeDTO{Players: x.Players, Games: x.Games})
	}

	cats, err := h.q.MasterAssignmentsByCategory(ctx)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.AssignmentsByCategory = make([]CategoryCountDTO, 0, len(cats))
	for _, x := range cats {
		d.AssignmentsByCategory = append(d.AssignmentsByCategory, CategoryCountDTO{Level: x.Level, Category: x.Category, Count: x.Count})
	}

	games, err := h.q.MasterRecentGames(ctx, recentGames)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.RecentGames = make([]GameSummaryDTO, 0, len(games))
	for _, g := range games {
		d.RecentGames = append(d.RecentGames, GameSummaryDTO{
			Name: g.Name, Phase: g.Phase, Difficulty: g.Difficulty, Theme: g.Theme,
			CreatedAt: g.CreatedAt, StartsAt: g.StartsAt, EndsAt: g.EndsAt, PhaseChangedAt: g.PhaseChangedAt,
			Players: g.Players, MissionsSeen: g.MissionsSeen, Logs: g.Logs,
			Guesses: g.Guesses, GuessesCorrect: g.GuessesCorrect,
		})
	}

	top, err := h.q.MasterTopMissions(ctx, topMissions)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.TopMissions = make([]TopMissionDTO, 0, len(top))
	for _, m := range top {
		d.TopMissions = append(d.TopMissions, TopMissionDTO{
			Text: m.Text, Level: m.Level, Category: m.Category, Times: m.Times, TimesGuessed: m.TimesGuessed,
		})
	}

	mt, err := h.q.MasterMysteryTotals(ctx, mordgata.CaseID)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.Mystery = MysteryDTO{
		Players: mt.Players, Investigators: mt.Investigators, Guesses: mt.Guesses,
		Solved: mt.Solved, OnLeaderboard: mt.OnLeaderboard, AvgGuessesToSolve: mt.AvgGuessesToSolve,
	}
	sus, err := h.q.MasterMysterySuspects(ctx, mordgata.CaseID)
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.Mystery.Suspects = make([]CountDTO, 0, len(sus))
	for _, x := range sus {
		d.Mystery.Suspects = append(d.Mystery.Suspects, CountDTO{Key: x.SuspectID, Count: x.Count})
	}
	lb, err := h.q.ListMysteryLeaderboard(ctx, sqlc.ListMysteryLeaderboardParams{CaseID: mordgata.CaseID, Limit: topScores})
	if err != nil {
		internalError(w, r, err)
		return
	}
	d.Mystery.Leaderboard = make([]MysteryScoreDTO, 0, len(lb))
	for i, e := range lb {
		d.Mystery.Leaderboard = append(d.Mystery.Leaderboard, MysteryScoreDTO{
			Rank: i + 1, Name: e.Name, Guesses: int(e.Guesses), SolvedAt: e.SolvedAt, SolveSeconds: e.SolveSeconds,
		})
	}
	if err := h.mysteryVisits(r, &d.Mystery); err != nil {
		internalError(w, r, err)
		return
	}

	writeJSON(w, http.StatusOK, d)
}

// mysteryVisits fyller i tid, platser och de senaste utredarna.
func (h *Handler) mysteryVisits(r *http.Request, m *MysteryDTO) error {
	ctx := r.Context()
	m.VisitRetentionDays = mordgata.VisitRetentionDays
	t, err := h.q.MasterMysteryTime(ctx, mordgata.CaseID)
	if err != nil {
		return err
	}
	m.TotalActiveSeconds = t.TotalActiveSeconds
	m.AvgActiveSeconds = math.Round(t.AvgActiveSeconds)
	m.AvgSolveSeconds = math.Round(t.AvgSolveSeconds)
	m.MedianSolveSeconds = math.Round(t.MedianSolveSeconds)
	m.FastestSolveSeconds = t.FastestSolveSeconds

	countries, err := h.q.MasterMysteryCountries(ctx)
	if err != nil {
		return err
	}
	m.Countries = make([]CountDTO, 0, len(countries))
	for _, c := range countries {
		m.Countries = append(m.Countries, CountDTO{Key: c.Key, Count: c.Count})
	}

	cities, err := h.q.MasterMysteryCities(ctx)
	if err != nil {
		return err
	}
	m.Cities = make([]CountDTO, 0, len(cities))
	for _, c := range cities {
		// Kort etikett: ort och land. Regionen finns per utredare.
		key := c.City
		if c.Country != "" {
			key += ", " + c.Country
		}
		m.Cities = append(m.Cities, CountDTO{Key: key, Count: c.Count})
	}

	players, err := h.q.MasterMysteryPlayers(ctx, sqlc.MasterMysteryPlayersParams{CaseID: mordgata.CaseID, Lim: recentInvestigators})
	if err != nil {
		return err
	}
	m.RecentPlayers = make([]MysteryPlayerDTO, 0, len(players))
	for _, p := range players {
		dto := MysteryPlayerDTO{
			StartedAt: p.StartedAt, LastSeen: p.LastSeen, ActiveSeconds: p.ActiveSeconds,
			Requests: p.Requests, Guesses: p.Guesses, ScoreName: p.ScoreName,
			IPs: nonNil(p.Ips), Places: nonNil(p.Places),
		}
		if p.SolveSeconds >= 0 {
			dto.Solved = true
			dto.SolveSeconds = p.SolveSeconds
		}
		m.RecentPlayers = append(m.RecentPlayers, dto)
	}
	return nil
}

func nonNil(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// ---- mellanvaror och hjälpare ----

func (h *Handler) requireSession(next func(http.ResponseWriter, *http.Request, sqlc.MasterSession)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(cookieName)
		if err != nil || c.Value == "" {
			writeError(w, http.StatusUnauthorized, "Logga in först.")
			return
		}
		s, err := h.q.GetMasterSession(r.Context(), sqlc.GetMasterSessionParams{
			TokenHash: auth.HashToken(c.Value), ExpiresAt: h.now(),
		})
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusUnauthorized, "Logga in först.")
			return
		}
		if err != nil {
			internalError(w, r, err)
			return
		}
		next(w, r, s)
	}
}

func (h *Handler) sameOrigin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !auth.SameOrigin(r, h.baseURL) {
			writeError(w, http.StatusForbidden, "Fel ursprung.")
			return
		}
		next(w, r)
	}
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
	slog.Error("master", "method", r.Method, "path", r.URL.Path, "err", err)
	writeError(w, http.StatusInternalServerError, "Något gick fel. Försök igen.")
}

func decodeJSON(w http.ResponseWriter, r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(v)
}
