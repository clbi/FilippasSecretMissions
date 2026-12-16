package missions_test

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/missions"
	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

func TestLevelsFor(t *testing.T) {
	cases := map[sqlc.MissionLevel][]string{
		sqlc.MissionLevelEasy:   {"easy"},
		sqlc.MissionLevelMedium: {"easy", "medium"},
		sqlc.MissionLevelHard:   {"medium", "hard"},
	}
	for d, want := range cases {
		got := missions.LevelsFor(d)
		if fmt.Sprint(got) != fmt.Sprint(want) {
			t.Errorf("LevelsFor(%s) = %v, vill ha %v", d, got, want)
		}
	}
}

type fixture struct {
	pool *pgxpool.Pool
	game uuid.UUID
}

func newFixture(t *testing.T, difficulty string) fixture {
	t.Helper()
	pool := testdb.New(t)
	ctx := context.Background()
	var id uuid.UUID
	err := pool.QueryRow(ctx, `INSERT INTO games (code, name, starts_at, ends_at, difficulty, host_key_hash)
		VALUES ('ABCDEF', 'Test', now(), now() + interval '7 days', $1, $2) RETURNING id`,
		difficulty, randBytes()).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	return fixture{pool: pool, game: id}
}

func (f fixture) bank(t *testing.T, level string, n int) {
	t.Helper()
	for i := 0; i < n; i++ {
		_, err := f.pool.Exec(context.Background(),
			`INSERT INTO missions (id, text, category, level) VALUES ($1, $2, 'say', $3)`,
			fmt.Sprintf("%s-%03d", level, i), fmt.Sprintf("Bankuppdrag %s %d", level, i), level)
		if err != nil {
			t.Fatal(err)
		}
	}
}

func (f fixture) custom(t *testing.T, id string) {
	t.Helper()
	_, err := f.pool.Exec(context.Background(),
		`INSERT INTO missions (id, game_id, text, category, level) VALUES ($1, $2, 'Eget uppdrag', 'do', 'easy')`,
		id, f.game)
	if err != nil {
		t.Fatal(err)
	}
}

