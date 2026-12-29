-- Player photos are now formal headshots from FotMob (see com.scouthub.media).
-- The cache from the previous Wikimedia source is dropped; fotmob_id is the FotMob player id,
-- NULL = looked up, no match. Pictures themselves are not stored.
DROP TABLE player_photos;
CREATE TABLE player_photos (
    player_id  BIGINT PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
    fotmob_id  BIGINT,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_player_photos_checked ON player_photos (checked_at);
