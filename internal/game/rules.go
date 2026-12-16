package game

import "time"

// GuessingOpen säger om gissningen är öppen: fasen är aktiv och slutdatum inte passerat.
func GuessingOpen(phase Phase, now, endsAt time.Time) bool {
	return phase == PhaseActive && now.Before(endsAt)
}

// AllGuessed säger om alla har gissat på alla andra (då stängs gissningen tidigare).
// Varje deltagare gissar en gång på var och en av de andra.
func AllGuessed(players, guesses int64) bool {
	return players >= 2 && guesses >= players*(players-1)
}
