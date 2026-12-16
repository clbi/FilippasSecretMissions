// Package missions äger uppdragen: banken (ström B, bank*.go) och den hemliga
// utdelningen (ström E, assign*.go).
//
// Utdelningen följer ADR 0003: funktionerna här returnerar aldrig vilket
// uppdrag någon fick. Den enda vägen till uppdragstexten är
// sqlc.GetMyAssignment med deltagarens eget id.
package missions

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

var (
	// ErrWrongPhase: spelet är inte i den fas som krävs.
	ErrWrongPhase = errors.New("missions: fel fas")
	// ErrTooFewPlayers: för få deltagare för att starta.
	ErrTooFewPlayers = errors.New("missions: för få deltagare")
	// ErrNotEnoughMissions: det finns inte ett unikt uppdrag kvar till alla.
	ErrNotEnoughMissions = errors.New("missions: för få uppdrag")
)

// LevelsFor anger vilka nivåer i banken ett spel med svårighetsgraden d drar ur
// (plan 3.3): Lätt = lätta, Medel = lätta + medel, Svår = medel + svåra.
//
// Nivåerna returneras som text eftersom pgx inte kan skicka enum-arrayer utan
// att typen registreras.
func LevelsFor(d sqlc.MissionLevel) []string {
	switch d {
	case sqlc.MissionLevelEasy:
		return []string{"easy"}
	case sqlc.MissionLevelHard:
		return []string{"medium", "hard"}
	default:
		return []string{"easy", "medium"}
	}
}

// Start går från lobby till aktiv och delar ut ett unikt uppdrag till varje
// deltagare, allt i en transaktion. Går något fel ändras ingenting.
func Start(ctx context.Context, pool *pgxpool.Pool, gameID uuid.UUID, minPlayers int) error {
	return inTx(ctx, pool, func(q *sqlc.Queries) error {
		g, err := q.LockGame(ctx, gameID)
		if err != nil {
			return err
		}
		if g.Phase != sqlc.GamePhaseLobby {
			return ErrWrongPhase
		}
		n, err := q.CountPlayers(ctx, gameID)
		if err != nil {
			return err
		}
		if n < int64(minPlayers) {
			return ErrTooFewPlayers
		}
		if err := assignMissing(ctx, q, g); err != nil {
			return err
		}
		if _, err := q.SetGameActive(ctx, gameID); err != nil {
			return err
		}
		return nil
	})
}

// EnsureAssigned delar ut uppdrag till deltagare som saknar ett, om spelet är
// aktivt. Anropas när någon går med sent och som skyddsnät när en deltagare
// hämtar sitt uppdrag. Gör ingenting i andra faser.
func EnsureAssigned(ctx context.Context, pool *pgxpool.Pool, gameID uuid.UUID) error {
	return inTx(ctx, pool, func(q *sqlc.Queries) error {
		g, err := q.LockGame(ctx, gameID)
		if err != nil {
			return err
		}
		if g.Phase != sqlc.GamePhaseActive {
			return nil
		}
		return assignMissing(ctx, q, g)
	})
}

// AssignOnJoin passar som api.API.OnJoin och körs i samma transaktion som en
// ny deltagare skapas. Är spelet aktivt får den sena deltagaren ett uppdrag
// direkt. Är banken slut går deltagaren ändå med, men utan uppdrag
// (GET /me/mission svarar då 409).
func AssignOnJoin(ctx context.Context, tx pgx.Tx, g sqlc.Game, _ sqlc.Player) error {
	q := sqlc.New(tx)
	locked, err := q.LockGame(ctx, g.ID)
	if err != nil {
		return err
	}
	if locked.Phase != sqlc.GamePhaseActive {
		return nil
	}
	if err := assignMissing(ctx, q, locked); err != nil && !errors.Is(err, ErrNotEnoughMissions) {
		return err
	}
	return nil
}

// assignMissing kräver att spelraden är låst (LockGame) i samma transaktion,
// så att två utdelningar i samma spel aldrig kan välja samma uppdrag.
func assignMissing(ctx context.Context, q *sqlc.Queries, g sqlc.Game) error {
	players, err := q.ListUnassignedPlayers(ctx, g.ID)
	if err != nil {
		return err
	}
	levels := LevelsFor(g.Difficulty)
	for _, p := range players {
		pool, err := q.ListAssignablePool(ctx, sqlc.ListAssignablePoolParams{
			Levels:  levels,
			GameID:  g.ID,
			ForHost: p.IsHost,
		})
		if err != nil {
			return err
		}
		if len(pool) == 0 {
			return ErrNotEnoughMissions
		}
		i, err := randIndex(len(pool))
		if err != nil {
			return err
		}
		if err := q.InsertAssignment(ctx, sqlc.InsertAssignmentParams{
			PlayerID:  p.ID,
			GameID:    g.ID,
			MissionID: pool[i],
		}); err != nil {
			return err
		}
	}
	return nil
}

// randIndex ger ett jämnt fördelat tal i [0, n) från crypto/rand (plan 3.4).
func randIndex(n int) (int, error) {
	v, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		return 0, fmt.Errorf("slump: %w", err)
	}
	return int(v.Int64()), nil
}

func inTx(ctx context.Context, pool *pgxpool.Pool, fn func(q *sqlc.Queries) error) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(sqlc.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
