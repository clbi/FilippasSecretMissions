-- Grundfrågor som flera arbetsströmmar använder. Varje ström lägger sina egna
-- frågor i en egen fil här (games.sql, missions.sql, guesses.sql ...).

-- name: GetGameByCode :one
SELECT * FROM games WHERE code = $1;

-- name: ListPlayers :many
SELECT * FROM players WHERE game_id = $1 ORDER BY joined_at, id;

-- name: GetPlayerByTokenHash :one
SELECT * FROM players WHERE token_hash = $1;
