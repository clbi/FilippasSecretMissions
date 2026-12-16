// Package missions bäddar in uppdragsbanken (bank.sv.yaml) i binären.
// Inläsning och validering finns i internal/missions.
package missions

import _ "embed"

// BankYAML är innehållet i bank.sv.yaml.
//
//go:embed bank.sv.yaml
var BankYAML []byte
