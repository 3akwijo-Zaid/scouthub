-- =====================================================================
--  What a scout saw at the ground, sent by the mobile app.
--  The player may not be in the base yet (academy, lower league): then
--  only the name the scout typed is known.
--  client_id is chosen by the phone: an observation written without
--  network and sent twice is stored once.
-- =====================================================================

CREATE TABLE observations (
    id          BIGSERIAL PRIMARY KEY,
    client_id   UUID         NOT NULL UNIQUE,
    author_id   UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    player_id   BIGINT REFERENCES players (id) ON DELETE SET NULL,
    player_name VARCHAR(150) NOT NULL,
    match_label VARCHAR(150),
    seen_at     TIMESTAMPTZ  NOT NULL,
    technique   SMALLINT CHECK (technique BETWEEN 1 AND 5),
    vision      SMALLINT CHECK (vision BETWEEN 1 AND 5),
    physique    SMALLINT CHECK (physique BETWEEN 1 AND 5),
    mental      SMALLINT CHECK (mental BETWEEN 1 AND 5),
    speed       SMALLINT CHECK (speed BETWEEN 1 AND 5),
    verdict     VARCHAR(10)  NOT NULL CHECK (verdict IN ('SIGN', 'FOLLOW', 'PASS')),
    note        TEXT,
    -- where he was seen on the pitch: "x,y;x,y", in % of the length and width, attacking to the right
    zones       VARCHAR(600),
    place       VARCHAR(150),
    latitude    DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude   DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    photo       BYTEA,
    photo_type  VARCHAR(20),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_observations_player ON observations (player_id, seen_at DESC);
CREATE INDEX idx_observations_author ON observations (author_id, seen_at DESC);
