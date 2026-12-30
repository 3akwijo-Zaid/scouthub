package com.scouthub.copilot;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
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

    /** Row of {@code GET /reports} (no body): the report plus its number of indexed chunks. */
    public record ReportSummaryRow(long id, String title, Long playerId, int chunks, OffsetDateTime createdAt,
                                   String authorEmail, OffsetDateTime updatedAt) {
        public ReportSummaryRow(long id, String title, Long playerId, int chunks, OffsetDateTime createdAt) {
            this(id, title, playerId, chunks, createdAt, null, null);
        }
    }

    /** Row of {@code GET /reports/{id}}: the full report plus its number of indexed chunks. */
    public record ReportDetailRow(long id, String title, String body, Long playerId, int chunks,
                                  OffsetDateTime createdAt, String authorEmail, OffsetDateTime updatedAt) {
        public ReportDetailRow(long id, String title, String body, Long playerId, int chunks,
                               OffsetDateTime createdAt) {
            this(id, title, body, playerId, chunks, createdAt, null, null);
        }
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

    public long countReports(Long playerId) {
        return countReports(playerId, null);
    }

    public long countReports(Long playerId, String query) {
        StringBuilder sql = new StringBuilder("SELECT count(*) FROM scout_reports r WHERE 1 = 1");
        List<Object> args = new java.util.ArrayList<>();
        if (playerId != null) {
            sql.append(" AND r.player_id = ?");
            args.add(playerId);
        }
        if (query != null && !query.isBlank()) {
            sql.append(" AND (r.title ILIKE ? ESCAPE '\\' OR r.body ILIKE ? ESCAPE '\\')");
            String like = "%" + escapeLike(query.trim()) + "%";
            args.add(like);
            args.add(like);
        }
        Long total = jdbc.queryForObject(sql.toString(), Long.class, args.toArray());
        return total == null ? 0 : total;
    }

    /** Newest reports first; {@code limit}/{@code offset} are already validated by the service. */
    public List<ReportSummaryRow> findReports(Long playerId, int limit, int offset) {
        return findReports(playerId, null, limit, offset);
    }

    public List<ReportSummaryRow> findReports(Long playerId, String query, int limit, int offset) {
        StringBuilder sql = new StringBuilder("""
                SELECT r.id, r.title, r.player_id, r.created_at, r.updated_at, u.email AS author_email,
                       COUNT(c.id) AS chunks
                FROM scout_reports r
                LEFT JOIN report_chunks c ON c.report_id = r.id
                LEFT JOIN users u ON u.id = r.author_id
                WHERE 1 = 1
                """);
        List<Object> args = new java.util.ArrayList<>();
        if (playerId != null) {
            sql.append(" AND r.player_id = ?");
            args.add(playerId);
        }
        if (query != null && !query.isBlank()) {
            sql.append(" AND (r.title ILIKE ? ESCAPE '\\' OR r.body ILIKE ? ESCAPE '\\')");
            String like = "%" + escapeLike(query.trim()) + "%";
            args.add(like);
            args.add(like);
        }
        sql.append(" GROUP BY r.id, r.title, r.player_id, r.created_at, r.updated_at, u.email")
                .append(" ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?");
        args.add(limit);
        args.add(offset);
        return jdbc.query(sql.toString(), (rs, rowNum) -> new ReportSummaryRow(
                rs.getLong("id"),
                rs.getString("title"),
                rs.getObject("player_id", Long.class),
                rs.getInt("chunks"),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getString("author_email"),
                rs.getObject("updated_at", OffsetDateTime.class)), args.toArray());
    }

    public Optional<ReportDetailRow> findReport(long id) {
        String sql = """
                SELECT r.id, r.title, r.body, r.player_id, r.created_at, r.updated_at, u.email AS author_email,
                       COUNT(c.id) AS chunks
                FROM scout_reports r
                LEFT JOIN report_chunks c ON c.report_id = r.id
                LEFT JOIN users u ON u.id = r.author_id
                WHERE r.id = ?
                GROUP BY r.id, r.title, r.body, r.player_id, r.created_at, r.updated_at, u.email
                """;
        return jdbc.query(sql, (rs, rowNum) -> new ReportDetailRow(
                        rs.getLong("id"),
                        rs.getString("title"),
                        rs.getString("body"),
                        rs.getObject("player_id", Long.class),
                        rs.getInt("chunks"),
                        rs.getObject("created_at", OffsetDateTime.class),
                        rs.getString("author_email"),
                        rs.getObject("updated_at", OffsetDateTime.class)), id)
                .stream().findFirst();
    }

    public int updateReport(long id, Long playerId, String title, String body) {
        return jdbc.update("""
                        UPDATE scout_reports
                        SET player_id = ?, title = ?, body = ?, updated_at = now()
                        WHERE id = ?""",
                playerId, title, body, id);
    }

    public void deleteChunks(long reportId) {
        jdbc.update("DELETE FROM report_chunks WHERE report_id = ?", reportId);
    }

    public int deleteReport(long id) {
        return jdbc.update("DELETE FROM scout_reports WHERE id = ?", id);
    }

    static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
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
