package api

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/missions"
)

// Ström E (uppdrag, utdelning, logg) äger den här filen.
//
// Allt här gäller bara den inloggade deltagaren själv. Uppdragstext hämtas
// bara med deltagarens eget id (ADR 0003).

const maxLogNote = 200

// playerAndGame hämtar deltagaren och spelet som mellanvaran lagt i context.
func playerAndGame(w http.ResponseWriter, r *http.Request) (sqlc.Player, sqlc.Game, bool) {
	p, okP := PlayerFrom(r.Context())
	g, okG := GameFrom(r.Context())
	if !okP || !okG || p.GameID != g.ID {
		writeError(w, http.StatusUnauthorized, "Du är inte inloggad i det här spelet.")
		return sqlc.Player{}, sqlc.Game{}, false
	}
	return p, g, true
}

func (a *API) getMyMission(w http.ResponseWriter, r *http.Request) {
	p, g, ok := playerAndGame(w, r)
	if !ok {
		return
	}
	if g.Phase == sqlc.GamePhaseLobby {
		writeError(w, http.StatusConflict, "Uppdragen är inte utdelade än.")
		return
	}
	m, err := a.Q.GetMyAssignment(r.Context(), p.ID)
	if errors.Is(err, pgx.ErrNoRows) && g.Phase == sqlc.GamePhaseActive {
		// Sen deltagare: dela ut direkt om det inte redan gjorts.
		if err = missions.EnsureAssigned(r.Context(), a.DB, g.ID); err == nil {
			m, err = a.Q.GetMyAssignment(r.Context(), p.ID)
		}
	}
	switch {
	case errors.Is(err, pgx.ErrNoRows), errors.Is(err, missions.ErrNotEnoughMissions):
		writeError(w, http.StatusConflict, "Du har inget uppdrag i det här spelet.")
		return
	case err != nil:
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	writeJSON(w, http.StatusOK, MissionDTO{
		Text:     m.Text,
		Category: string(m.Category),
		Level:    string(m.Level),
	})
}

func (a *API) markMissionSeen(w http.ResponseWriter, r *http.Request) {
	p, _, ok := playerAndGame(w, r)
	if !ok {
		return
	}
	n, err := a.Q.MarkAssignmentSeen(r.Context(), p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if n == 0 {
		writeError(w, http.StatusConflict, "Du har inget uppdrag än.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) listMyLogs(w http.ResponseWriter, r *http.Request) {
	p, _, ok := playerAndGame(w, r)
	if !ok {
		return
	}
	rows, err := a.Q.ListMyLogs(r.Context(), p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	out := make([]LogEntryDTO, 0, len(rows))
	for _, l := range rows {
		out = append(out, logEntryDTO(l))
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *API) addLog(w http.ResponseWriter, r *http.Request) {
	p, g, ok := playerAndGame(w, r)
	if !ok {
		return
	}
	var req struct {
		Note string `json:"note"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktig förfrågan.")
		return
	}
	note := strings.TrimSpace(req.Note)
	if utf8.RuneCountInString(note) > maxLogNote {
		writeError(w, http.StatusBadRequest, "Anteckningen får vara högst 200 tecken.")
		return
	}
	if g.Phase != sqlc.GamePhaseActive {
		writeError(w, http.StatusConflict, "Det går bara att logga medan spelet pågår.")
		return
	}
	l, err := a.Q.InsertLog(r.Context(), sqlc.InsertLogParams{PlayerID: p.ID, Note: note})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if s, err := a.buildStats(r, g, nil); err == nil {
		a.Events.Publish(g.ID, "stats", s)
	}
	writeJSON(w, http.StatusCreated, logEntryDTO(l))
}

func logEntryDTO(l sqlc.MissionLog) LogEntryDTO {
	return LogEntryDTO{ID: l.ID, Note: l.Note, DoneAt: l.DoneAt}
}
