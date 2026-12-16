// Package web bäddar in den byggda React-appen (web/dist) i Go-binären.
package web

import "embed"

// Dist innehåller resultatet av `npm run build`. Innan frontend är byggd finns bara .gitkeep.
//
//go:embed all:dist
var Dist embed.FS
