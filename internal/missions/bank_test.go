package missions

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/clbi/FilippasSecretMissions/internal/testdb"
)

func TestBankCountsAndDistribution(t *testing.T) {
	ms, err := Bank()
	if err != nil {
		t.Fatal(err)
	}
	if len(ms) != 1200 {
		t.Fatalf("banken har %d uppdrag, ska ha 1 200", len(ms))
	}
	counts := map[string]int{}
	for _, m := range ms {
		counts[m.Level+"/"+m.Category]++
	}
	for _, l := range Levels {
		for _, c := range Categories {
			if got := counts[l+"/"+c]; got != 200 {
				t.Errorf("%s/%s: %d uppdrag, ska vara 200", l, c, got)
			}
		}
	}
	if len(counts) != len(Levels)*len(Categories) {
		t.Errorf("okända nivåer eller kategorier: %v", counts)
	}
}

func TestBankIDsAreSequential(t *testing.T) {
	ms, err := Bank()
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, m := range ms {
		seen[m.ID] = true
	}
	// Alla id:n 001–200 i varje grupp ska finnas, så att luckor syns.
	for _, l := range Levels {
		for _, c := range Categories {
			for i := 1; i <= 200; i++ {
				id := fmt.Sprintf("%s-%s-%03d", l, c, i)
				if !seen[id] {
					t.Errorf("saknar %s", id)
				}
			}
		}
	}
}

func TestValidateBankFindsProblems(t *testing.T) {
	cases := map[string][]BankMission{
		"dubblett-id": {
			{ID: "easy-say-001", Level: "easy", Category: "say", Text: "Säg hej."},
			{ID: "easy-say-001", Level: "easy", Category: "say", Text: "Säg hå."},
		},
		"dubblett-text": {
			{ID: "easy-say-001", Level: "easy", Category: "say", Text: "Säg hej."},
			{ID: "hard-do-001", Level: "hard", Category: "do", Text: "säg HEJ!"},
		},
		"fel-prefix": {{ID: "easy-do-001", Level: "easy", Category: "say", Text: "Säg hej."}},
		"fel-id":     {{ID: "x1", Level: "easy", Category: "say", Text: "Säg hej."}},
		"kort-text":  {{ID: "easy-say-001", Level: "easy", Category: "say", Text: "Hi"}},
		"lång-text":  {{ID: "easy-say-001", Level: "easy", Category: "say", Text: strings.Repeat("å", 201)}},
		"mellanslag": {{ID: "easy-say-001", Level: "easy", Category: "say", Text: " Säg hej."}},
		"fel-nivå":   {{ID: "easy-say-001", Level: "lätt", Category: "say", Text: "Säg hej."}},
	}
	for name, ms := range cases {
		if err := ValidateBank(ms); err == nil {
			t.Errorf("%s: förväntade fel", name)
		}
	}
}

func TestParseBankRejectsUnknownFields(t *testing.T) {
	_, err := ParseBank([]byte("missions:\n  - {id: easy-say-001, level: easy, category: say, text: 'Hej då', nivå: easy}\n"))
	if err == nil {
		t.Fatal("förväntade fel för okänt fält")
	}
}

func TestLoadBankIsIdempotent(t *testing.T) {
	pool := testdb.New(t)
	ctx := context.Background()

	n, err := LoadEmbeddedBank(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if n != 1200 {
		t.Fatalf("första inläsningen: %d rader, ska vara 1 200", n)
	}
	n, err = LoadEmbeddedBank(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("andra inläsningen ändrade %d rader, ska vara 0", n)
	}

	var total, perGroup int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM missions WHERE game_id IS NULL`).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 1200 {
		t.Fatalf("tabellen har %d bankuppdrag", total)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM missions WHERE level = 'medium' AND category = 'do'`).Scan(&perGroup); err != nil {
		t.Fatal(err)
	}
	if perGroup != 200 {
		t.Fatalf("medium/do: %d", perGroup)
	}

	// En ändrad text uppdateras, resten lämnas orört.
	ms, _ := Bank()
	ms[0].Text = "Ny text för testet."
	n, err = LoadBank(ctx, pool, ms)
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("ändrad text: %d rader, ska vara 1", n)
	}
	var text string
	if err := pool.QueryRow(ctx, `SELECT text FROM missions WHERE id = $1`, ms[0].ID).Scan(&text); err != nil {
		t.Fatal(err)
	}
	if text != ms[0].Text {
		t.Fatalf("texten uppdaterades inte: %q", text)
	}
}
