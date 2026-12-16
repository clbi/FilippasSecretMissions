package api

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/game"
)

// Ström F (gissning, bedömning, poäng, faser) äger den här filen.
//
// Hemlighållning (ADR 0003): uppdrag syns för alla först i fasen reveal, och
// då bara för de deltagare som spelledaren har visat hittills.

type revealNextDTO struct {
	Index int    `json:"index"`
	Phase string `json:"phase"`
}

// startReveal byter judging -> reveal när allt är bedömt och slumpar ordningen.
func (a *API) startReveal(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, ok := GameFrom(ctx)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare.")
		return
	}
	var status int
	var message string
	err := pgx.BeginFunc(ctx, a.DB, func(tx pgx.Tx) error {
		q := a.Q.WithTx(tx)
		locked, err := q.LockGameForGuess(ctx, g.ID)
		if err != nil {
			return err
		}
		if locked.Phase != sqlc.GamePhaseJudging {
			status, message = http.StatusConflict, "Avslöjandet kan börja först efter bedömningen."
			return nil
		}
		left, err := q.CountUnjudgedGuesses(ctx, g.ID)
		if err != nil {
			return err
		}
		if left > 0 {
			status, message = http.StatusConflict, unjudgedMessage(left)
			return nil
		}
		rows, err := q.ListPlayersWithMissions(ctx, g.ID)
		if err != nil {
			return err
		}
		order, err := shuffledOrder(len(rows))
		if err != nil {
			return err
		}
		for i, row := range rows {
			if err := q.SetRevealPosition(ctx, sqlc.SetRevealPositionParams{
				ID: row.Player.ID, RevealPosition: pgtype.Int4{Int32: int32(order[i]), Valid: true},
			}); err != nil {
				return err
			}
		}
		if _, err := q.SetRevealIndex(ctx, sqlc.SetRevealIndexParams{ID: g.ID, RevealIndex: 0}); err != nil {
			return err
		}
		_, err = q.ChangeGamePhase(ctx, sqlc.ChangeGamePhaseParams{
			ID: g.ID, FromPhase: sqlc.GamePhaseJudging, ToPhase: sqlc.GamePhaseReveal,
		})
		return err
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if status != 0 {
		writeError(w, status, message)
		return
	}
	a.publishPhase(g.ID, game.PhaseReveal)
	w.WriteHeader(http.StatusNoContent)
}

func unjudgedMessage(n int64) string {
	if n == 1 {
		return "En gissning är inte bedömd än."
	}
	return fmt.Sprintf("%d gissningar är inte bedömda än.", n)
}

// shuffledOrder returnerar en slumpad permutation av 0..n-1 (crypto/rand).
func shuffledOrder(n int) ([]int, error) {
	p := make([]int, n)
	for i := range p {
		p[i] = i
	}
	for i := n - 1; i > 0; i-- {
		j, err := rand.Int(rand.Reader, big.NewInt(int64(i+1)))
		if err != nil {
			return nil, err
		}
		p[i], p[j.Int64()] = p[j.Int64()], p[i]
	}
	return p, nil
}

// revealNext visar nästa deltagare. Efter den sista byts fasen till finished.
func (a *API) revealNext(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, ok := GameFrom(ctx)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare.")
		return
	}
	var (
		res     revealNextDTO
		status  int
		message string
		event   string
	)
	err := pgx.BeginFunc(ctx, a.DB, func(tx pgx.Tx) error {
		q := a.Q.WithTx(tx)
		locked, err := q.LockGameForGuess(ctx, g.ID)
		if err != nil {
			return err
		}
		if locked.Phase != sqlc.GamePhaseReveal {
			status, message = http.StatusConflict, "Avslöjandet pågår inte."
			return nil
		}
		rows, err := q.ListPlayersWithMissions(ctx, g.ID)
		if err != nil {
			return err
		}
		idx := int(locked.RevealIndex)
		if idx < len(rows) {
			if _, err := q.SetRevealIndex(ctx, sqlc.SetRevealIndexParams{ID: g.ID, RevealIndex: int32(idx + 1)}); err != nil {
				return err
			}
			res, event = revealNextDTO{Index: idx + 1, Phase: string(game.PhaseReveal)}, "reveal"
			return nil
		}
		if _, err := q.ChangeGamePhase(ctx, sqlc.ChangeGamePhaseParams{
			ID: g.ID, FromPhase: sqlc.GamePhaseReveal, ToPhase: sqlc.GamePhaseFinished,
		}); err != nil {
			return err
		}
		res, event = revealNextDTO{Index: idx, Phase: string(game.PhaseFinished)}, "phase"
		return nil
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if status != 0 {
		writeError(w, status, message)
		return
	}
	if event == "reveal" {
		a.Events.Publish(g.ID, "reveal", map[string]int{"index": res.Index})
	} else {
		a.publishPhase(g.ID, game.PhaseFinished)
	}
	writeJSON(w, http.StatusOK, res)
}

// getReveal visar avslöjandet för alla. I fasen reveal bara de som visats
// hittills, i finished alla plus topplistan.
func (a *API) getReveal(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	g, ok := GameFrom(ctx)
	if !ok {
		writeError(w, http.StatusNotFound, "Det finns inget spel med den koden.")
		return
	}
	if g.Phase != sqlc.GamePhaseReveal && g.Phase != sqlc.GamePhaseFinished {
		writeError(w, http.StatusConflict, "Avslöjandet har inte börjat än.")
		return
	}
	rows, err := a.Q.ListPlayersWithMissions(ctx, g.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	limit := int(g.RevealIndex)
	if g.Phase == sqlc.GamePhaseFinished {
		limit = -1
	}
	entries, err := a.buildEntries(ctx, g.ID, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	out := RevealDTO{
		Phase:       string(g.Phase),
		RevealIndex: int(g.RevealIndex),
		Total:       len(rows),
		Entries:     entries,
	}
	if g.Phase == sqlc.GamePhaseFinished {
		out.Scores, err = a.scores(ctx, g.ID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Något gick fel.")
			return
		}
	}
	writeJSON(w, http.StatusOK, out)
}

// scores räknar topplistan för alla deltagare som fått ett uppdrag.
func (a *API) scores(ctx context.Context, gameID uuid.UUID) ([]ScoreDTO, error) {
	rows, err := a.Q.ListPlayersWithMissions(ctx, gameID)
	if err != nil {
		return nil, err
	}
	guesses, err := a.Q.ListGuessesInGame(ctx, gameID)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(rows))
	people := make(map[uuid.UUID]PlayerPublicDTO, len(rows))
	for _, row := range rows {
		ids = append(ids, row.Player.ID)
		people[row.Player.ID] = guessPlayerDTO(row.Player)
	}
	judged := make([]game.JudgedGuess, 0, len(guesses))
	for _, gs := range guesses {
		judged = append(judged, game.JudgedGuess{
			ID: gs.ID, GuesserID: gs.GuesserID, TargetID: gs.TargetID, CreatedAt: gs.CreatedAt,
			Correct: gs.JudgedCorrect.Valid && gs.JudgedCorrect.Bool,
		})
	}
	out := []ScoreDTO{}
	for _, s := range game.Scores(ids, judged) {
		out = append(out, ScoreDTO{
			Player:           people[s.PlayerID],
			Points:           s.Points,
			GuessPoints:      s.GuessPoints,
			CorrectGuesses:   s.CorrectGuesses,
			FirstInGameBonus: s.FirstInGameBonus,
			SneakBonus:       s.SneakBonus,
			FirstCorrectAt:   s.FirstCorrectAt,
		})
	}
	return out, nil
}
