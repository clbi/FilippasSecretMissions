package api

import (
	"time"

	"github.com/google/uuid"
)

// Svarstyper enligt api/openapi.yaml. Lägg till fält här, inte i sqlc-modellerna.

type ErrorDTO struct {
	Message string `json:"message"`
}

type AvatarDTO struct {
	Color string `json:"color"`
	Hat   string `json:"hat,omitempty"`
	Emoji string `json:"emoji,omitempty"`
}

type PlayerPublicDTO struct {
	ID     uuid.UUID `json:"id"`
	Name   string    `json:"name"`
	Avatar AvatarDTO `json:"avatar"`
	IsHost bool      `json:"isHost"`
}

type GamePublicDTO struct {
	Code       string            `json:"code"`
	Name       string            `json:"name"`
	StartsAt   time.Time         `json:"startsAt"`
	EndsAt     time.Time         `json:"endsAt"`
	Phase      string            `json:"phase"`
	Theme      string            `json:"theme"`
	Difficulty string            `json:"difficulty"`
	GoalCount  *int32            `json:"goalCount"`
	Players    []PlayerPublicDTO `json:"players"`
	MaxPlayers int               `json:"maxPlayers"`
}

type MeDTO struct {
	Player   PlayerPublicDTO `json:"player"`
	GameCode string          `json:"gameCode"`
}

type SessionResponseDTO struct {
	Me          MeDTO  `json:"me"`
	PersonalURL string `json:"personalUrl"`
}

type MissionDTO struct {
	Text     string `json:"text"`
	Category string `json:"category"`
	Level    string `json:"level"`
}

type LogEntryDTO struct {
	ID     int64     `json:"id"`
	Note   string    `json:"note"`
	DoneAt time.Time `json:"doneAt"`
}

type MyGuessDTO struct {
	TargetID  uuid.UUID `json:"targetId"`
	Text      string    `json:"text"`
	CreatedAt time.Time `json:"createdAt"`
}

type StatsDTO struct {
	Phase       string    `json:"phase"`
	TotalLogs   int64     `json:"totalLogs"`
	PlayerCount int64     `json:"playerCount"`
	EndsAt      time.Time `json:"endsAt"`
	ServerTime  time.Time `json:"serverTime"`
	MyLogs      *int64    `json:"myLogs"`
	GoalCount   *int32    `json:"goalCount"`
}

type JudgingGuessDTO struct {
	ID        int64           `json:"id"`
	Guesser   PlayerPublicDTO `json:"guesser"`
	Text      string          `json:"text"`
	CreatedAt time.Time       `json:"createdAt"`
	Correct   *bool           `json:"correct"`
}

type JudgingTargetDTO struct {
	Target  PlayerPublicDTO   `json:"target"`
	Mission MissionDTO        `json:"mission"`
	Guesses []JudgingGuessDTO `json:"guesses"`
}

type RevealEntryDTO struct {
	Player  PlayerPublicDTO   `json:"player"`
	Mission MissionDTO        `json:"mission"`
	Logs    []LogEntryDTO     `json:"logs"`
	Guesses []JudgingGuessDTO `json:"guesses"`
}

type ScoreDTO struct {
	Player           PlayerPublicDTO `json:"player"`
	Points           int             `json:"points"`
	GuessPoints      int             `json:"guessPoints"`
	CorrectGuesses   int             `json:"correctGuesses"`
	FirstInGameBonus bool            `json:"firstInGameBonus"`
	SneakBonus       bool            `json:"sneakBonus"`
	FirstCorrectAt   *time.Time      `json:"firstCorrectAt"`
}

type RevealDTO struct {
	Phase       string           `json:"phase"`
	RevealIndex int              `json:"revealIndex"`
	Total       int              `json:"total"`
	Entries     []RevealEntryDTO `json:"entries"`
	Scores      []ScoreDTO       `json:"scores"`
}

type CreateGameResponseDTO struct {
	Code    string `json:"code"`
	HostKey string `json:"hostKey"`
	JoinURL string `json:"joinUrl"`
	HostURL string `json:"hostUrl"`
}

// HostPlayerDTO är PlayerPublic plus status. Aldrig uppdrag eller gissningstext.
type HostPlayerDTO struct {
	PlayerPublicDTO
	HasSeenMission bool  `json:"hasSeenMission"`
	GuessesMade    int64 `json:"guessesMade"`
}

type HostViewDTO struct {
	Game               GamePublicDTO   `json:"game"`
	Players            []HostPlayerDTO `json:"players"`
	ExcludedCount      int64           `json:"excludedCount"`
	CustomMissionCount int64           `json:"customMissionCount"`
}

// HostMissionDTO är ett uppdrag i spelledarens lista (banken + egna).
// Säger aldrig vem som har fått uppdraget.
type HostMissionDTO struct {
	ID       string `json:"id"`
	Text     string `json:"text"`
	Category string `json:"category"`
	Level    string `json:"level"`
	Custom   bool   `json:"custom"`
	Excluded bool   `json:"excluded"`
}
