package api

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/clbi/FilippasSecretMissions/internal/db/sqlc"
	"github.com/clbi/FilippasSecretMissions/internal/missions"
)

// Ström E (uppdrag, utdelning, logg) äger den här filen.
//
// Spelledarens uppdragslista visar banken och egna uppdrag, men aldrig vem som
// fått vilket (ADR 0003).

func (a *API) hostGame(w http.ResponseWriter, r *http.Request) (sqlc.Game, bool) {
	g, ok := GameFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Du är inte spelledare för det här spelet.")
	}
	return g, ok
}

func requireLobby(w http.ResponseWriter, g sqlc.Game) bool {
	if g.Phase != sqlc.GamePhaseLobby {
		writeError(w, http.StatusConflict, "Uppdragen går bara att ändra innan spelet har startat.")
		return false
	}
	return true
}

func (a *API) listHostMissions(w http.ResponseWriter, r *http.Request) {
	g, ok := a.hostGame(w, r)
	if !ok {
		return
	}
	rows, err := a.Q.ListHostMissions(r.Context(), sqlc.ListHostMissionsParams{
		GameID: g.ID,
		Levels: missions.LevelsFor(g.Difficulty),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	out := make([]HostMissionDTO, 0, len(rows))
	for _, m := range rows {
		out = append(out, HostMissionDTO{
			ID:       m.ID,
			Text:     m.Text,
			Category: string(m.Category),
			Level:    string(m.Level),
			Custom:   m.Custom,
			Excluded: m.Excluded,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *API) addCustomMission(w http.ResponseWriter, r *http.Request) {
	g, ok := a.hostGame(w, r)
	if !ok {
		return
	}
	var req struct {
		Text     string `json:"text"`
		Category string `json:"category"`
		Level    string `json:"level"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Felaktig förfrågan.")
		return
	}
	text := strings.TrimSpace(req.Text)
	if n := utf8.RuneCountInString(text); n < 3 || n > 200 {
		writeError(w, http.StatusBadRequest, "Uppdraget ska vara 3–200 tecken.")
		return
	}
	cat := sqlc.MissionCategory(req.Category)
	if cat != sqlc.MissionCategorySay && cat != sqlc.MissionCategoryDo {
		writeError(w, http.StatusBadRequest, "Välj Säga något eller Göra något.")
		return
	}
	lvl := sqlc.MissionLevel(req.Level)
	if lvl != sqlc.MissionLevelEasy && lvl != sqlc.MissionLevelMedium && lvl != sqlc.MissionLevelHard {
		writeError(w, http.StatusBadRequest, "Välj Lätt, Medel eller Svår.")
		return
	}
	if !requireLobby(w, g) {
		return
	}
	id, err := customMissionID()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	m, err := a.Q.InsertCustomMission(r.Context(), sqlc.InsertCustomMissionParams{
		ID: id, GameID: g.ID, Text: text, Category: cat, Level: lvl,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	writeJSON(w, http.StatusCreated, HostMissionDTO{
		ID:       m.ID,
		Text:     m.Text,
		Category: string(m.Category),
		Level:    string(m.Level),
		Custom:   true,
	})
}

func (a *API) setMissionExcluded(w http.ResponseWriter, r *http.Request) {
	g, ok := a.hostGame(w, r)
	if !ok {
		return
	}
	var req struct {
		Excluded *bool `json:"excluded"`
	}
	if err := decodeJSON(w, r, &req); err != nil || req.Excluded == nil {
		writeError(w, http.StatusBadRequest, "Felaktig förfrågan.")
		return
	}
	if !requireLobby(w, g) {
		return
	}
	id := r.PathValue("missionId")
	_, err := a.Q.GetMissionForGame(r.Context(), sqlc.GetMissionForGameParams{ID: id, GameID: g.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Uppdraget finns inte.")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if *req.Excluded {
		err = a.Q.ExcludeMission(r.Context(), sqlc.ExcludeMissionParams{GameID: g.ID, MissionID: id})
	} else {
		err = a.Q.IncludeMission(r.Context(), sqlc.IncludeMissionParams{GameID: g.ID, MissionID: id})
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) deleteCustomMission(w http.ResponseWriter, r *http.Request) {
	g, ok := a.hostGame(w, r)
	if !ok {
		return
	}
	if !requireLobby(w, g) {
		return
	}
	n, err := a.Q.DeleteCustomMission(r.Context(), sqlc.DeleteCustomMissionParams{
		ID: r.PathValue("missionId"), GameID: g.ID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "Det finns inget eget uppdrag med det id:t.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) startGame(w http.ResponseWriter, r *http.Request) {
	g, ok := a.hostGame(w, r)
	if !ok {
		return
	}
	err := missions.Start(r.Context(), a.DB, g.ID, MinPlayers)
	switch {
	case errors.Is(err, missions.ErrWrongPhase):
		writeError(w, http.StatusConflict, "Spelet har redan startat.")
		return
	case errors.Is(err, missions.ErrTooFewPlayers):
		writeError(w, http.StatusConflict, "Det behövs minst 3 deltagare för att starta.")
		return
	case errors.Is(err, missions.ErrNotEnoughMissions):
		writeError(w, http.StatusConflict, "Det finns inte tillräckligt med uppdrag. Ta tillbaka några eller lägg till egna.")
		return
	case err != nil:
		writeError(w, http.StatusInternalServerError, "Något gick fel.")
		return
	}
	a.Events.Publish(g.ID, "phase", map[string]string{"phase": string(sqlc.GamePhaseActive)})
	w.WriteHeader(http.StatusNoContent)
}

// customMissionID ger egna uppdrag ett id som inte krockar med bankens.
func customMissionID() (string, error) {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "egen-" + hex.EncodeToString(b), nil
}
