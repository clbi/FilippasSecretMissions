package api

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/game"
)

// Ström F (gissning, bedömning, poäng, faser) äger den här filen.
//
// Hemlighållning (ADR 0003): en deltagare ser bara sina egna gissningar, utan
// facit. Inga svar här innehåller uppdragstext.

const maxGuessLen = 300

type submitGuessRequest struct {
	TargetID uuid.UUID `json:"targetId"`
	Text     string    `json:"text"`
}

func myGuessDTO(g sqlc.Guess) MyGuessDTO {
	return MyGuessDTO{TargetID: g.TargetID, Text: g.Text, CreatedAt: g.CreatedAt}
}

func (a *API) listMyGuesses(w http.ResponseWriter, r *http.Request) {
	p, ok := PlayerFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte inloggad.")
		return
	}
	rows, err := a.Q.ListGuessesByGuesser(r.Context(), p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	out := make([]MyGuessDTO, 0, len(rows))
	for _, g := range rows {
		out = append(out, myGuessDTO(g))
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *API) submitGuess(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, okG := GameFrom(ctx)
	p, okP := PlayerFrom(ctx)
	if !okG || !okP {
		writeError(w, http.StatusUnauthorized, "Du är inte inloggad.")
		return
	}
	var req submitGuessRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktig gissning.")
		return
	}
	text := strings.TrimSpace(req.Text)
	if text == "" {
		writeError(w, http.StatusBadRequest, "Skriv vad du tror att uppdraget är.")
		return
	}
	if utf8.RuneCountInString(text) > maxGuessLen {
		writeError(w, http.StatusBadRequest, "Gissningen får vara högst 300 tecken.")
		return
	}
	if req.TargetID == p.ID {
		writeError(w, http.StatusBadRequest, "Du kan inte gissa på dig själv.")
		return
	}

	now := a.Now()
	var (
		saved       sqlc.Guess
		closedEarly bool
		status      int
		message     string
	)
	err := pgx.BeginFunc(ctx, a.DB, func(tx pgx.Tx) error {
		q := a.Q.WithTx(tx)
		locked, err := q.LockGameForGuess(ctx, g.ID)
		if err != nil {
			return err
		}
		if !game.GuessingOpen(game.Phase(locked.Phase), now, locked.EndsAt) {
			status, message = http.StatusConflict, "Gissningen är stängd."
			return nil
		}
		if _, err := q.GetPlayerInGame(ctx, sqlc.GetPlayerInGameParams{ID: req.TargetID, GameID: g.ID}); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				status, message = http.StatusNotFound, "Den deltagaren finns inte i spelet."
				return nil
			}
			return err
		}
		saved, err = q.InsertGuess(ctx, sqlc.InsertGuessParams{
			GameID: g.ID, GuesserID: p.ID, TargetID: req.TargetID, Text: text, CreatedAt: now,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			status, message = http.StatusConflict, "Du har redan gissat på den personen. Gissningen är låst."
			return nil
		}
		if err != nil {
			return err
		}
		players, err := q.CountPlayersInGame(ctx, g.ID)
		if err != nil {
			return err
		}
		guesses, err := q.CountGuessesInGame(ctx, g.ID)
		if err != nil {
			return err
		}
		if game.AllGuessed(players, guesses) {
			if _, err := q.ChangeGamePhase(ctx, sqlc.ChangeGamePhaseParams{
				ID: g.ID, FromPhase: sqlc.GamePhaseActive, ToPhase: sqlc.GamePhaseJudging,
			}); err != nil {
				return err
			}
			closedEarly = true
		}
		return nil
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if status != 0 {
		// Slutdatum kan ha passerats utan att fasen bytts än.
		a.closeIfExpired(ctx, g)
		writeError(w, status, message)
		return
	}
	if closedEarly {
		a.publishPhase(g.ID, game.PhaseJudging)
	}
	writeJSON(w, http.StatusCreated, myGuessDTO(saved))
}

// closeGuessing låter spelledaren stänga gissningen i förtid (active -> judging).
func (a *API) closeGuessing(w http.ResponseWriter, r *http.Request) {
	g, ok := GameFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare.")
		return
	}
	_, err := a.Q.ChangeGamePhase(r.Context(), sqlc.ChangeGamePhaseParams{
		ID: g.ID, FromPhase: sqlc.GamePhaseActive, ToPhase: sqlc.GamePhaseJudging,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, "Gissningen är inte öppen.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	a.publishPhase(g.ID, game.PhaseJudging)
	w.WriteHeader(http.StatusNoContent)
}

// closeIfExpired stänger gissningen om slutdatum har passerats. Returnerar
// spelet som det ser ut efteråt.
func (a *API) closeIfExpired(ctx context.Context, g sqlc.Game) sqlc.Game {
	if g.Phase != sqlc.GamePhaseActive || a.Now().Before(g.EndsAt) {
		return g
	}
	updated, err := a.Q.ChangeGamePhase(ctx, sqlc.ChangeGamePhaseParams{
		ID: g.ID, FromPhase: sqlc.GamePhaseActive, ToPhase: sqlc.GamePhaseJudging,
	})
	if err == nil {
		a.publishPhase(g.ID, game.PhaseJudging)
		return updated
	}
	if fresh, err := a.Q.GetGameByCode(ctx, g.Code); err == nil {
		return fresh
	}
	return g
}

// CloseExpiredGuessing stänger gissningen i alla spel vars slutdatum har
// passerats. Tänkt att köras med jämna mellanrum från serve (se RunPhaseTicker).
func (a *API) CloseExpiredGuessing(ctx context.Context) error {
	ids, err := a.Q.CloseExpiredGuessing(ctx, a.Now())
	if err != nil {
		return err
	}
	for _, id := range ids {
		a.publishPhase(id, game.PhaseJudging)
	}
	return nil
}

func (a *API) publishPhase(gameID uuid.UUID, phase game.Phase) {
	a.Events.Publish(gameID, "phase", map[string]string{"phase": string(phase)})
}

// RunPhaseTicker kör CloseExpiredGuessing med jämna mellanrum tills ctx avslutas.
func (a *API) RunPhaseTicker(ctx context.Context, interval time.Duration) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		if err := a.CloseExpiredGuessing(ctx); err != nil && ctx.Err() == nil {
			slog.Warn("kunde inte stänga gissningen i utgångna spel", "err", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
