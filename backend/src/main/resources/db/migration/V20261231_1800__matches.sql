-- =====================================================================
--  Matches of the season (owner: Aymen): calendar, results, goals and
--  cards. Loaded by ml/scripts/update_matches.py. The watchlist scan
--  raises an alert when a followed player scores, is booked, or plays
--  soon.
-- =====================================================================

CREATE TABLE matches (
    id           BIGSERIAL PRIMARY KEY,
    season       VARCHAR(7)   NOT NULL CHECK (season ~ '^\d{4}-\d{2}$'),
    league       VARCHAR(100) NOT NULL,
    matchday     SMALLINT,
    day          DATE         NOT NULL,
    -- empty until the league sets the time
    kickoff      TIMESTAMPTZ,
    home_club_id BIGINT       NOT NULL REFERENCES clubs (id),
    away_club_id BIGINT       NOT NULL REFERENCES clubs (id),
    -- empty until the match is over
    home_goals   SMALLINT,
    away_goals   SMALLINT,
    CHECK (home_club_id <> away_club_id),
    UNIQUE (season, home_club_id, away_club_id)
);

CREATE INDEX idx_matches_home ON matches (home_club_id, day);
CREATE INDEX idx_matches_away ON matches (away_club_id, day);
CREATE INDEX idx_matches_day ON matches (day);

CREATE TABLE match_events (
    match_id  BIGINT      NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
    -- id of the event at the source
    ref       VARCHAR(60) NOT NULL,
    kind      VARCHAR(10) NOT NULL CHECK (kind IN ('GOAL', 'YELLOW', 'RED')),
    player_id BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    club_id   BIGINT      NOT NULL REFERENCES clubs (id),
    minute    SMALLINT    NOT NULL,
    PRIMARY KEY (match_id, ref)
);

CREATE INDEX idx_match_events_player ON match_events (player_id);

-- what each player did, match by match: the story of a young player
CREATE TABLE player_matches (
    match_id  BIGINT   NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
    player_id BIGINT   NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    club_id   BIGINT   NOT NULL REFERENCES clubs (id),
    minutes   SMALLINT NOT NULL CHECK (minutes > 0),
    goals     SMALLINT NOT NULL DEFAULT 0,
    assists   SMALLINT NOT NULL DEFAULT 0,
    xg        DOUBLE PRECISION,
    PRIMARY KEY (match_id, player_id)
);

CREATE INDEX idx_player_matches_player ON player_matches (player_id);

-- teams a user follows
CREATE TABLE club_follows (
    user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    club_id    BIGINT      NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, club_id)
);

CREATE INDEX idx_club_follows_club ON club_follows (club_id);

ALTER TABLE alerts
    DROP CONSTRAINT alerts_kind_check,
    ADD CONSTRAINT alerts_kind_check
        CHECK (kind IN ('VALUE_UP', 'VALUE_DOWN', 'FORM_UP', 'FORM_DOWN', 'GOAL', 'YELLOW', 'RED', 'MATCH', 'RESULT')),
    -- empty for the news of a team
    ALTER COLUMN player_id DROP NOT NULL,
    ADD COLUMN match_id BIGINT REFERENCES matches (id) ON DELETE CASCADE,
    ADD COLUMN minute   SMALLINT,
    -- his club in that match: he may have left since
    ADD COLUMN club_id  BIGINT REFERENCES clubs (id);

-- one alert per event, however often the scan runs
CREATE UNIQUE INDEX idx_alerts_match ON alerts (user_id, player_id, kind, match_id, coalesce(minute, -1))
    WHERE match_id IS NOT NULL AND player_id IS NOT NULL;
CREATE UNIQUE INDEX idx_alerts_team ON alerts (user_id, club_id, kind, match_id) WHERE player_id IS NULL;

-- facts of the squad pages, loaded by ml/scripts/update_squads.py. The estimate is not a market value: it has its own column
ALTER TABLE players
    ADD COLUMN shirt_number        SMALLINT,
    ADD COLUMN estimated_value_eur BIGINT;
