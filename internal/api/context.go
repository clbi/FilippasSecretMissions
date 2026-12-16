package api

import (
	"context"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
)

type ctxKey int

const (
	gameKey ctxKey = iota
	playerKey
)

// WithGame lägger spelet i context. Sätts av mellanvarorna withGame/withPlayer/withHost.
func WithGame(ctx context.Context, g sqlc.Game) context.Context {
	return context.WithValue(ctx, gameKey, g)
}

// GameFrom hämtar spelet som mellanvaran slog upp från {code}.
func GameFrom(ctx context.Context) (sqlc.Game, bool) {
	g, ok := ctx.Value(gameKey).(sqlc.Game)
	return g, ok
}

// WithPlayer lägger den inloggade deltagaren i context. Tester kan använda den direkt.
func WithPlayer(ctx context.Context, p sqlc.Player) context.Context {
	return context.WithValue(ctx, playerKey, p)
}

// PlayerFrom hämtar den inloggade deltagaren.
func PlayerFrom(ctx context.Context) (sqlc.Player, bool) {
	p, ok := ctx.Value(playerKey).(sqlc.Player)
	return p, ok
}
