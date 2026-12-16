// Package testdb ger tester en migrerad, tom databas.
//
// Sätt FSM_TEST_DATABASE_URL (t.ex. postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable).
// Saknas den hoppas testet över. I CI finns den alltid.
package testdb

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/url"
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/clbi/FilippasSecretMissions/internal/db"
)

// New skapar en ny databas med eget namn, kör migreringarna och tar bort den när testet är klart.
func New(t testing.TB) *pgxpool.Pool {
	t.Helper()
	base := os.Getenv("FSM_TEST_DATABASE_URL")
	if base == "" {
		t.Skip("FSM_TEST_DATABASE_URL saknas, hoppar över databastest")
	}
	ctx := context.Background()
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	name := "fsm_test_" + hex.EncodeToString(b)

	admin, err := pgx.Connect(ctx, base)
	if err != nil {
		t.Fatalf("anslut: %v", err)
	}
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatalf("skapa databas: %v", err)
	}
	u, err := url.Parse(base)
	if err != nil {
		t.Fatal(err)
	}
	u.Path = "/" + name
	dbURL := u.String()

	if err := db.Migrate(ctx, dbURL); err != nil {
		t.Fatalf("migrera: %v", err)
	}
	pool, err := db.Open(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		pool.Close()
		_, _ = admin.Exec(context.Background(), "DROP DATABASE IF EXISTS "+name+" WITH (FORCE)")
		_ = admin.Close(context.Background())
	})
	return pool
}
