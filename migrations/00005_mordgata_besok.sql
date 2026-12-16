-- +goose Up
-- Mordgåtan: besök per spelare, dag och IP, för statistiken i /master.
-- Land, region och stad kommer från Cloudflares huvuden när de finns.
-- active_seconds räknas från hjärtslag medan telefonen är öppen.
-- Raderna gallras efter 90 dagar (internal/mordgata/visits.go).

CREATE TABLE mystery_visits (
    player_id       uuid NOT NULL REFERENCES mystery_players(id) ON DELETE CASCADE,
    day             date NOT NULL,
    ip              text NOT NULL,
    country         text NOT NULL DEFAULT '',
    region          text NOT NULL DEFAULT '',
    city            text NOT NULL DEFAULT '',
    first_seen      timestamptz NOT NULL,
    last_seen       timestamptz NOT NULL,
    active_seconds  integer NOT NULL DEFAULT 0,
    requests        integer NOT NULL DEFAULT 1,
    PRIMARY KEY (player_id, day, ip)
);

CREATE INDEX mystery_visits_last_seen ON mystery_visits (last_seen);

-- +goose Down
DROP TABLE mystery_visits;
