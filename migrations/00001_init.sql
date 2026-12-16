-- +goose Up
-- Hela grundschemat för Filippas Secret Missions. Se docs/plan.md avsnitt 5.

CREATE TYPE game_phase AS ENUM ('lobby', 'active', 'judging', 'reveal', 'finished');
CREATE TYPE mission_level AS ENUM ('easy', 'medium', 'hard');
CREATE TYPE mission_category AS ENUM ('say', 'do');
CREATE TYPE game_theme AS ENUM ('space', 'christmas');

CREATE TABLE games (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code             text NOT NULL UNIQUE CHECK (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
    name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
    starts_at        timestamptz NOT NULL,
    ends_at          timestamptz NOT NULL,
    difficulty       mission_level NOT NULL,
    goal_count       integer CHECK (goal_count IS NULL OR goal_count BETWEEN 1 AND 100),
    theme            game_theme NOT NULL DEFAULT 'space',
    phase            game_phase NOT NULL DEFAULT 'lobby',
    host_key_hash    bytea NOT NULL UNIQUE,
    reveal_index     integer NOT NULL DEFAULT 0,
    created_at       timestamptz NOT NULL DEFAULT now(),
    phase_changed_at timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at)
);

CREATE TABLE players (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id         uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    name            text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 30),
    avatar          jsonb NOT NULL DEFAULT '{}'::jsonb,
    pin_hash        text NOT NULL,
    token_hash      bytea NOT NULL UNIQUE,
    is_host         boolean NOT NULL DEFAULT false,
    reveal_position integer,
    joined_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX players_game_name_uniq ON players (game_id, lower(name));
CREATE INDEX players_game_idx ON players (game_id);

-- Banken (game_id IS NULL) och spelledarens egna uppdrag (game_id satt).
CREATE TABLE missions (
    id         text PRIMARY KEY,
    game_id    uuid REFERENCES games (id) ON DELETE CASCADE,
    text       text NOT NULL CHECK (char_length(text) BETWEEN 3 AND 200),
    category   mission_category NOT NULL,
    level      mission_level NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX missions_game_idx ON missions (game_id);
CREATE INDEX missions_bank_level_idx ON missions (level) WHERE game_id IS NULL;

CREATE TABLE game_excluded_missions (
    game_id    uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    mission_id text NOT NULL REFERENCES missions (id) ON DELETE CASCADE,
    PRIMARY KEY (game_id, mission_id)
);

CREATE TABLE assignments (
    player_id   uuid PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
    game_id     uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    mission_id  text NOT NULL REFERENCES missions (id),
    assigned_at timestamptz NOT NULL DEFAULT now(),
    seen_at     timestamptz,
    UNIQUE (game_id, mission_id)
);

CREATE TABLE mission_logs (
    id        bigserial PRIMARY KEY,
    player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    note      text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
    done_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mission_logs_player_idx ON mission_logs (player_id);

-- Fritextgissningar. En per (gissare, målperson), låst vid inskick.
CREATE TABLE guesses (
    id             bigserial PRIMARY KEY,
    game_id        uuid NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    guesser_id     uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    target_id      uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    text           text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 300),
    created_at     timestamptz NOT NULL DEFAULT now(),
    judged_correct boolean,
    judged_at      timestamptz,
    UNIQUE (guesser_id, target_id),
    CHECK (guesser_id <> target_id)
);
CREATE INDEX guesses_game_idx ON guesses (game_id);

-- +goose Down
DROP TABLE guesses;
DROP TABLE mission_logs;
DROP TABLE assignments;
DROP TABLE game_excluded_missions;
DROP TABLE missions;
DROP TABLE players;
DROP TABLE games;
DROP TYPE game_theme;
DROP TYPE mission_category;
DROP TYPE mission_level;
DROP TYPE game_phase;
