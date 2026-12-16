package api

import "net/http"

// Register kopplar alla endpoints i api/openapi.yaml till sina handlers.
//
// withGame  slår upp {code} och lägger spelet i context (404 annars).
// withPlayer kräver deltagarcookie för spelet (401 annars).
// withHost   kräver spelledarnyckel som Bearer-token (401 annars).
func (a *API) Register(mux *http.ServeMux) {
	// Spel & identitet
	mux.HandleFunc("POST /api/games", a.createGame)
	mux.Handle("GET /api/games/{code}", a.withGame(a.getGame))
	mux.Handle("POST /api/games/{code}/players", a.withGame(a.joinGame))
	mux.Handle("POST /api/games/{code}/login", a.withGame(a.login))
	mux.Handle("POST /api/games/{code}/session", a.withGame(a.sessionFromLink))
	mux.Handle("GET /api/games/{code}/me", a.withPlayer(a.getMe))
	mux.Handle("GET /api/games/{code}/events", a.withGame(a.events))
	mux.Handle("GET /api/host/{code}", a.withHost(a.getHostView))
	mux.Handle("PATCH /api/host/{code}", a.withHost(a.updateGame))

	// Uppdrag, utdelning, logg
	mux.Handle("GET /api/games/{code}/me/mission", a.withPlayer(a.getMyMission))
	mux.Handle("POST /api/games/{code}/me/mission/seen", a.withPlayer(a.markMissionSeen))
	mux.Handle("GET /api/games/{code}/me/logs", a.withPlayer(a.listMyLogs))
	mux.Handle("POST /api/games/{code}/me/logs", a.withPlayer(a.addLog))
	mux.Handle("GET /api/games/{code}/stats", a.withGame(a.getStats))
	mux.Handle("GET /api/host/{code}/missions", a.withHost(a.listHostMissions))
	mux.Handle("POST /api/host/{code}/missions", a.withHost(a.addCustomMission))
	mux.Handle("PATCH /api/host/{code}/missions/{missionId}", a.withHost(a.setMissionExcluded))
	mux.Handle("DELETE /api/host/{code}/missions/{missionId}", a.withHost(a.deleteCustomMission))
	mux.Handle("POST /api/host/{code}/start", a.withHost(a.startGame))

	// Gissning, bedömning, avslöjande
	mux.Handle("GET /api/games/{code}/me/guesses", a.withPlayer(a.listMyGuesses))
	mux.Handle("POST /api/games/{code}/me/guesses", a.withPlayer(a.submitGuess))
	mux.Handle("POST /api/host/{code}/close-guessing", a.withHost(a.closeGuessing))
	mux.Handle("GET /api/host/{code}/judging", a.withHost(a.getJudging))
	mux.Handle("PUT /api/host/{code}/judging/{guessId}", a.withHost(a.judgeGuess))
	mux.Handle("POST /api/host/{code}/reveal/start", a.withHost(a.startReveal))
	mux.Handle("POST /api/host/{code}/reveal/next", a.withHost(a.revealNext))
	mux.Handle("GET /api/games/{code}/reveal", a.withGame(a.getReveal))

	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "Finns inte.")
	})
}
