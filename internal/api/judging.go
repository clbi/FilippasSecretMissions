package api

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

// Ström F (gissning, bedömning, poäng, faser) äger den här filen.
//
// Hemlighållning (ADR 0003): spelledaren ser gissningar och uppdrag först i
// fasen judging, när alla gissningar är låsta.

type judgeRequest struct {
	Correct *bool `json:"correct"`
}

func (a *API) getJudging(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, ok := GameFrom(ctx)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare.")
		return
	}
	g = a.closeIfExpired(ctx, g)
	if g.Phase != sqlc.GamePhaseJudging {
		writeError(w, http.StatusConflict, "Gissningarna kan bedömas först när gissningen har stängts.")
		return
	}
	entries, err := a.buildEntries(ctx, g.ID, -1)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	out := make([]JudgingTargetDTO, 0, len(entries))
	for _, e := range entries {
		out = append(out, JudgingTargetDTO{Target: e.Player, Mission: e.Mission, Guesses: e.Guesses})
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *API) judgeGuess(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, ok := GameFrom(ctx)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare.")
		return
	}
	id, err := strconv.ParseInt(r.PathValue("guessId"), 10, 64)
	if err != nil {
		writeError(w, http.StatusNotFound, "Gissningen finns inte.")
		return
	}
	var req judgeRequest
	if err := decodeJSON(w, r, &req); err != nil || req.Correct == nil {
		writeError(w, http.StatusBadRequest, "Välj Rätt eller Fel.")
		return
	}
	if g.Phase != sqlc.GamePhaseJudging {
		writeError(w, http.StatusConflict, "Gissningarna kan bara bedömas medan bedömningen pågår.")
		return
	}
	now := a.Now()
	n, err := a.Q.SetGuessJudgement(ctx, sqlc.SetGuessJudgementParams{
		ID: id, GameID: g.ID, Correct: pgtype.Bool{Bool: *req.Correct, Valid: true}, JudgedAt: &now,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "Gissningen finns inte.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// guessPlayerDTO bygger den publika deltagarvyn. Avataren är JSON i databasen.
func guessPlayerDTO(p sqlc.Player) PlayerPublicDTO {
	var av AvatarDTO
	_ = json.Unmarshal(p.Avatar, &av)
	return PlayerPublicDTO{ID: p.ID, Name: p.Name, Avatar: av, IsHost: p.IsHost}
}

func judgingGuessDTO(gs sqlc.Guess, guesser PlayerPublicDTO) JudgingGuessDTO {
	d := JudgingGuessDTO{ID: gs.ID, Guesser: guesser, Text: gs.Text, CreatedAt: gs.CreatedAt}
	if gs.JudgedCorrect.Valid {
		c := gs.JudgedCorrect.Bool
		d.Correct = &c
	}
	return d
}

// buildEntries hämtar deltagare med uppdrag, gissningar och loggar i
// avslöjandeordning. limit < 0 betyder alla, annars bara de limit första.
// Bara för fasen judging och senare.
func (a *API) buildEntries(ctx context.Context, gameID uuid.UUID, limit int) ([]RevealEntryDTO, error) {
	rows, err := a.Q.ListPlayersWithMissions(ctx, gameID)
	if err != nil {
		return nil, err
	}
	all, err := a.Q.ListPlayers(ctx, gameID)
	if err != nil {
		return nil, err
	}
	guesses, err := a.Q.ListGuessesInGame(ctx, gameID)
	if err != nil {
		return nil, err
	}
	logs, err := a.Q.ListLogsInGame(ctx, gameID)
	if err != nil {
		return nil, err
	}
	people := make(map[uuid.UUID]PlayerPublicDTO, len(all))
	for _, p := range all {
		people[p.ID] = guessPlayerDTO(p)
	}
	if limit >= 0 && limit < len(rows) {
		rows = rows[:limit]
	}
	out := make([]RevealEntryDTO, 0, len(rows))
	for _, row := range rows {
		e := RevealEntryDTO{
			Player: people[row.Player.ID],
			Mission: MissionDTO{
				Text:     row.MissionText,
				Category: string(row.MissionCategory),
				Level:    string(row.MissionLevel),
			},
			Logs:    []LogEntryDTO{},
			Guesses: []JudgingGuessDTO{},
		}
		for _, gs := range guesses {
			if gs.TargetID == row.Player.ID {
				e.Guesses = append(e.Guesses, judgingGuessDTO(gs, people[gs.GuesserID]))
			}
		}
		for _, l := range logs {
			if l.PlayerID == row.Player.ID {
				e.Logs = append(e.Logs, LogEntryDTO{ID: l.ID, Note: l.Note, DoneAt: l.DoneAt})
			}
		}
		out = append(out, e)
	}
	return out, nil
}
