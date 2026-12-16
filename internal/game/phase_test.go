package game

import "testing"

func TestCanTransition(t *testing.T) {
	ok := [][2]Phase{
		{PhaseLobby, PhaseActive},
		{PhaseActive, PhaseJudging},
		{PhaseJudging, PhaseReveal},
		{PhaseReveal, PhaseFinished},
	}
	for _, c := range ok {
		if !CanTransition(c[0], c[1]) {
			t.Errorf("%s -> %s ska vara tillåtet", c[0], c[1])
		}
	}
	bad := [][2]Phase{
		{PhaseLobby, PhaseJudging},
		{PhaseActive, PhaseLobby},
		{PhaseFinished, PhaseLobby},
		{PhaseReveal, PhaseActive},
	}
	for _, c := range bad {
		if CanTransition(c[0], c[1]) {
			t.Errorf("%s -> %s ska inte vara tillåtet", c[0], c[1])
		}
	}
}
