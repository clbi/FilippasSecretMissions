package api

import (
	"errors"
	"net/http"

	"github.com/clbi/FilippasSecretMissions/internal/sse"
)

// Ström D (spel & identitet) äger den här filen.
//
// GET /api/games/{code}/events: Server-Sent Events för spelet. Hubben finns i
// internal/sse och sätts som a.Events i New. Andra strömmar publicerar med
// a.Events.Publish(gameID, "phase"|"players"|"stats"|"reveal", data) och får
// aldrig skicka uppdragstext eller gissningar (ADR 0003).

func (a *API) events(w http.ResponseWriter, r *http.Request) {
	g, _ := GameFrom(r.Context())
	hub, ok := a.Events.(*sse.Hub)
	if !ok {
		writeError(w, http.StatusNotImplemented, "Realtidsuppdateringar är avstängda.")
		return
	}
	initial, err := sse.NewEvent("phase", map[string]string{"phase": string(g.Phase)})
	if err != nil {
		internalError(w, r, err)
		return
	}
	if err := hub.Serve(w, r, g.ID, initial); err != nil {
		if errors.Is(err, sse.ErrTooMany) {
			w.Header().Set("Retry-After", "10")
			writeError(w, http.StatusServiceUnavailable, "För många anslutna just nu. Försöker igen strax.")
			return
		}
		internalError(w, r, err)
	}
}
