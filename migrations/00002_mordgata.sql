-- +goose Up
-- Mordgåtan (dödskallen): helt skild från Secret Missions-spelen.
-- En anonym spelare känns igen med en cookie. Bara SHA-256 av token sparas.

CREATE TABLE mystery_players (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash  bytea NOT NULL UNIQUE,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- En anklagelse per spelare och dag (svensk tid), och bara en gång per misstänkt.
CREATE TABLE mystery_guesses (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id   uuid NOT NULL REFERENCES mystery_players(id) ON DELETE CASCADE,
    case_id     text NOT NULL,
    suspect_id  text NOT NULL,
    guess_day   date NOT NULL,
    correct     boolean NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (player_id, case_id, guess_day),
    UNIQUE (player_id, case_id, suspect_id)
);

-- Topplistan: den som löst gåtan skriver sitt namn en gång.
CREATE TABLE mystery_scores (
    player_id   uuid NOT NULL REFERENCES mystery_players(id) ON DELETE CASCADE,
    case_id     text NOT NULL,
    name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 24),
    guesses     integer NOT NULL CHECK (guesses BETWEEN 1 AND 20),
    solved_at   timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (player_id, case_id)
);

CREATE INDEX mystery_scores_rank ON mystery_scores (case_id, guesses, solved_at);

-- +goose Down
DROP TABLE mystery_scores;
DROP TABLE mystery_guesses;
DROP TABLE mystery_players;
