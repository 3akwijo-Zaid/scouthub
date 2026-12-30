-- =====================================================================
--  A recruiter asks a scout to go and see a player.
--  The answer is an ordinary observation: the first one that scout sends
--  about that player closes the request (ObservationRequestRepository.answer).
--  It works for a note written without network too: the phone has nothing
--  more to know than the player.
-- =====================================================================

CREATE TABLE observation_requests (
    id             BIGSERIAL PRIMARY KEY,
    requester_id   UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    scout_id       UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    player_id      BIGINT      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    match_label    VARCHAR(150),
    due_on         DATE,
    -- what the recruiter wants to know, in his words
    question       VARCHAR(1000),
    status         VARCHAR(10) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'DONE', 'DECLINED')),
    -- why the scout cannot go
    reason         VARCHAR(300),
    observation_id BIGINT REFERENCES observations (id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at      TIMESTAMPTZ
);

-- a scout is asked once at a time for the same player
CREATE UNIQUE INDEX idx_observation_requests_open ON observation_requests (scout_id, player_id) WHERE status = 'OPEN';
CREATE INDEX idx_observation_requests_requester ON observation_requests (requester_id, created_at DESC);
CREATE INDEX idx_observation_requests_scout ON observation_requests (scout_id, created_at DESC);
