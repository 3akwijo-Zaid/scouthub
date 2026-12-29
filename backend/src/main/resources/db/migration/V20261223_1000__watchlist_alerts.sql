-- =====================================================================
--  Watchlist & alerts (owner: Aymen)
--  A user follows players; a scheduled scan compares each followed
--  player with the numbers last seen for him and stores an alert when
--  his market value or his form changes. Alerts are written here first,
--  then published to a Redis stream (published_at) for push
--  notifications: if Redis is down, unpublished rows are retried.
-- =====================================================================

CREATE TABLE watchlist (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    player_id           BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- alert when the market value moves by at least this many percent
    value_threshold_pct INTEGER     NOT NULL DEFAULT 10
                        CHECK (value_threshold_pct BETWEEN 1 AND 100),
    -- numbers when the user started following (never updated)
    followed_value      BIGINT,
    followed_form       DOUBLE PRECISION,
    -- reference numbers for comparisons: they only move when an alert is
    -- raised (or a value appears for the first time), so a slow drift
    -- still adds up to the threshold
    seen_value          BIGINT,
    seen_goals_p90      DOUBLE PRECISION,
    seen_assists_p90    DOUBLE PRECISION,
    seen_xg_p90         DOUBLE PRECISION,
    seen_minutes        INTEGER,
    -- player numbers at the last scan, to only look at rows that changed
    checked_fingerprint TEXT,
    UNIQUE (user_id, player_id)
);

CREATE INDEX idx_watchlist_player ON watchlist (player_id);

CREATE TABLE alerts (
    id           BIGSERIAL PRIMARY KEY,
    user_id      UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    player_id    BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    kind         VARCHAR(20) NOT NULL
                 CHECK (kind IN ('VALUE_UP', 'VALUE_DOWN', 'FORM_UP', 'FORM_DOWN')),
    old_value    DOUBLE PRECISION,
    new_value    DOUBLE PRECISION,
    change_pct   DOUBLE PRECISION,
    message      VARCHAR(300) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at      TIMESTAMPTZ,
    published_at TIMESTAMPTZ
);

CREATE INDEX idx_alerts_user_created ON alerts (user_id, created_at DESC);
CREATE INDEX idx_alerts_unread ON alerts (user_id) WHERE read_at IS NULL;
CREATE INDEX idx_alerts_unpublished ON alerts (id) WHERE published_at IS NULL;
