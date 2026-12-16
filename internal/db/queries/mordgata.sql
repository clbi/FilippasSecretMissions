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

-- name: RecordMysteryVisit :exec
-- Ett anrop från spelaren. Tiden mellan två anrop inom 75 sekunder räknas som
-- aktiv tid (telefonen skickar hjärtslag varje minut när den är öppen).
INSERT INTO mystery_visits (player_id, day, ip, country, region, city, first_seen, last_seen)
VALUES (sqlc.arg(player_id), sqlc.arg(day), sqlc.arg(ip), sqlc.arg(country), sqlc.arg(region), sqlc.arg(city), sqlc.arg(now), sqlc.arg(now))
ON CONFLICT (player_id, day, ip) DO UPDATE SET
    active_seconds = mystery_visits.active_seconds + CASE
        WHEN EXCLUDED.last_seen > mystery_visits.last_seen
         AND EXCLUDED.last_seen - mystery_visits.last_seen <= interval '75 seconds'
        THEN extract(epoch FROM EXCLUDED.last_seen - mystery_visits.last_seen)::integer
        ELSE 0 END,
    last_seen = greatest(mystery_visits.last_seen, EXCLUDED.last_seen),
    requests  = mystery_visits.requests + 1,
    country   = COALESCE(NULLIF(EXCLUDED.country, ''), mystery_visits.country),
    region    = COALESCE(NULLIF(EXCLUDED.region, ''), mystery_visits.region),
    city      = COALESCE(NULLIF(EXCLUDED.city, ''), mystery_visits.city);

-- name: DeleteOldMysteryVisits :exec
DELETE FROM mystery_visits WHERE last_seen < $1;
