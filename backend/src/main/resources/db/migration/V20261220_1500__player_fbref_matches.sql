-- Stable Transfermarkt-to-FBref cross-reference for season 2024-25.
-- fbref_row_index is a zero-based raw data-row locator, not an official FBref ID.
CREATE TABLE player_fbref_matches (
    player_id          BIGINT PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
    fbref_row_index    INTEGER NOT NULL,
    source_sha256      CHAR(64) NOT NULL,
    fbref_player       VARCHAR(150) NOT NULL,
    fbref_squad        VARCHAR(150) NOT NULL,
    fbref_birth_year   SMALLINT NOT NULL,
    match_status       VARCHAR(20) NOT NULL
                       CHECK (match_status IN ('exact', 'fuzzy', 'nominal', 'autre_club')),
    match_score        DOUBLE PRECISION,
    is_goalkeeper      BOOLEAN NOT NULL DEFAULT FALSE,
    minutes            INTEGER,
    goals_p90          DOUBLE PRECISION,
    assists_p90        DOUBLE PRECISION,
    xg_p90             DOUBLE PRECISION,
    prog_passes_p90    DOUBLE PRECISION,
    prog_carries_p90   DOUBLE PRECISION,
    tackles_p90        DOUBLE PRECISION,
    interceptions_p90  DOUBLE PRECISION,
    dribbles_p90       DOUBLE PRECISION,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (source_sha256, fbref_row_index)
);

CREATE INDEX idx_player_fbref_matches_status
    ON player_fbref_matches (match_status);
