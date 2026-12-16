// Package game innehåller spelregler utan I/O: faser, poäng och tidsregler.
// Ström F äger paketet (utom Phase-typerna nedan, som är grund).
package game

// Phase är spelets läge. Värdena matchar enum game_phase i databasen.
type Phase string

const (
	PhaseLobby    Phase = "lobby"
	PhaseActive   Phase = "active"
	PhaseJudging  Phase = "judging"
	PhaseReveal   Phase = "reveal"
	PhaseFinished Phase = "finished"
)

// next anger tillåtna fasbyten. Bara servern byter fas.
var next = map[Phase]Phase{
	PhaseLobby:   PhaseActive,
	PhaseActive:  PhaseJudging,
	PhaseJudging: PhaseReveal,
	PhaseReveal:  PhaseFinished,
}

// CanTransition säger om from -> to är ett tillåtet fasbyte.
func CanTransition(from, to Phase) bool {
	return next[from] == to
}
