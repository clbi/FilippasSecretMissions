-- Mordgåtan (dödskallen) äger den här filen. Se internal/mordgata.

-- name: CreateMysteryPlayer :one
INSERT INTO mystery_players (token_hash) VALUES ($1) RETURNING *;

-- name: GetMysteryPlayerByTokenHash :one
SELECT * FROM mystery_players WHERE token_hash = $1;

-- name: ListMysteryGuesses :many
SELECT * FROM mystery_guesses
WHERE player_id = $1 AND case_id = $2
ORDER BY created_at, id;

-- name: CreateMysteryGuess :one
INSERT INTO mystery_guesses (player_id, case_id, suspect_id, guess_day, correct)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: GetMysteryScore :one
SELECT * FROM mystery_scores WHERE player_id = $1 AND case_id = $2;

-- name: CreateMysteryScore :one
INSERT INTO mystery_scores (player_id, case_id, name, guesses, solved_at)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: ListMysteryLeaderboard :many
SELECT name, guesses, solved_at FROM mystery_scores
WHERE case_id = $1
ORDER BY guesses, solved_at, created_at
LIMIT $2;
