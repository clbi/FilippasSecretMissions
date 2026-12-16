package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/clbi/FilippasSecretMissions/internal/auth"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/game"
)

// Ström D (spel & identitet) äger den här filen.

const maxGameLength = 60 * 24 * time.Hour

type createGameRequest struct {
	Name       string    `json:"name"`
	StartsAt   time.Time `json:"startsAt"`
	EndsAt     time.Time `json:"endsAt"`
	Difficulty string    `json:"difficulty"`
	GoalCount  *int32    `json:"goalCount"`
	Theme      string    `json:"theme"`
}

// updateGameRequest: alla fält är valfria. GoalCount skiljer på saknas och null.
type updateGameRequest struct {
	Name       *string         `json:"name"`
	EndsAt     *time.Time      `json:"endsAt"`
	Difficulty *string         `json:"difficulty"`
	GoalCount  json.RawMessage `json:"goalCount"`
	Theme      *string         `json:"theme"`
}

// createGame: POST /api/games. Svaret innehåller spelledarnyckeln, som bara visas en gång.
func (a *API) createGame(w http.ResponseWriter, r *http.Request) {
	if !auth.SameOrigin(r, a.Cfg.BaseURL) {
		writeError(w, http.StatusForbidden, "Anropet kom från fel webbplats.")
		return
	}
	if !a.createLimiter().Allow(auth.ClientIP(r)) {
		w.Header().Set("Retry-After", "3600")
		writeError(w, http.StatusTooManyRequests, "Du har skapat många spel på kort tid. Vänta en stund.")
		return
	}
	var req createGameRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	name, msg := cleanName(req.Name, 60)
	if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	level, ok := parseLevel(req.Difficulty)
	if !ok {
		writeError(w, http.StatusBadRequest, "Välj svårighetsgrad.")
		return
	}
	theme := sqlc.GameThemeSpace
	if req.Theme != "" {
		if theme, ok = parseTheme(req.Theme); !ok {
			writeError(w, http.StatusBadRequest, "Okänt tema.")
			return
		}
	}
	if msg := a.validDates(req.StartsAt, req.EndsAt); msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	goal, msg := goalCount(req.GoalCount)
	if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}

	hostKey := auth.NewToken()
	var g sqlc.Game
	var err error
	for range 10 { // krock på spelkoden är osannolik men möjlig
		g, err = a.Q.CreateGame(r.Context(), sqlc.CreateGameParams{
			Code:        auth.NewGameCode(),
			Name:        name,
			StartsAt:    req.StartsAt,
			EndsAt:      req.EndsAt,
			Difficulty:  level,
			GoalCount:   goal,
			Theme:       theme,
			HostKeyHash: auth.HashToken(hostKey),
		})
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			continue
		}
		break
	}
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, CreateGameResponseDTO{
		Code:    g.Code,
		HostKey: hostKey,
		JoinURL: a.publicURL("/g/" + g.Code),
		HostURL: a.publicURL("/h/" + g.Code + "#" + hostKey),
	})
}

// getGame: GET /api/games/{code}. Publik info, inga uppdrag.
func (a *API) getGame(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	dto, err := a.gamePublic(r, g)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, dto)
}

// getHostView: GET /api/host/{code}. Status per deltagare, aldrig uppdrag eller gissningstext.
func (a *API) getHostView(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	a.writeHostView(w, r, g)
}

// updateGame: PATCH /api/host/{code}. Svårighetsgrad bara i lobby; inget går att
// ändra efter att gissningen stängts.
func (a *API) updateGame(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	var req updateGameRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktigt anrop.")
		return
	}
	var updated sqlc.Game
	status, msg, err := a.inTx(r.Context(), func(tx pgx.Tx) (int, string, error) {
		q := a.Q.WithTx(tx)
		cur, err := q.GetGameForUpdate(r.Context(), g.ID)
		if err != nil {
			return 0, "", err
		}
		phase := game.Phase(cur.Phase)
		if phase != game.PhaseLobby && phase != game.PhaseActive {
			return http.StatusConflict, "Spelet går inte att ändra när gissningen har stängts.", nil
		}
		p := sqlc.UpdateGameSettingsParams{
			ID: cur.ID, Name: cur.Name, EndsAt: cur.EndsAt, Difficulty: cur.Difficulty,
			GoalCount: cur.GoalCount, Theme: cur.Theme,
		}
		if req.Name != nil {
			name, msg := cleanName(*req.Name, 60)
			if msg != "" {
				return http.StatusBadRequest, msg, nil
			}
			p.Name = name
		}
		if req.Difficulty != nil {
			level, ok := parseLevel(*req.Difficulty)
			if !ok {
				return http.StatusBadRequest, "Välj svårighetsgrad.", nil
			}
			if level != cur.Difficulty && phase != game.PhaseLobby {
				return http.StatusConflict, "Svårighetsgraden går bara att ändra innan spelet startat.", nil
			}
			p.Difficulty = level
		}
		if req.Theme != nil {
			theme, ok := parseTheme(*req.Theme)
			if !ok {
				return http.StatusBadRequest, "Okänt tema.", nil
			}
			p.Theme = theme
		}
		if req.EndsAt != nil && !req.EndsAt.Equal(cur.EndsAt) {
			if !req.EndsAt.After(cur.StartsAt) {
				return http.StatusBadRequest, "Slutdatum måste vara efter startdatum.", nil
			}
			if !req.EndsAt.After(a.Now()) {
				return http.StatusBadRequest, "Slutdatum måste vara i framtiden.", nil
			}
			if req.EndsAt.Sub(cur.StartsAt) > maxGameLength {
				return http.StatusBadRequest, "Ett spel kan vara högst 60 dagar.", nil
			}
			p.EndsAt = *req.EndsAt
		}
		if len(req.GoalCount) > 0 {
			var gc *int32
			if err := json.Unmarshal(req.GoalCount, &gc); err != nil {
				return http.StatusBadRequest, "Målet ska vara ett heltal.", nil
			}
			goal, msg := goalCount(gc)
			if msg != "" {
				return http.StatusBadRequest, msg, nil
			}
			p.GoalCount = goal
		}
		updated, err = q.UpdateGameSettings(r.Context(), p)
		return 0, "", err
	})
	if err != nil {
		internalError(w, r, err)
		return
	}
	if status != 0 {
		writeError(w, status, msg)
		return
	}
	a.writeHostView(w, r, updated)
}

