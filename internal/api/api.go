// Package api implementerar HTTP-API:t enligt api/openapi.yaml.
//
// Filerna är uppdelade per arbetsström så att flera kan jobba parallellt:
//
//	routes.go, api.go, context.go, respond.go  grund (ändras sällan)
//	identity.go, games.go, events.go            spel & identitet
//	missions.go, me.go, stats.go                uppdrag, utdelning, logg
//	guesses.go, judging.go, reveal.go           gissning, bedömning, poäng
//
// Hemlighållning (ADR 0003): bygg alltid svar från typerna i dto.go, aldrig
// direkt från sqlc-modellerna.
package api

import (
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/config"
	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

// MaxPlayers är största antalet deltagare i ett spel (plan: 3–10).
const (
	MinPlayers = 3
	MaxPlayers = 10
)

// Broker skickar realtidshändelser (SSE) till alla klienter i ett spel.
type Broker interface {
	Publish(gameID uuid.UUID, event string, data any)
}

// NopBroker skickar ingenting. Används i tester och tills SSE är på plats.
type NopBroker struct{}

func (NopBroker) Publish(uuid.UUID, string, any) {}

type API struct {
	DB     *pgxpool.Pool
	Q      *sqlc.Queries
	Cfg    config.Config
	Events Broker
	// Now returnerar aktuell tid. Byts ut i tester.
	Now func() time.Time
}

func New(pool *pgxpool.Pool, cfg config.Config) *API {
	return &API{
		DB:     pool,
		Q:      sqlc.New(pool),
		Cfg:    cfg,
		Events: NopBroker{},
		Now:    time.Now,
	}
}
