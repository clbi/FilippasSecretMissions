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
	// MasterEmail och MasterPasswordHash är inloggningen till /master. Hashen är
	// argon2id i PHC-format (se auth.HashPIN). Lösenordet i klartext finns aldrig i repot.
	MasterEmail        string
	MasterPasswordHash string
}

// Standardinloggning till /master. Kan bytas med FSM_MASTER_EMAIL och
// FSM_MASTER_PASSWORD_HASH (t.ex. om lösenordet behöver bytas).
const (
	defaultMasterEmail        = "claes@tootit.se"
	defaultMasterPasswordHash = "$argon2id$v=19$m=19456,t=2,p=1$mWKOtzxxxU/LN5Kjfr5yLg$xDA1Y34FWODMrvQZ5QKEPfVtfqFCfaOp4TRv0PYGIm4"
)

func FromEnv() (Config, error) {
	c := Config{
		Addr:          getenv("FSM_ADDR", ":8080"),
		DatabaseURL:   os.Getenv("FSM_DATABASE_URL"),
		BaseURL:       getenv("FSM_BASE_URL", "https://missions.tootit.se"),
		SecureCookies: true,

		MasterEmail:        getenv("FSM_MASTER_EMAIL", defaultMasterEmail),
		MasterPasswordHash: getenv("FSM_MASTER_PASSWORD_HASH", defaultMasterPasswordHash),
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
