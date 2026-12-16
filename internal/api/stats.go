package api

import (
	"net/http"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

// Ström E (uppdrag, utdelning, logg) äger den här filen.
//
// Statistiken är bara siffror för hela gruppen (plus egna om anroparen är
// inloggad), aldrig vem som gjort vad.

func (a *API) getStats(w http.ResponseWriter, r *http.Request) {
	g, ok := GameFrom(r.Context())
	if !ok {
		writeError(w, http.StatusNotFound, "Det finns inget spel med den koden.")
		return
	}
	var me *sqlc.Player
	if p, ok := PlayerFrom(r.Context()); ok && p.GameID == g.ID {
		me = &p
	}
	s, err := a.buildStats(r, g, me)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	writeJSON(w, http.StatusOK, s)
}

// buildStats räknar gruppens siffror. me är nil när anroparen inte är deltagare
// (eller när siffrorna skickas till alla via SSE).
func (a *API) buildStats(r *http.Request, g sqlc.Game, me *sqlc.Player) (StatsDTO, error) {
	ctx := r.Context()
	total, err := a.Q.CountGameLogs(ctx, g.ID)
	if err != nil {
		return StatsDTO{}, err
	}
	players, err := a.Q.CountPlayers(ctx, g.ID)
	if err != nil {
		return StatsDTO{}, err
	}
	s := StatsDTO{
		Phase:       string(g.Phase),
		TotalLogs:   total,
		PlayerCount: players,
		EndsAt:      g.EndsAt,
		ServerTime:  a.Now(),
	}
	if g.GoalCount.Valid {
		v := g.GoalCount.Int32
		s.GoalCount = &v
	}
	if me != nil {
		n, err := a.Q.CountMyLogs(ctx, me.ID)
		if err != nil {
			return StatsDTO{}, err
		}
		s.MyLogs = &n
	}
	return s, nil
}
