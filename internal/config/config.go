// Package config läser inställningar från miljövariabler.
package config

import (
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	// Addr är adressen servern lyssnar på, t.ex. ":8080".
	Addr string
	// DatabaseURL är en Postgres-URL, t.ex. postgres://fsm:...@db:5432/fsm?sslmode=disable.
	DatabaseURL string
	// BaseURL är den publika adressen, används i delningslänkar och Origin-kontroll.
	BaseURL string
	// SecureCookies sätter Secure-flaggan på cookies. Av bara i lokal utveckling över http.
	SecureCookies bool
}

func FromEnv() (Config, error) {
	c := Config{
		Addr:          getenv("FSM_ADDR", ":8080"),
		DatabaseURL:   os.Getenv("FSM_DATABASE_URL"),
		BaseURL:       getenv("FSM_BASE_URL", "https://missions.tootit.se"),
		SecureCookies: true,
	}
	if v := os.Getenv("FSM_SECURE_COOKIES"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return c, fmt.Errorf("FSM_SECURE_COOKIES: %w", err)
		}
		c.SecureCookies = b
	}
	if c.DatabaseURL == "" {
		return c, fmt.Errorf("FSM_DATABASE_URL saknas")
	}
	return c, nil
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