func (f fixture) player(t *testing.T, name string, host bool) uuid.UUID {
	t.Helper()
	var id uuid.UUID
	err := f.pool.QueryRow(context.Background(),
		`INSERT INTO players (game_id, name, pin_hash, token_hash, is_host) VALUES ($1, $2, 'x', $3, $4) RETURNING id`,
		f.game, name, randBytes(), host).Scan(&id)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func (f fixture) assignments(t *testing.T) map[uuid.UUID]string {
	t.Helper()
	rows, err := f.pool.Query(context.Background(), `SELECT player_id, mission_id FROM assignments WHERE game_id = $1`, f.game)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := map[uuid.UUID]string{}
	for rows.Next() {
		var p uuid.UUID
		var m string
		if err := rows.Scan(&p, &m); err != nil {
			t.Fatal(err)
		}
		out[p] = m
	}
	return out
}

func (f fixture) phase(t *testing.T) string {
	var p string
	if err := f.pool.QueryRow(context.Background(), `SELECT phase FROM games WHERE id = $1`, f.game).Scan(&p); err != nil {
		t.Fatal(err)
	}
	return p
}

func randBytes() []byte {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return b
}

func TestStartAssignsUniqueMissionsFromRightLevels(t *testing.T) {
	f := newFixture(t, "hard")
	f.bank(t, "easy", 20)
	f.bank(t, "medium", 3)
	f.bank(t, "hard", 3)
	players := []uuid.UUID{f.player(t, "A", true), f.player(t, "B", false), f.player(t, "C", false),
		f.player(t, "D", false), f.player(t, "E", false), f.player(t, "F", false)}

	if err := missions.Start(context.Background(), f.pool, f.game, 3); err != nil {
		t.Fatal(err)
	}
	if got := f.phase(t); got != "active" {
		t.Fatalf("fas = %s, vill ha active", got)
	}
	a := f.assignments(t)
	if len(a) != len(players) {
		t.Fatalf("%d utdelningar, vill ha %d", len(a), len(players))
	}
	seen := map[string]bool{}
	for _, m := range a {
		if seen[m] {
			t.Errorf("uppdrag %s utdelat två gånger", m)
		}
		seen[m] = true
		if m[:4] == "easy" {
			t.Errorf("lätt uppdrag %s i ett svårt spel", m)
		}
	}
}

func TestStartRespectsExcludedAndKeepsCustomFromHost(t *testing.T) {
	// Många körningar eftersom utdelningen är slumpad.
	for run := 0; run < 15; run++ {
		f := newFixture(t, "easy")
		f.bank(t, "easy", 3)
		f.custom(t, "egen-1")
		if _, err := f.pool.Exec(context.Background(),
			`INSERT INTO game_excluded_missions VALUES ($1, 'easy-000')`, f.game); err != nil {
			t.Fatal(err)
		}
		host := f.player(t, "Spelledare", true)
		f.player(t, "B", false)
		f.player(t, "C", false)

		if err := missions.Start(context.Background(), f.pool, f.game, 3); err != nil {
			t.Fatal(err)
		}
		a := f.assignments(t)
		if a[host] == "egen-1" {
			t.Fatal("spelledaren fick sitt eget uppdrag")
		}
		for _, m := range a {
			if m == "easy-000" {
				t.Fatal("ett bortvalt uppdrag delades ut")
			}
		}
	}
}

func TestStartNeedsLobbyPlayersAndMissions(t *testing.T) {
	ctx := context.Background()

	f := newFixture(t, "easy")
	f.bank(t, "easy", 5)
	f.player(t, "A", false)
	f.player(t, "B", false)
	if err := missions.Start(ctx, f.pool, f.game, 3); !errors.Is(err, missions.ErrTooFewPlayers) {
		t.Fatalf("2 deltagare: err = %v", err)
	}

	f.player(t, "C", false)
	f.player(t, "D", false)
	f.player(t, "E", false)
	f.player(t, "F", false)
	if err := missions.Start(ctx, f.pool, f.game, 3); !errors.Is(err, missions.ErrNotEnoughMissions) {
		t.Fatalf("6 deltagare, 5 uppdrag: err = %v", err)
	}
	if got := f.phase(t); got != "lobby" {
		t.Fatalf("misslyckad start ändrade fasen till %s", got)
	}
	if n := len(f.assignments(t)); n != 0 {
		t.Fatalf("misslyckad start lämnade %d utdelningar", n)
	}

	f.bank(t, "medium", 5) // fel nivå, hjälper inte
	if err := missions.Start(ctx, f.pool, f.game, 3); !errors.Is(err, missions.ErrNotEnoughMissions) {
		t.Fatalf("medelsvåra uppdrag i lätt spel: err = %v", err)
	}
	f.custom(t, "egen-1")
	if err := missions.Start(ctx, f.pool, f.game, 3); err != nil {
		t.Fatal(err)
	}
	if err := missions.Start(ctx, f.pool, f.game, 3); !errors.Is(err, missions.ErrWrongPhase) {
		t.Fatalf("andra start: err = %v", err)
	}
}

func TestEnsureAssignedGivesLatePlayerAMission(t *testing.T) {
	ctx := context.Background()
	f := newFixture(t, "medium")
	f.bank(t, "easy", 2)
	f.bank(t, "medium", 2)

	// I lobbyn delas inget ut.
	f.player(t, "A", false)
	if err := missions.EnsureAssigned(ctx, f.pool, f.game); err != nil {
		t.Fatal(err)
	}
	if n := len(f.assignments(t)); n != 0 {
		t.Fatalf("lobby: %d utdelningar", n)
	}

	f.player(t, "B", false)
	f.player(t, "C", false)
	if err := missions.Start(ctx, f.pool, f.game, 3); err != nil {
		t.Fatal(err)
	}
	before := f.assignments(t)
	late := f.player(t, "Sen", false)
	if err := missions.EnsureAssigned(ctx, f.pool, f.game); err != nil {
		t.Fatal(err)
	}
	after := f.assignments(t)
	if after[late] == "" {
		t.Fatal("sen deltagare fick inget uppdrag")
	}
	for p, m := range before {
		if after[p] != m {
			t.Errorf("%s bytte uppdrag från %s till %s", p, m, after[p])
		}
		if m == after[late] {
			t.Error("sen deltagare fick ett upptaget uppdrag")
		}
	}
	// Banken är slut: nästa sena deltagare får fel, inget annat ändras.
	f.player(t, "Senare", false)
	if err := missions.EnsureAssigned(ctx, f.pool, f.game); !errors.Is(err, missions.ErrNotEnoughMissions) {
		t.Fatalf("err = %v", err)
	}
}

func TestAssignOnJoin(t *testing.T) {
	ctx := context.Background()
	f := newFixture(t, "easy")
	f.bank(t, "easy", 4)
	f.player(t, "A", false)
	f.player(t, "B", false)
	f.player(t, "C", false)

	join := func(name string) uuid.UUID {
		t.Helper()
		tx, err := f.pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		var id uuid.UUID
		if err := tx.QueryRow(ctx, `INSERT INTO players (game_id, name, pin_hash, token_hash) VALUES ($1, $2, 'x', $3) RETURNING id`,
			f.game, name, randBytes()).Scan(&id); err != nil {
			t.Fatal(err)
		}
		g, err := sqlc.New(tx).LockGame(ctx, f.game)
		if err != nil {
			t.Fatal(err)
		}
		if err := missions.AssignOnJoin(ctx, tx, g, sqlc.Player{ID: id}); err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		return id
	}

	// Lobby: inget delas ut.
	d := join("D")
	if n := len(f.assignments(t)); n != 0 {
		t.Fatalf("lobby: %d utdelningar", n)
	}
	if err := missions.Start(ctx, f.pool, f.game, 3); err != nil {
		t.Fatal(err)
	}
	if f.assignments(t)[d] == "" {
		t.Fatal("D saknar uppdrag efter start")
	}
	// Banken (4) är slut: E går med ändå, utan uppdrag.
	e := join("E")
	if _, ok := f.assignments(t)[e]; ok {
		t.Fatal("E fick ett uppdrag trots tom bank")
	}
	f.custom(t, "egen-1")
	// Nästa som går med väcker utdelningen; den som väntat längst går först.
	join("G")
	if got := f.assignments(t)[e]; got != "egen-1" {
		t.Fatalf("E fick %q, vill ha egen-1", got)
	}
}
