-- /master (administratörens dashboard) äger den här filen. Se internal/master.
-- Frågorna räknar bara. De hämtar aldrig uppdragstext eller gissningstext för
-- spel som inte nått avslöjandet (ADR 0003), och aldrig PIN, tokens eller nycklar.

-- name: CreateMasterSession :exec
INSERT INTO master_sessions (token_hash, expires_at) VALUES ($1, $2);

-- name: GetMasterSession :one
SELECT * FROM master_sessions WHERE token_hash = $1 AND expires_at > $2;

-- name: DeleteMasterSession :exec
DELETE FROM master_sessions WHERE token_hash = $1;

-- name: DeleteExpiredMasterSessions :exec
DELETE FROM master_sessions WHERE expires_at <= $1;

-- name: MasterTotals :one
SELECT
    (SELECT count(*) FROM games)::bigint                                   AS games,
    (SELECT count(*) FROM games WHERE phase = 'lobby')::bigint             AS games_lobby,
    (SELECT count(*) FROM games WHERE phase = 'active')::bigint            AS games_active,
    (SELECT count(*) FROM games WHERE phase = 'judging')::bigint           AS games_judging,
    (SELECT count(*) FROM games WHERE phase = 'reveal')::bigint            AS games_reveal,
    (SELECT count(*) FROM games WHERE phase = 'finished')::bigint          AS games_finished,
    (SELECT count(*) FROM games WHERE created_at > sqlc.arg(since)::timestamptz)::bigint             AS games_last_7_days,
    (SELECT count(*) FROM players)::bigint                                 AS players,
    (SELECT count(*) FROM players WHERE joined_at > sqlc.arg(since)::timestamptz)::bigint            AS players_last_7_days,
    (SELECT count(*) FROM assignments)::bigint                             AS assignments,
    (SELECT count(*) FROM assignments WHERE seen_at IS NOT NULL)::bigint   AS assignments_seen,
    (SELECT count(*) FROM missions WHERE game_id IS NULL)::bigint          AS bank_missions,
    (SELECT count(*) FROM missions WHERE game_id IS NOT NULL)::bigint      AS custom_missions,
    (SELECT count(*) FROM game_excluded_missions)::bigint                  AS excluded_missions,
    (SELECT count(*) FROM mission_logs)::bigint                            AS mission_logs,
    (SELECT count(*) FROM guesses)::bigint                                 AS guesses,
    (SELECT count(*) FROM guesses WHERE judged_correct IS NOT NULL)::bigint AS guesses_judged,
    (SELECT count(*) FROM guesses WHERE judged_correct)::bigint            AS guesses_correct;

-- name: MasterActivityByDay :many
-- Nya spel, deltagare och gissningar per dag (svensk tid) sedan $1.
WITH days AS (
    SELECT generate_series(
        (sqlc.arg(since)::timestamptz AT TIME ZONE 'Europe/Stockholm')::date,
        (sqlc.arg(now)::timestamptz AT TIME ZONE 'Europe/Stockholm')::date,
        interval '1 day')::date AS day
)
SELECT
    d.day::date AS day,
    (SELECT count(*) FROM games g WHERE (g.created_at AT TIME ZONE 'Europe/Stockholm')::date = d.day)::bigint   AS games,
    (SELECT count(*) FROM players p WHERE (p.joined_at AT TIME ZONE 'Europe/Stockholm')::date = d.day)::bigint  AS players,
    (SELECT count(*) FROM guesses q WHERE (q.created_at AT TIME ZONE 'Europe/Stockholm')::date = d.day)::bigint AS guesses,
    (SELECT count(*) FROM mystery_guesses m WHERE m.guess_day = d.day)::bigint                                  AS mystery_guesses
FROM days d
ORDER BY d.day;

-- name: MasterGamesByDifficulty :many
SELECT difficulty::text AS key, count(*)::bigint AS count FROM games GROUP BY difficulty ORDER BY difficulty;

-- name: MasterGamesByTheme :many
SELECT theme::text AS key, count(*)::bigint AS count FROM games GROUP BY theme ORDER BY theme;

-- name: MasterGameSizes :many
-- Hur många spel som har ett visst antal deltagare.
SELECT n::bigint AS players, count(*)::bigint AS games FROM (
    SELECT count(p.id) AS n FROM games g LEFT JOIN players p ON p.game_id = g.id GROUP BY g.id
) s GROUP BY n ORDER BY n;

-- name: MasterAssignmentsByCategory :many
SELECT m.level::text AS level, m.category::text AS category, count(*)::bigint AS count
FROM assignments a JOIN missions m ON m.id = a.mission_id
GROUP BY m.level, m.category ORDER BY m.level, m.category;

-- name: MasterRecentGames :many
-- Senaste spelen. Varken nyckel, uppdrag eller gissningar.
SELECT
    g.name, g.phase::text AS phase, g.difficulty::text AS difficulty, g.theme::text AS theme,
    g.created_at, g.starts_at, g.ends_at, g.phase_changed_at,
    (SELECT count(*) FROM players p WHERE p.game_id = g.id)::bigint AS players,
    (SELECT count(*) FROM assignments a WHERE a.game_id = g.id AND a.seen_at IS NOT NULL)::bigint AS missions_seen,
    (SELECT count(*) FROM mission_logs l JOIN players p ON p.id = l.player_id WHERE p.game_id = g.id)::bigint AS logs,
    (SELECT count(*) FROM guesses q WHERE q.game_id = g.id)::bigint AS guesses,
    (SELECT count(*) FROM guesses q WHERE q.game_id = g.id AND q.judged_correct)::bigint AS guesses_correct
