-- Ström D (spel & identitet) äger den här filen.

-- name: CreatePlayer :one
INSERT INTO players (game_id, name, avatar, pin_hash, token_hash, is_host)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: CountPlayers :one
SELECT count(*) FROM players WHERE game_id = $1;

-- name: GetPlayerByName :one
SELECT * FROM players WHERE game_id = $1 AND lower(name) = lower(sqlc.arg(name)::text);

-- name: HasHostPlayer :one
SELECT EXISTS (SELECT 1 FROM players WHERE game_id = $1 AND is_host);

-- name: SetPlayerTokenHash :exec
UPDATE players SET token_hash = $2 WHERE id = $1;

-- name: ListHostPlayers :many
-- Spelledarens vy: bara om uppdraget är sett och antal gissningar, aldrig innehåll.
SELECT p.id, p.name, p.avatar, p.is_host,
       (a.seen_at IS NOT NULL)::boolean AS has_seen_mission,
       (SELECT count(*) FROM guesses g WHERE g.guesser_id = p.id) AS guesses_made
FROM players p
LEFT JOIN assignments a ON a.player_id = p.id
WHERE p.game_id = $1
ORDER BY p.joined_at, p.id;
