-- Ström F: gissningar, bedömning och fasbyten kring gissningen.

-- name: LockGameForGuess :one
-- Låser spelraden under en inlämning så att fasen inte hinner bytas samtidigt.
SELECT * FROM games WHERE id = $1 FOR UPDATE;

-- name: ChangeGamePhase :one
-- Byter fas bara om spelet fortfarande är i fasen from (skyddar mot dubbla byten).
UPDATE games
SET phase = sqlc.arg(to_phase), phase_changed_at = now()
WHERE id = sqlc.arg(id) AND phase = sqlc.arg(from_phase)
RETURNING *;

-- name: CloseExpiredGuessing :many
-- Stänger gissningen i alla aktiva spel vars slutdatum har passerats.
UPDATE games
SET phase = 'judging', phase_changed_at = now()
WHERE phase = 'active' AND ends_at <= sqlc.arg(now)
RETURNING id;

-- name: GetPlayerInGame :one
SELECT * FROM players WHERE id = $1 AND game_id = $2;

-- name: InsertGuess :one
-- En låst gissning per (gissare, målperson). Ingen rad tillbaka = redan gissat.
INSERT INTO guesses (game_id, guesser_id, target_id, text, created_at)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (guesser_id, target_id) DO NOTHING
RETURNING *;

-- name: ListGuessesByGuesser :many
SELECT * FROM guesses WHERE guesser_id = $1 ORDER BY created_at, id;

-- name: CountGuessesInGame :one
SELECT count(*) FROM guesses WHERE game_id = $1;

-- name: CountPlayersInGame :one
SELECT count(*) FROM players WHERE game_id = $1;

-- name: ListGuessesInGame :many
SELECT * FROM guesses WHERE game_id = $1 ORDER BY created_at, id;

-- name: SetGuessJudgement :execrows
UPDATE guesses
SET judged_correct = sqlc.arg(correct), judged_at = sqlc.arg(judged_at)
WHERE id = sqlc.arg(id) AND game_id = sqlc.arg(game_id);

-- name: CountUnjudgedGuesses :one
SELECT count(*) FROM guesses WHERE game_id = $1 AND judged_correct IS NULL;
