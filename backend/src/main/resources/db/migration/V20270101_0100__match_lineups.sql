-- Cache des compositions récupérées depuis API-Football (une ligne par match).
CREATE TABLE match_lineups (
    match_id   BIGINT PRIMARY KEY REFERENCES matches (id) ON DELETE CASCADE,
    payload    JSONB        NOT NULL,
    fetched_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
