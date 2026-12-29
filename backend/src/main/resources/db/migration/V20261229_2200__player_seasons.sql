-- =====================================================================
--  One row per player and season (totals, not per 90): what a player is
--  doing this year, where, and how he got there.
--  Loaded by ml/scripts/update_season.py. The per-90 profile used by the
--  Statistical Twin stays in players; players.stats_season says which
--  season(s) it covers.
-- =====================================================================

CREATE TABLE player_seasons (
    player_id     BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    season        VARCHAR(7)  NOT NULL CHECK (season ~ '^\d{4}-\d{2}$'),
    club_id       BIGINT REFERENCES clubs (id),
    league        VARCHAR(100),
    matches       INTEGER,
    starts        INTEGER,
    minutes       INTEGER     NOT NULL CHECK (minutes >= 0),
    goals         INTEGER,
    assists       INTEGER,
    shots         INTEGER,
    tackles_won   INTEGER,
    interceptions INTEGER,
    -- only with PitchAPI (event data)
    xg            DOUBLE PRECISION,
    prog_passes   INTEGER,
    prog_carries  INTEGER,
    tackles       INTEGER,
    dribbles      INTEGER,
    source        VARCHAR(30) NOT NULL,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (player_id, season)
);

CREATE INDEX idx_player_seasons_season ON player_seasons (season, league);

ALTER TABLE players
    -- FBref gives the year of birth only; birth_date stays empty rather than invented
    ADD COLUMN birth_year   SMALLINT,
    ADD COLUMN stats_season VARCHAR(20) NOT NULL DEFAULT '2024-25';

UPDATE players SET birth_year = extract(year FROM birth_date) WHERE birth_date IS NOT NULL;
