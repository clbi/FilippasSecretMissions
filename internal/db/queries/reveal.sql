-- Ström F: bedömningsvy och avslöjande. Används bara i fasen judging och senare.

-- name: ListPlayersWithMissions :many
-- Deltagare som har fått ett uppdrag, i avslöjandeordning (sedan i ordning de gick med).
SELECT sqlc.embed(p), m.text AS mission_text, m.category AS mission_category, m.level AS mission_level
FROM players p
JOIN assignments a ON a.player_id = p.id
JOIN missions m ON m.id = a.mission_id
WHERE p.game_id = $1
ORDER BY p.reveal_position NULLS LAST, p.joined_at, p.id;

-- name: SetRevealPosition :exec
UPDATE players SET reveal_position = $2 WHERE id = $1;

-- name: SetRevealIndex :one
UPDATE games SET reveal_index = $2 WHERE id = $1 RETURNING *;

-- name: ListLogsInGame :many
SELECT l.* FROM mission_logs l
JOIN players p ON p.id = l.player_id
WHERE p.game_id = $1
ORDER BY l.done_at, l.id;
