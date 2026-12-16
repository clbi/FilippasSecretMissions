-- +goose Up
-- Mordgåtan: när spelaren öppnade telefonen första gången, för att mäta lösningstiden.
ALTER TABLE mystery_players ADD COLUMN started_at timestamptz;
UPDATE mystery_players SET started_at = created_at;
ALTER TABLE mystery_players ALTER COLUMN started_at SET NOT NULL;
ALTER TABLE mystery_players ALTER COLUMN started_at SET DEFAULT now();

-- +goose Down
ALTER TABLE mystery_players DROP COLUMN started_at;
