// Kommandot fsm är hela appen: `fsm serve` (standard), `fsm migrate` och
// `fsm healthcheck` (för containerns HEALTHCHECK, eftersom imagen saknar skal).
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/clbi/FilippasSecretMissions/internal/api"
	"github.com/clbi/FilippasSecretMissions/internal/config"
	"github.com/clbi/FilippasSecretMissions/internal/db"
	"github.com/clbi/FilippasSecretMissions/internal/missions"
	"github.com/clbi/FilippasSecretMissions/internal/server"
)

func main() {
	cmd := "serve"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}
	var err error
	switch cmd {
	case "serve":
		err = serve()
	case "migrate":
		err = migrate()
	case "healthcheck":
		err = healthcheck()
	default:
		err = fmt.Errorf("okänt kommando %q (serve, migrate, healthcheck)", cmd)
	}
	if err != nil {
		slog.Error("fsm", "err", err)
		os.Exit(1)
	}
}

func migrate() error {
	cfg, err := config.FromEnv()
	if err != nil {
		return err
	}
	ctx := context.Background()
	if err := db.Migrate(ctx, cfg.DatabaseURL); err != nil {
		return err
	}
	pool, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	return loadBank(ctx, pool)
}

// loadBank läser in uppdragsbanken (idempotent) efter migreringarna.
func loadBank(ctx context.Context, pool missions.Execer) error {
	n, err := missions.LoadEmbeddedBank(ctx, pool)
	if err != nil {
		return err
	}
	slog.Info("uppdragsbanken inläst", "ändrade", n)
	return nil
}

func serve() error {
	cfg, err := config.FromEnv()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := db.Migrate(ctx, cfg.DatabaseURL); err != nil {
		return fmt.Errorf("migrera: %w", err)
	}
	pool, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := loadBank(ctx, pool); err != nil {
		return err
	}

	a := api.New(pool, cfg)
	// Stänger gissningen i spel som passerat slutdatum, även om ingen gör något anrop.
	go a.RunPhaseTicker(ctx, time.Minute)
	health := func(w http.ResponseWriter, r *http.Request) {
		c, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := pool.Ping(c); err != nil {
			http.Error(w, "db", http.StatusServiceUnavailable)
			return
		}
		_, _ = w.Write([]byte("ok"))
	}
	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           server.New(a, health),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		IdleTimeout:       120 * time.Second,
		// Ingen WriteTimeout: SSE-anslutningar är långlivade.
	}
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	slog.Info("fsm lyssnar", "addr", cfg.Addr)
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func healthcheck() error {
	addr := os.Getenv("FSM_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	if strings.HasPrefix(addr, ":") {
		addr = "127.0.0.1" + addr
	}
	c := http.Client{Timeout: 3 * time.Second}
	resp, err := c.Get("http://" + addr + "/healthz")
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("healthz: %s", resp.Status)
	}
	return nil
}
