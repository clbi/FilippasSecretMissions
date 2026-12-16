// Package migrations bäddar in databasmigreringarna (goose) i binären.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
