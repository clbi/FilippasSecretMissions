-- Ström E: deltagarens privata logg och gruppens siffror.

-- name: InsertLog :one
INSERT INTO mission_logs (player_id, note) VALUES ($1, $2)
RETURNING *;

-- name: ListMyLogs :many
SELECT * FROM mission_logs WHERE player_id = $1 ORDER BY done_at, id;

-- name: CountGameLogs :one
SELECT count(*) FROM mission_logs l
JOIN players p ON p.id = l.player_id
WHERE p.game_id = $1;

-- name: CountMyLogs :one
SELECT count(*) FROM mission_logs WHERE player_id = $1;
