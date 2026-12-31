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

ALTER TABLE alerts
    DROP CONSTRAINT alerts_kind_check,
    ADD CONSTRAINT alerts_kind_check
        CHECK (kind IN ('VALUE_UP', 'VALUE_DOWN', 'FORM_UP', 'FORM_DOWN', 'GOAL', 'YELLOW', 'RED', 'MATCH')),
    ADD COLUMN match_id BIGINT REFERENCES matches (id) ON DELETE CASCADE,
    ADD COLUMN minute   SMALLINT,
    -- his club in that match: he may have left since
    ADD COLUMN club_id  BIGINT REFERENCES clubs (id);

-- one alert per event, however often the scan runs
CREATE UNIQUE INDEX idx_alerts_match ON alerts (user_id, player_id, kind, match_id, coalesce(minute, -1))
    WHERE match_id IS NOT NULL;
