package mordgata

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
)

// CaseID är den enda mordgåtan just nu: "Den sista glöggen".
const CaseID = "sista-gloggen"

// Suspects är id:n för de 20 misstänkta, i samma ordning som i frontenden
// (web/src/mordgata/content/suspects.ts).
var Suspects = []string{
	"katarina", "oskar", "ebba", "maria", "sofia",
	"rasmus", "fredrik", "anders", "peter", "goran",
	"lena", "tomas", "viktor", "pernilla", "hanna",
	"jonas", "elin", "bengt", "ida", "mikael",
}

// culpritHash är SHA-256 av "<CaseID>:<id>" för mördaren. Svaret står inte i
// klartext, så det går inte att hitta det genom att söka i koden efter ett namn.
const culpritHash = "7720250faf93526761e9f850cbf6d1d641624abdc47d825cd29578eec68adaa1"

// IsSuspect säger om id är en av de misstänkta.
func IsSuspect(id string) bool {
	for _, s := range Suspects {
		if s == id {
			return true
		}
	}
	return false
}

// IsCulprit säger om id är mördaren.
func IsCulprit(id string) bool {
	sum := sha256.Sum256([]byte(CaseID + ":" + id))
	want, _ := hex.DecodeString(culpritHash)
	return subtle.ConstantTimeCompare(sum[:], want) == 1
}

// Solution är avslöjandet. Det skickas bara till den som anklagat rätt person.
var Solution = []string{
	"Sofia Ek, varvets redovisningskonsult, hade i två år skickat falska fakturor från Nordkust Marinservice AB. Bolaget stod på hennes mamma Gunnel och hade Sofias adress, Strandvägen 9. Totalt 1 380 000 kronor.",
	"Henrik trodde först att delägaren Maria låg bakom. På lördagen åkte han till bolagets adress, fotade brevlådan och förstod att det var Sofia. \"Inte Maria. Jag har varit fel hela tiden.\"",
	"Klockan 22.41 skrev han till henne: möt mig på varvet 23.30, annars går jag till polisen på måndag. Sofia svarade att hon hade migrän och skulle åka hem. I stället körde hon sin vita Passat kombi till varvet.",
	"23.24 slog hon sin gamla grindkod. Den var spärrad sedan september och nekades. 23.32 kom hon in med Fredriks kod 4471, som han själv hade skrivit i varvets gruppchatt.",
	"Henrik avslutade videosamtalet med Maria när han såg att någon kom. På bryggan grälade de, och 23.38 slog Sofia honom med en båtshake. Hans klocka upptäckte fallet. Sofia avbröt nödsamtalet.",
	"Mellan 23.48 och 23.53 använde hon hans telefon. Hon raderade sitt sms och mejlet om fakturorna och lade registreringsbeviset i papperskorgen. Hon glömde att tömma papperskorgen, och hon tittade aldrig i hans anteckningar.",
	"23.55 gick hon ut genom grinden. Två minuter senare körde den ljusa kombin österut, mot Strandvägen.",
}
