-- =====================================================================
--  Scout Copilot (owner: Zaid) — reports and their vector chunks.
--  pgvector is enabled in V1; embeddings come from Ollama nomic-embed-text
--  (768 dimensions), so the column dimension must stay 768.
-- =====================================================================

CREATE TABLE scout_reports (
    id         BIGSERIAL PRIMARY KEY,
    player_id  BIGINT REFERENCES players (id) ON DELETE SET NULL,
    author_id  UUID REFERENCES users (id) ON DELETE SET NULL,
    title      VARCHAR(200) NOT NULL,
    body       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scout_reports_player ON scout_reports (player_id);

CREATE TABLE report_chunks (
    id          BIGSERIAL PRIMARY KEY,
    report_id   BIGINT  NOT NULL REFERENCES scout_reports (id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content     TEXT    NOT NULL,
    embedding   vector(768),
    UNIQUE (report_id, chunk_index)
);

-- Approximate nearest neighbour search on cosine distance (vector_cosine_ops).
CREATE INDEX idx_report_chunks_embedding ON report_chunks USING hnsw (embedding vector_cosine_ops);
