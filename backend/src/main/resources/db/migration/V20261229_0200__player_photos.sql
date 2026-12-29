-- Player photos found on Wikidata by Transfermarkt id (see com.scouthub.media).
-- file_name is the Wikimedia Commons file; NULL = looked up, no photo. Pictures themselves are not stored.
CREATE TABLE player_photos (
    player_id  BIGINT PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
    file_name  VARCHAR(500),
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_player_photos_checked ON player_photos (checked_at);
