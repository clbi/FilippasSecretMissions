-- Ström E: hemlig utdelning. Inget här får användas för att bygga svar till
-- någon annan än ägaren före fasen reveal (ADR 0003).

-- name: LockGame :one
-- Låser spelraden så att utdelningar i samma spel sker en i taget.
SELECT * FROM games WHERE id = $1 FOR UPDATE;

-- name: ListAssignablePool :many
-- Uppdrag som får delas ut i spelet och som ingen i spelet redan har.
-- Spelledarens egna uppdrag delas aldrig ut till spelledaren (for_host).
SELECT m.id FROM missions m
WHERE ((m.game_id IS NULL AND m.level::text = ANY(sqlc.arg(levels)::text[]))
       OR (m.game_id = sqlc.arg(game_id)::uuid AND NOT sqlc.arg(for_host)::boolean))
  AND NOT EXISTS (SELECT 1 FROM game_excluded_missions e
                  WHERE e.game_id = sqlc.arg(game_id)::uuid AND e.mission_id = m.id)
  AND NOT EXISTS (SELECT 1 FROM assignments a
                  WHERE a.game_id = sqlc.arg(game_id)::uuid AND a.mission_id = m.id)
ORDER BY m.id;

-- name: ListUnassignedPlayers :many
SELECT p.* FROM players p
WHERE p.game_id = $1
  AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.player_id = p.id)
ORDER BY p.joined_at, p.id;

-- name: InsertAssignment :exec
INSERT INTO assignments (player_id, game_id, mission_id) VALUES ($1, $2, $3);

-- name: GetMyAssignment :one
-- Bara för ägaren själv (player_id kommer från inloggningen).
SELECT a.seen_at, m.text, m.category, m.level
FROM assignments a JOIN missions m ON m.id = a.mission_id
WHERE a.player_id = $1;

-- name: MarkAssignmentSeen :execrows
UPDATE assignments SET seen_at = COALESCE(seen_at, now()) WHERE player_id = $1;

-- name: SetGameActive :execrows
UPDATE games SET phase = 'active', phase_changed_at = now()
WHERE id = $1 AND phase = 'lobby';

-- name: CountPlayers :one
SELECT count(*) FROM players WHERE game_id = $1;
