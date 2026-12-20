-- =====================================================================
--  Player audit (owner: Zaid) — persisted matching audit from Saad's
--  ml/notebooks/01_preparation.ipynb (players_audit.csv).
--  FBref has no external id, so fbref_id stays nullable/empty; these
--  labels keep the FBref join available for the ML pipeline.
-- =====================================================================

CREATE TABLE player_audit (
    player_id     BIGINT PRIMARY KEY REFERENCES players (id) ON DELETE CASCADE,
    match_status  VARCHAR(30) NOT NULL,
    match_score   DOUBLE PRECISION,
    fbref_player  VARCHAR(200),
    fbref_squad   VARCHAR(200),
    is_goalkeeper BOOLEAN
);

CREATE INDEX idx_player_audit_status ON player_audit (match_status);
