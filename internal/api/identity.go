package api

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// Ström D (spel & identitet) äger den här filen.

// withGame slår upp spelet från {code}.
func (a *API) withGame(h http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		g, err := a.Q.GetGameByCode(r.Context(), r.PathValue("code"))
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "Det finns inget spel med den koden.")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Något gick fel.")
			return
		}
		h(w, r.WithContext(WithGame(r.Context(), g)))
	})
}

// withPlayer kräver deltagarcookie `fsm_<KOD>`. TODO(D): implementera.
func (a *API) withPlayer(h http.HandlerFunc) http.Handler {
	return a.withGame(notImplemented)
}

// withHost kräver `Authorization: Bearer <spelledarnyckel>`. TODO(D): implementera.
func (a *API) withHost(h http.HandlerFunc) http.Handler {
	return a.withGame(notImplemented)
}

func (a *API) joinGame(w http.ResponseWriter, r *http.Request)        { notImplemented(w, r) }
func (a *API) login(w http.ResponseWriter, r *http.Request)           { notImplemented(w, r) }
func (a *API) sessionFromLink(w http.ResponseWriter, r *http.Request) { notImplemented(w, r) }
func (a *API) getMe(w http.ResponseWriter, r *http.Request)           { notImplemented(w, r) }
