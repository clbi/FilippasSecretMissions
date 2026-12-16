-- Ström E: uppdragsbanken som spelledaren ser, egna uppdrag och bortval.

-- name: ListHostMissions :many
-- Banken för spelets svårighetsgrad plus spelets egna uppdrag. Säger inget om utdelning.
SELECT m.id, m.text, m.category, m.level,
       (m.game_id IS NOT NULL)::boolean AS custom,
       (e.mission_id IS NOT NULL)::boolean AS excluded
FROM missions m
LEFT JOIN game_excluded_missions e ON e.game_id = sqlc.arg(game_id)::uuid AND e.mission_id = m.id
WHERE (m.game_id IS NULL AND m.level::text = ANY(sqlc.arg(levels)::text[]))
   OR m.game_id = sqlc.arg(game_id)::uuid
ORDER BY (m.game_id IS NOT NULL) DESC, m.level, m.category, m.id;

-- name: GetMissionForGame :one
-- Ett uppdrag som spelet får använda: bankens eller spelets egna.
SELECT * FROM missions
WHERE id = sqlc.arg(id) AND (game_id IS NULL OR game_id = sqlc.arg(game_id)::uuid);

-- name: InsertCustomMission :one
INSERT INTO missions (id, game_id, text, category, level)
VALUES (sqlc.arg(id), sqlc.arg(game_id)::uuid, sqlc.arg(text), sqlc.arg(category), sqlc.arg(level))
RETURNING *;

-- name: DeleteCustomMission :execrows
DELETE FROM missions WHERE id = sqlc.arg(id) AND game_id = sqlc.arg(game_id)::uuid;

-- name: ExcludeMission :exec
INSERT INTO game_excluded_missions (game_id, mission_id) VALUES ($1, $2)
ON CONFLICT DO NOTHING;

-- name: IncludeMission :exec
DELETE FROM game_excluded_missions WHERE game_id = $1 AND mission_id = $2;
