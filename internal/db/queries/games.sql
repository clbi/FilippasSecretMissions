-- Ström D (spel & identitet) äger den här filen.

-- name: CreateGame :one
INSERT INTO games (code, name, starts_at, ends_at, difficulty, goal_count, theme, host_key_hash)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING *;

-- name: GetGameForUpdate :one
-- Låser spelraden så att samtidiga anrop (t.ex. två som går med) turas om.
SELECT * FROM games WHERE id = $1 FOR UPDATE;

-- name: UpdateGameSettings :one
UPDATE games
SET name = $2, ends_at = $3, difficulty = $4, goal_count = $5, theme = $6
WHERE id = $1
RETURNING *;

-- name: CountExcludedMissions :one
SELECT count(*) FROM game_excluded_missions WHERE game_id = $1;

-- name: CountCustomMissions :one
SELECT count(*) FROM missions WHERE game_id = sqlc.arg(game_id)::uuid;