func (a *API) writeHostView(w http.ResponseWriter, r *http.Request, g sqlc.Game) {
	dto, err := a.hostView(r, g)
	if err != nil {
		internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, dto)
}

func (a *API) hostView(r *http.Request, g sqlc.Game) (HostViewDTO, error) {
	ctx := r.Context()
	pub, err := a.gamePublic(r, g)
	if err != nil {
		return HostViewDTO{}, err
	}
	rows, err := a.Q.ListHostPlayers(ctx, g.ID)
	if err != nil {
		return HostViewDTO{}, err
	}
	players := make([]HostPlayerDTO, 0, len(rows))
	for _, p := range rows {
		players = append(players, HostPlayerDTO{
			PlayerPublicDTO: PlayerPublicDTO{ID: p.ID, Name: p.Name, Avatar: parseAvatar(p.Avatar), IsHost: p.IsHost},
			HasSeenMission:  p.HasSeenMission,
			GuessesMade:     p.GuessesMade,
		})
	}
	excluded, err := a.Q.CountExcludedMissions(ctx, g.ID)
	if err != nil {
		return HostViewDTO{}, err
	}
	custom, err := a.Q.CountCustomMissions(ctx, g.ID)
	if err != nil {
		return HostViewDTO{}, err
	}
	return HostViewDTO{Game: pub, Players: players, ExcludedCount: excluded, CustomMissionCount: custom}, nil
}

// gamePublic bygger GamePublic med deltagarlistan.
func (a *API) gamePublic(r *http.Request, g sqlc.Game) (GamePublicDTO, error) {
	ps, err := a.Q.ListPlayers(r.Context(), g.ID)
	if err != nil {
		return GamePublicDTO{}, err
	}
	players := make([]PlayerPublicDTO, 0, len(ps))
	for _, p := range ps {
		players = append(players, toPlayerPublic(p))
	}
	var goal *int32
	if g.GoalCount.Valid {
		v := g.GoalCount.Int32
		goal = &v
	}
	return GamePublicDTO{
		Code:       g.Code,
		Name:       g.Name,
		StartsAt:   g.StartsAt,
		EndsAt:     g.EndsAt,
		Phase:      string(g.Phase),
		Theme:      string(g.Theme),
		Difficulty: string(g.Difficulty),
		GoalCount:  goal,
		Players:    players,
		MaxPlayers: MaxPlayers,
	}, nil
}

func (a *API) validDates(start, end time.Time) string {
	switch {
	case start.IsZero() || end.IsZero():
		return "Välj start- och slutdatum."
	case !end.After(start):
		return "Slutdatum måste vara efter startdatum."
	case !end.After(a.Now()):
		return "Slutdatum måste vara i framtiden."
	case start.Before(a.Now().Add(-24 * time.Hour)):
		return "Startdatum kan inte vara mer än ett dygn bakåt."
	case end.Sub(start) > maxGameLength:
		return "Ett spel kan vara högst 60 dagar."
	}
	return ""
}

func goalCount(v *int32) (pgtype.Int4, string) {
	if v == nil {
		return pgtype.Int4{}, ""
	}
	if *v < 1 || *v > 100 {
		return pgtype.Int4{}, "Målet ska vara mellan 1 och 100."
	}
	return pgtype.Int4{Int32: *v, Valid: true}, ""
}

func parseLevel(s string) (sqlc.MissionLevel, bool) {
	switch l := sqlc.MissionLevel(s); l {
	case sqlc.MissionLevelEasy, sqlc.MissionLevelMedium, sqlc.MissionLevelHard:
		return l, true
	}
	return "", false
}

func parseTheme(s string) (sqlc.GameTheme, bool) {
	switch t := sqlc.GameTheme(s); t {
	case sqlc.GameThemeSpace, sqlc.GameThemeChristmas:
		return t, true
	}
	return "", false
}
