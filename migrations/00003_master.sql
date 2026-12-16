-- +goose Up
-- /master: inloggningar för appens administratör (Claes). Helt skild från
-- spelens deltagare och spelledare. Bara SHA-256 av sessionstoken sparas.

CREATE TABLE master_sessions (
    token_hash  bytea PRIMARY KEY,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL
);

CREATE INDEX master_sessions_expires ON master_sessions (expires_at);

-- +goose Down
DROP TABLE master_sessions;
