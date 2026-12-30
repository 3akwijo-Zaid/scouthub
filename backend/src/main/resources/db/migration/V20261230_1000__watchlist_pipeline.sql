-- =====================================================================
--  Watchlist pipeline (owner: Zaid)
--  A followed player is no longer just a number to watch: the recruiter
--  tracks where he is in the recruitment pipeline, how urgent he is,
--  free tags and a short note. status_changed_at lets the home cockpit
--  show what moved recently.
--  Reports also gain updated_at for edited scouting reports.
-- =====================================================================

ALTER TABLE watchlist
    ADD COLUMN status            VARCHAR(20) NOT NULL DEFAULT 'TO_WATCH'
                                 CHECK (status IN ('TO_WATCH', 'CONTACTED', 'NEGOTIATING', 'SIGNED', 'DISMISSED')),
    ADD COLUMN priority          VARCHAR(10) NOT NULL DEFAULT 'MEDIUM'
                                 CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    ADD COLUMN tags              TEXT[]      NOT NULL DEFAULT '{}',
    ADD COLUMN note              TEXT,
    ADD COLUMN status_changed_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX idx_watchlist_user_status ON watchlist (user_id, status);
CREATE INDEX idx_watchlist_tags ON watchlist USING GIN (tags);

ALTER TABLE scout_reports
    ADD COLUMN updated_at TIMESTAMPTZ;

CREATE INDEX idx_scout_reports_author ON scout_reports (author_id);
