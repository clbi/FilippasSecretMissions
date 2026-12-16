package missions

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
	"go.yaml.in/yaml/v3"

	bankfile "github.com/clbi/FilippasSecretMissions/missions"
)

// BankMission är ett uppdrag i uppdragsbanken så som det står i YAML-filen.
type BankMission struct {
	ID       string `yaml:"id"`
	Level    string `yaml:"level"`
	Category string `yaml:"category"`
	Text     string `yaml:"text"`
}

type bankFile struct {
	Missions []BankMission `yaml:"missions"`
}

var (
	// Levels och Categories är de värden som enum-typerna i databasen tillåter.
	Levels     = []string{"easy", "medium", "hard"}
	Categories = []string{"say", "do"}

	bankIDPattern = regexp.MustCompile(`^(easy|medium|hard)-(say|do)-[0-9]{3}$`)
)

// Bank läser och validerar den inbäddade uppdragsbanken.
func Bank() ([]BankMission, error) {
	ms, err := ParseBank(bankfile.BankYAML)
	if err != nil {
		return nil, err
	}
	if err := ValidateBank(ms); err != nil {
		return nil, err
	}
	return ms, nil
}

// ParseBank tolkar YAML. Okända fält är fel, så att stavfel i filen märks.
func ParseBank(data []byte) ([]BankMission, error) {
	dec := yaml.NewDecoder(bytes.NewReader(data))
	dec.KnownFields(true)
	var f bankFile
	if err := dec.Decode(&f); err != nil {
		return nil, fmt.Errorf("uppdragsbanken: %w", err)
	}
	return f.Missions, nil
}

// ValidateBank kontrollerar varje uppdrag och att inga id:n eller texter
// förekommer två gånger. Antal per nivå och kategori kontrolleras i testet.
func ValidateBank(ms []BankMission) error {
	var errs []error
	ids := make(map[string]bool, len(ms))
	texts := make(map[string]string, len(ms))
	for i, m := range ms {
		where := fmt.Sprintf("uppdrag %d (%s)", i+1, m.ID)
		if !bankIDPattern.MatchString(m.ID) {
			errs = append(errs, fmt.Errorf("%s: id ska se ut som easy-say-001", where))
		} else if !strings.HasPrefix(m.ID, m.Level+"-"+m.Category+"-") {
			errs = append(errs, fmt.Errorf("%s: id stämmer inte med nivå %q och kategori %q", where, m.Level, m.Category))
		}
		if ids[m.ID] {
			errs = append(errs, fmt.Errorf("%s: id finns redan", where))
		}
		ids[m.ID] = true
		n := utf8.RuneCountInString(m.Text)
		if n < 3 || n > 200 {
			errs = append(errs, fmt.Errorf("%s: texten är %d tecken, ska vara 3–200", where, n))
		}
		if m.Text != strings.TrimSpace(m.Text) {
			errs = append(errs, fmt.Errorf("%s: texten har mellanslag i början eller slutet", where))
		}
		key := normalize(m.Text)
		if prev, ok := texts[key]; ok {
			errs = append(errs, fmt.Errorf("%s: samma text som %s", where, prev))
		}
		texts[key] = m.ID
	}
	return errors.Join(errs...)
}

// normalize gör texter jämförbara: gemener, bara bokstäver och siffror.
func normalize(s string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r == 'å' || r == 'ä' || r == 'ö' || r == 'é' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

// Execer är det som behövs av en pgxpool.Pool, pgx.Conn eller pgx.Tx.
type Execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

const upsertBankSQL = `
INSERT INTO missions (id, game_id, text, category, level)
SELECT t.id, NULL, t.text, t.category::mission_category, t.level::mission_level
FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS t(id, text, category, level)
ON CONFLICT (id) DO UPDATE
SET text = EXCLUDED.text, category = EXCLUDED.category, level = EXCLUDED.level
WHERE missions.game_id IS NULL
  AND (missions.text, missions.category, missions.level)
      IS DISTINCT FROM (EXCLUDED.text, EXCLUDED.category, EXCLUDED.level)`

// LoadBank skriver uppdragsbanken till tabellen missions (game_id NULL).
// Den är idempotent: nya uppdrag läggs till, ändrade uppdateras och
// oförändrade lämnas orörda. Uppdrag som tagits bort ur filen ligger kvar,
// eftersom utdelningar kan peka på dem. Returnerar antal tillagda eller
// ändrade rader.
func LoadBank(ctx context.Context, db Execer, ms []BankMission) (int64, error) {
	ids := make([]string, len(ms))
	texts := make([]string, len(ms))
	cats := make([]string, len(ms))
	levels := make([]string, len(ms))
	for i, m := range ms {
		ids[i], texts[i], cats[i], levels[i] = m.ID, m.Text, m.Category, m.Level
	}
	tag, err := db.Exec(ctx, upsertBankSQL, ids, texts, cats, levels)
	if err != nil {
		return 0, fmt.Errorf("läs in uppdragsbanken: %w", err)
	}
	return tag.RowsAffected(), nil
}

// LoadEmbeddedBank validerar den inbäddade banken och läser in den.
func LoadEmbeddedBank(ctx context.Context, db Execer) (int64, error) {
	ms, err := Bank()
	if err != nil {
		return 0, err
	}
	return LoadBank(ctx, db, ms)
}
