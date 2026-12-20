package com.scouthub.copilot;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * JDBC access for reports and their embedded chunks (tables created in
 * {@code V20261220_1600__rag.sql}). Vectors are passed as {@code [..]} literals cast to
 * {@code vector}; pgvector's {@code <=>} operator is cosine distance.
 */
@Repository
public class RagRepository {

    /** One chunk returned by the nearest-neighbour search; {@code score} is cosine similarity in [-1, 1]. */
    public record RetrievedChunk(long reportId, String title, Long playerId, String content, double score) {
    }

    private final JdbcTemplate jdbc;

    public RagRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> findUserIdByEmail(String email) {
        return jdbc.queryForList("SELECT id FROM users WHERE lower(email) = lower(?)", UUID.class, email)
                .stream().findFirst();
    }

    public boolean playerExists(long id) {
        Boolean exists = jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM players WHERE id = ?)", Boolean.class, id);
        return Boolean.TRUE.equals(exists);
    }

    public long insertReport(Long playerId, UUID authorId, String title, String body) {
        Long id = jdbc.queryForObject("""
                        INSERT INTO scout_reports (player_id, author_id, title, body)
                        VALUES (?, ?, ?, ?)
                        RETURNING id""",
                Long.class, playerId, authorId, title, body);
        if (id == null) {
            throw new IllegalStateException("INSERT INTO scout_reports returned no id");
        }
        return id;
    }

    public void insertChunk(long reportId, int chunkIndex, String content, String embeddingLiteral) {
        jdbc.update("""
                        INSERT INTO report_chunks (report_id, chunk_index, content, embedding)
                        VALUES (?, ?, ?, ?::vector)""",
                reportId, chunkIndex, content, embeddingLiteral);
    }

    /** Closest chunks by cosine distance; only rows with an embedding are considered. */
    public List<RetrievedChunk> findNearest(String embeddingLiteral, int limit) {
        return jdbc.query("""
                        SELECT c.report_id, r.title, r.player_id, c.content,
                               1 - (c.embedding <=> ?::vector) AS score
                        FROM report_chunks c
                        JOIN scout_reports r ON r.id = c.report_id
                        WHERE c.embedding IS NOT NULL
                        ORDER BY c.embedding <=> ?::vector
                        LIMIT ?""",
                (rs, rowNum) -> new RetrievedChunk(
                        rs.getLong("report_id"),
                        rs.getString("title"),
                        rs.getObject("player_id", Long.class),
                        rs.getString("content"),
                        rs.getDouble("score")),
                embeddingLiteral, embeddingLiteral, limit);
    }

    /** pgvector text format: {@code [0.12,0.34,...]}; rejects NaN / Infinity. */
    public static String vectorLiteral(float[] embedding) {
        if (embedding == null || embedding.length == 0) {
            throw new IllegalArgumentException("Embedding is empty");
        }
        StringBuilder sb = new StringBuilder(embedding.length * 10 + 2).append('[');
        for (int i = 0; i < embedding.length; i++) {
            float value = embedding[i];
            if (!Float.isFinite(value)) {
                throw new IllegalArgumentException("Embedding contains a non-finite value");
            }
            if (i > 0) {
                sb.append(',');
            }
            sb.append(value);
        }
        return sb.append(']').toString();
    }
}