FROM games g
ORDER BY g.created_at DESC
LIMIT $1;

-- name: MasterTopMissions :many
-- Mest utdelade uppdrag, bara från spel som nått avslöjandet (ADR 0003),
-- och bara uppdrag ur banken (spelledarens egna kan vara personliga).
SELECT m.text, m.level::text AS level, m.category::text AS category,
       count(*)::bigint AS times,
       count(*) FILTER (WHERE q.correct_guesses > 0)::bigint AS times_guessed
FROM assignments a
JOIN games g ON g.id = a.game_id AND g.phase IN ('reveal', 'finished')
JOIN missions m ON m.id = a.mission_id AND m.game_id IS NULL
LEFT JOIN LATERAL (
    SELECT count(*) AS correct_guesses FROM guesses x WHERE x.target_id = a.player_id AND x.judged_correct
) q ON true
GROUP BY m.id, m.text, m.level, m.category
ORDER BY times DESC, m.text
LIMIT $1;

-- name: MasterMysteryTotals :one
SELECT
    (SELECT count(*) FROM mystery_players)::bigint                          AS players,
    (SELECT count(DISTINCT player_id) FROM mystery_guesses WHERE case_id = sqlc.arg(case_id)::text)::bigint AS investigators,
    (SELECT count(*) FROM mystery_guesses WHERE case_id = sqlc.arg(case_id)::text)::bigint       AS guesses,
    (SELECT count(*) FROM mystery_guesses WHERE case_id = sqlc.arg(case_id)::text AND correct)::bigint AS solved,
    (SELECT count(*) FROM mystery_scores WHERE case_id = sqlc.arg(case_id)::text)::bigint        AS on_leaderboard,
    COALESCE((SELECT avg(guesses) FROM mystery_scores WHERE case_id = sqlc.arg(case_id)::text), 0)::float8 AS avg_guesses_to_solve;

-- name: MasterMysterySuspects :many
-- Hur många som anklagat varje misstänkt. Visar inte vem som är rätt.
SELECT suspect_id, count(*)::bigint AS count FROM mystery_guesses
WHERE case_id = $1 GROUP BY suspect_id ORDER BY count DESC, suspect_id;

-- name: MasterMysteryTime :one
-- Tid i mordgåtan: aktiv tid från hjärtslag och lösningstid från start.
WITH solves AS (
    SELECT greatest(0, extract(epoch FROM g.created_at - p.started_at))::float8 AS t
    FROM mystery_guesses g JOIN mystery_players p ON p.id = g.player_id
    WHERE g.case_id = sqlc.arg(case_id)::text AND g.correct
), per_player AS (
    SELECT sum(active_seconds) AS s FROM mystery_visits GROUP BY player_id
)
SELECT
    COALESCE((SELECT sum(s) FROM per_player), 0)::bigint AS total_active_seconds,
    COALESCE((SELECT avg(s) FROM per_player), 0)::float8 AS avg_active_seconds,
    COALESCE((SELECT avg(t) FROM solves), 0)::float8 AS avg_solve_seconds,
    COALESCE((SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY t) FROM solves), 0)::float8 AS median_solve_seconds,
    COALESCE((SELECT min(t) FROM solves), 0)::bigint AS fastest_solve_seconds;

-- name: MasterMysteryCountries :many
-- Spelare per land (Cloudflares landskod, tom om okänt).
SELECT country AS key, count(DISTINCT player_id)::bigint AS count
FROM mystery_visits GROUP BY country ORDER BY count DESC, country LIMIT 15;

-- name: MasterMysteryCities :many
SELECT city, region, country, count(DISTINCT player_id)::bigint AS count
FROM mystery_visits WHERE city <> ''
GROUP BY city, region, country ORDER BY count DESC, city LIMIT 15;

-- name: MasterMysteryPlayers :many
-- De senast aktiva utredarna med tid, anklagelser, IP och plats.
SELECT
    p.started_at,
    COALESCE(max(v.last_seen), p.started_at)::timestamptz AS last_seen,
    COALESCE(sum(v.active_seconds), 0)::bigint AS active_seconds,
    COALESCE(sum(v.requests), 0)::bigint AS requests,
    (SELECT count(*) FROM mystery_guesses g WHERE g.player_id = p.id AND g.case_id = sqlc.arg(case_id)::text)::bigint AS guesses,
    -- -1 = inte löst än
    COALESCE((SELECT greatest(0, extract(epoch FROM g.created_at - p.started_at))::bigint
       FROM mystery_guesses g WHERE g.player_id = p.id AND g.case_id = sqlc.arg(case_id)::text AND g.correct LIMIT 1), -1)::bigint AS solve_seconds,
    COALESCE((SELECT s.name FROM mystery_scores s WHERE s.player_id = p.id AND s.case_id = sqlc.arg(case_id)::text), '')::text AS score_name,
    COALESCE(array_agg(DISTINCT v.ip) FILTER (WHERE v.ip IS NOT NULL), '{}')::text[] AS ips,
    COALESCE(array_agg(DISTINCT concat_ws(', ', NULLIF(v.city, ''), NULLIF(v.region, ''), NULLIF(v.country, '')))
             FILTER (WHERE v.country <> '' OR v.city <> ''), '{}')::text[] AS places
FROM mystery_players p
LEFT JOIN mystery_visits v ON v.player_id = p.id
GROUP BY p.id
ORDER BY last_seen DESC
LIMIT sqlc.arg(lim);
