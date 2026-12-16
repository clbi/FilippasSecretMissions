package game

import (
	"sort"
	"time"

	"github.com/google/uuid"
)

// Poäng enligt plan 3.7.
const (
	FirstInGameBonus = 3
	SneakBonus       = 3
)

// orderPoints är poängen för rätt gissning på en person efter ordning:
// först 3, sedan 2, alla senare 1.
var orderPoints = []int{3, 2}

// PointsForOrder returnerar poängen för den n:te rätta gissningen (0 = först) på en person.
func PointsForOrder(n int) int {
	if n < len(orderPoints) {
		return orderPoints[n]
	}
	return 1
}

// JudgedGuess är en bedömd gissning. ID avgör ordningen om två skickades exakt samtidigt.
type JudgedGuess struct {
	ID        int64
	GuesserID uuid.UUID
	TargetID  uuid.UUID
	CreatedAt time.Time
	Correct   bool
}

// Score är en deltagares resultat.
type Score struct {
	PlayerID         uuid.UUID
	Points           int
	GuessPoints      int
	CorrectGuesses   int
	FirstInGameBonus bool
	SneakBonus       bool
	FirstCorrectAt   *time.Time
}

// Scores räknar poäng för deltagarna (i den ordning de ges) och returnerar
// topplistan: flest poäng först, vid lika poäng den vars första rätta gissning
// skickades tidigast (deltagare utan rätt gissning sist), sedan given ordning.
func Scores(players []uuid.UUID, guesses []JudgedGuess) []Score {
	correct := make([]JudgedGuess, 0, len(guesses))
	for _, g := range guesses {
		if g.Correct {
			correct = append(correct, g)
		}
	}
	sort.SliceStable(correct, func(i, j int) bool { return before(correct[i], correct[j]) })

	byID := make(map[uuid.UUID]*Score, len(players))
	scores := make([]Score, len(players))
	for i, id := range players {
		scores[i].PlayerID = id
		byID[id] = &scores[i]
	}

	perTarget := map[uuid.UUID]int{}
	for i, g := range correct {
		s, ok := byID[g.GuesserID]
		n := perTarget[g.TargetID]
		perTarget[g.TargetID] = n + 1
		if !ok {
			continue
		}
		s.GuessPoints += PointsForOrder(n)
		s.CorrectGuesses++
		if s.FirstCorrectAt == nil {
			t := g.CreatedAt
			s.FirstCorrectAt = &t
		}
		if i == 0 {
			s.FirstInGameBonus = true
		}
	}

	for i := range scores {
		s := &scores[i]
		s.SneakBonus = perTarget[s.PlayerID] == 0
		s.Points = s.GuessPoints
		if s.FirstInGameBonus {
			s.Points += FirstInGameBonus
		}
		if s.SneakBonus {
			s.Points += SneakBonus
		}
	}

	sort.SliceStable(scores, func(i, j int) bool {
		a, b := scores[i], scores[j]
		if a.Points != b.Points {
			return a.Points > b.Points
		}
		switch {
		case a.FirstCorrectAt == nil:
			return false
		case b.FirstCorrectAt == nil:
			return true
		default:
			return a.FirstCorrectAt.Before(*b.FirstCorrectAt)
		}
	})
	return scores
}

func before(a, b JudgedGuess) bool {
	if !a.CreatedAt.Equal(b.CreatedAt) {
		return a.CreatedAt.Before(b.CreatedAt)
	}
	return a.ID < b.ID
}
