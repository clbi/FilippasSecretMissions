-- Mordgåtan (dödskallen) äger den här filen. Se internal/mordgata.

-- name: CreateMysteryPlayer :one
INSERT INTO mystery_players (token_hash, started_at) VALUES ($1, $2) RETURNING *;

-- name: GetMysteryPlayerByTokenHash :one
SELECT * FROM mystery_players WHERE token_hash = $1;

-- name: ListMysteryGuesses :many
SELECT * FROM mystery_guesses
WHERE player_id = $1 AND case_id = $2
ORDER BY created_at, id;

-- name: CreateMysteryGuess :one
INSERT INTO mystery_guesses (player_id, case_id, suspect_id, guess_day, correct, created_at)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: GetMysteryScore :one
SELECT * FROM mystery_scores WHERE player_id = $1 AND case_id = $2;

-- name: CreateMysteryScore :one
INSERT INTO mystery_scores (player_id, case_id, name, guesses, solved_at)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: ListMysteryLeaderboard :many
-- Färst anklagelser först, sedan kortast tid från start till lösning.
SELECT s.name, s.guesses, s.solved_at,
       greatest(0, extract(epoch FROM s.solved_at - p.started_at))::bigint AS solve_seconds
FROM mystery_scores s
JOIN mystery_players p ON p.id = s.player_id
WHERE s.case_id = $1
ORDER BY s.guesses, solve_seconds, s.created_at
LIMIT $2;
