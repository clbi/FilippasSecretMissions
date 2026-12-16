package db_test

import (
	"context"
	"testing"

	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

func TestMigrationsCreateSchema(t *testing.T) {
	pool := testdb.New(t)
	for _, table := range []string{"games", "players", "missions", "game_excluded_missions", "assignments", "mission_logs", "guesses"} {
		var ok bool
		err := pool.QueryRow(context.Background(),
			"SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = $1)", table).Scan(&ok)
		if err != nil || !ok {
			t.Errorf("tabell %s saknas (err=%v)", table, err)
		}
	}
}
