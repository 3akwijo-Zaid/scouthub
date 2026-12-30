package com.scouthub.alerts;

import com.scouthub.alerts.AlertDetector.Current;
import com.scouthub.alerts.AlertDetector.Detected;
import com.scouthub.alerts.AlertDetector.Seen;
import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import com.scouthub.alerts.dto.AlertDtos.WatchItem;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** SQL for the watchlist and alerts tables (migration V20261223_1000). */
@Repository
public class AlertRepository {

    /** Player numbers the scan watches, as one comparable string (nulls kept distinct). */
    static final String FINGERPRINT = "md5(concat_ws('|', coalesce(p.market_value_eur::text, '-'), "
            + "coalesce(p.goals_p90::text, '-'), coalesce(p.assists_p90::text, '-')))";

    private final NamedParameterJdbcTemplate jdbc;

    public AlertRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ── users and players ────────────────────────────────────────────────

    public Optional<UUID> userId(String email) {
        List<UUID> ids = jdbc.query("select id from users where lower(email) = lower(:email)",
                Map.of("email", email), (rs, i) -> rs.getObject("id", UUID.class));
        return ids.stream().findFirst();
    }

    public boolean playerExists(long playerId) {
        Integer n = jdbc.queryForObject("select count(*) from players where id = :id",
                Map.of("id", playerId), Integer.class);
        return n != null && n > 0;
    }

    // ── watchlist ────────────────────────────────────────────────────────

    /**
     * Follows a player, or updates the threshold if already followed. The player's current
     * numbers become both the "followed" and the "last seen" numbers on first follow.
     * @return true if the row was created, false if it already existed
     */
    public boolean follow(UUID userId, long playerId, int thresholdPct) {
        String sql = """
                insert into watchlist (user_id, player_id, value_threshold_pct, followed_value, followed_form,
                                       seen_value, seen_goals_p90, seen_assists_p90, seen_xg_p90, seen_minutes,
                                       checked_fingerprint)
                select :userId, p.id, :threshold, p.market_value_eur, p.goals_p90 + p.assists_p90,
                       p.market_value_eur, p.goals_p90, p.assists_p90, p.xg_p90, p.minutes, %s
                from players p where p.id = :playerId
                on conflict (user_id, player_id) do update set value_threshold_pct = excluded.value_threshold_pct
                returning (xmax = 0) as inserted
                """.formatted(FINGERPRINT);
        List<Boolean> inserted = jdbc.query(sql, new MapSqlParameterSource()
                        .addValue("userId", userId).addValue("playerId", playerId).addValue("threshold", thresholdPct),
                (rs, i) -> rs.getBoolean("inserted"));
        return !inserted.isEmpty() && inserted.get(0);
    }

    public boolean unfollow(UUID userId, long playerId) {
        return jdbc.update("delete from watchlist where user_id = :userId and player_id = :playerId",
                new MapSqlParameterSource().addValue("userId", userId).addValue("playerId", playerId)) > 0;
    }

    public List<WatchItem> watchlist(UUID userId) {
        String sql = """
                select w.player_id, p.name, p.position, c.name as club,
                       coalesce(p.league, c.league) as league,
                       date_part('year', age(current_date, coalesce(p.birth_date, make_date(p.birth_year, 7, 1))))::int as age,
                       p.market_value_eur, w.followed_value, w.followed_form,
                       p.goals_p90 + p.assists_p90 as form, w.value_threshold_pct, w.created_at,
                       p.contract_expiration, w.status, w.priority, w.tags, w.note, w.status_changed_at
                from watchlist w
                join players p on p.id = w.player_id
                left join clubs c on c.id = p.club_id
                where w.user_id = :userId
                order by w.created_at desc, w.id desc
                """;
        return jdbc.query(sql, Map.of("userId", userId), (rs, i) -> {
            Long value = nullableLong(rs, "market_value_eur");
            Long followed = nullableLong(rs, "followed_value");
            Double change = value == null || followed == null || followed <= 0 ? null
                    : Math.round(1000.0 * (value - followed) / followed) / 10.0;
            Array tagArray = rs.getArray("tags");
            List<String> tags = tagArray == null ? List.of()
                    : List.copyOf(Arrays.asList((String[]) tagArray.getArray()));
            return new WatchItem(rs.getLong("player_id"), rs.getString("name"), rs.getString("position"),
                    rs.getString("club"), rs.getString("league"), nullableInt(rs, "age"), value, followed, change,
                    round3(nullableDouble(rs, "form")), round3(nullableDouble(rs, "followed_form")),
                    rs.getInt("value_threshold_pct"), time(rs, "created_at"),
                    rs.getObject("contract_expiration", LocalDate.class),
                    rs.getString("status"), rs.getString("priority"), tags, rs.getString("note"),
                    time(rs, "status_changed_at"));
        });
    }

    /** Fields of a PATCH /watchlist/{playerId}; a null field is left unchanged. */
    public record WatchPatch(Integer thresholdPct, String status, String priority, List<String> tags,
                             String note, boolean hasNote) {
    }

    /** Applies a partial update to one followed player. @return false if the row is not followed */
    public boolean updateWatch(UUID userId, long playerId, WatchPatch patch) {
        List<String> sets = new ArrayList<>();
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId).addValue("playerId", playerId);
        if (patch.thresholdPct() != null) {
            sets.add("value_threshold_pct = :threshold");
            params.addValue("threshold", patch.thresholdPct());
        }
        if (patch.status() != null) {
            sets.add("status_changed_at = case when status <> :status then now() else status_changed_at end");
            sets.add("status = :status");
            params.addValue("status", patch.status());
        }
        if (patch.priority() != null) {
            sets.add("priority = :priority");
            params.addValue("priority", patch.priority());
        }
        if (patch.tags() != null) {
            // text[] is passed as a unit-separator joined string: no JDBC array type guessing.
            sets.add("tags = string_to_array(:tags, chr(31))");
            params.addValue("tags", String.join(String.valueOf((char) 31), patch.tags()));
        }
        if (patch.hasNote()) {
            sets.add("note = :note");
            params.addValue("note", patch.note());
        }
        if (sets.isEmpty()) {
            return false;
        }
        String sql = "update watchlist set " + String.join(", ", sets)
                + " where user_id = :userId and player_id = :playerId";
        return jdbc.update(sql, params) > 0;
    }

    // ── scan ─────────────────────────────────────────────────────────────

    /** A watch row whose player numbers differ from what was last seen. */
    public record ChangedWatch(long watchId, UUID userId, long playerId, int thresholdPct, Seen seen, Current now,
                               String fingerprint) {
    }

    /** Total number of watch rows (for the scan report). */
    public int countWatches() {
        Integer n = jdbc.queryForObject("select count(*) from watchlist", Map.of(), Integer.class);
        return n == null ? 0 : n;
    }

    /**
     * Rows whose player changed since the last scan, locked for this transaction.
     * {@code skip locked} lets two backend instances scan at the same time without
     * raising the same alert twice.
     */
    public List<ChangedWatch> lockChangedWatches(int limit) {
        String sql = """
                select w.id, w.user_id, w.player_id, w.value_threshold_pct,
                       w.seen_value, w.seen_goals_p90, w.seen_assists_p90, w.seen_xg_p90, w.seen_minutes,
                       p.name, p.market_value_eur, p.goals_p90, p.assists_p90, p.xg_p90, p.minutes,
                       %1$s as fingerprint
                from watchlist w
                join players p on p.id = w.player_id
                where w.checked_fingerprint is distinct from %1$s
                order by w.id
                limit :limit
                for update of w skip locked
                """.formatted(FINGERPRINT);
        return jdbc.query(sql, Map.of("limit", limit), (rs, i) -> new ChangedWatch(
                rs.getLong("id"), rs.getObject("user_id", UUID.class), rs.getLong("player_id"),
                rs.getInt("value_threshold_pct"),
                new Seen(nullableLong(rs, "seen_value"), nullableDouble(rs, "seen_goals_p90"),
                        nullableDouble(rs, "seen_assists_p90"), nullableDouble(rs, "seen_xg_p90"),
                        nullableInt(rs, "seen_minutes")),
                new Current(rs.getString("name"), nullableLong(rs, "market_value_eur"),
                        nullableDouble(rs, "goals_p90"), nullableDouble(rs, "assists_p90"),
                        nullableDouble(rs, "xg_p90"), nullableInt(rs, "minutes")),
                rs.getString("fingerprint")));
    }

    /** Stores the new reference numbers and marks the row as checked for these player numbers. */
    public void updateSeen(long watchId, Seen seen, String fingerprint) {
        jdbc.update("""
                update watchlist set seen_value = :value, seen_goals_p90 = :goals, seen_assists_p90 = :assists,
                                     seen_xg_p90 = :xg, seen_minutes = :minutes, checked_fingerprint = :fingerprint
                where id = :id
                """, new MapSqlParameterSource()
                .addValue("id", watchId).addValue("fingerprint", fingerprint)
                .addValue("value", seen.value()).addValue("goals", seen.goalsP90())
                .addValue("assists", seen.assistsP90()).addValue("xg", seen.xgP90()).addValue("minutes", seen.minutes()));
    }

    public void insertAlert(UUID userId, long playerId, Detected alert) {
        jdbc.update("""
                insert into alerts (user_id, player_id, kind, old_value, new_value, change_pct, message)
                values (:userId, :playerId, :kind, :old, :new, :pct, :message)
                """, new MapSqlParameterSource()
                .addValue("userId", userId).addValue("playerId", playerId).addValue("kind", alert.kind().name())
                .addValue("old", alert.oldValue()).addValue("new", alert.newValue())
                .addValue("pct", alert.changePct()).addValue("message", alert.message()));
    }

    // ── alerts for one user ──────────────────────────────────────────────

    private static final String ALERT_SELECT = """
            select a.id, a.player_id, p.name as player_name, c.name as club, a.kind, a.message,
                   a.old_value, a.new_value, a.change_pct, a.created_at, a.read_at, a.user_id, a.published_at
            from alerts a
            join players p on p.id = a.player_id
            left join clubs c on c.id = p.club_id
            """;

    public List<AlertItem> alerts(UUID userId, boolean unreadOnly, int page, int size) {
        String sql = ALERT_SELECT + """
                where a.user_id = :userId and (:unreadOnly = false or a.read_at is null)
                order by a.created_at desc, a.id desc
                limit :size offset :offset
                """;
        return jdbc.query(sql, new MapSqlParameterSource()
                .addValue("userId", userId).addValue("unreadOnly", unreadOnly)
                .addValue("size", size).addValue("offset", (long) page * size), ALERT);
    }

    public long countAlerts(UUID userId, boolean unreadOnly) {
        Long n = jdbc.queryForObject("""
                select count(*) from alerts where user_id = :userId and (:unreadOnly = false or read_at is null)
                """, new MapSqlParameterSource().addValue("userId", userId).addValue("unreadOnly", unreadOnly),
                Long.class);
        return n == null ? 0 : n;
    }

    /** @return false if the alert does not exist or belongs to someone else */
    public boolean markRead(UUID userId, long alertId) {
        return jdbc.update("""
                update alerts set read_at = coalesce(read_at, now()) where id = :id and user_id = :userId
                """, new MapSqlParameterSource().addValue("id", alertId).addValue("userId", userId)) > 0;
    }

    public int markAllRead(UUID userId) {
        return jdbc.update("update alerts set read_at = now() where user_id = :userId and read_at is null",
                Map.of("userId", userId));
    }

    // ── outbox ───────────────────────────────────────────────────────────

    /** An alert not yet sent to Redis, with the user it is for. */
    public record PendingAlert(UUID userId, AlertItem alert) {
    }

    public List<PendingAlert> unpublished(int limit) {
        return jdbc.query(ALERT_SELECT + " where a.published_at is null order by a.id limit :limit",
                Map.of("limit", limit), (rs, i) -> new PendingAlert(rs.getObject("user_id", UUID.class),
                        ALERT.mapRow(rs, i)));
    }

    /** Alerts stored but not yet sent to Redis (exposed as the scouthub_alerts_pending gauge). */
    public long countUnpublished() {
        Long n = jdbc.queryForObject("select count(*) from alerts where published_at is null", Map.of(), Long.class);
        return n == null ? 0 : n;
    }

    public void markPublished(List<Long> ids) {
        if (!ids.isEmpty()) {
            jdbc.update("update alerts set published_at = now() where id in (:ids)", Map.of("ids", ids));
        }
    }

    // ── mapping ──────────────────────────────────────────────────────────

    private static final RowMapper<AlertItem> ALERT = (rs, i) -> new AlertItem(
            rs.getLong("id"), rs.getLong("player_id"), rs.getString("player_name"), rs.getString("club"),
            AlertKind.valueOf(rs.getString("kind")), rs.getString("message"),
            nullableDouble(rs, "old_value"), nullableDouble(rs, "new_value"), nullableDouble(rs, "change_pct"),
            time(rs, "created_at"), rs.getTimestamp("read_at") != null);

    private static OffsetDateTime time(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant().atOffset(ZoneOffset.UTC);
    }

    private static Long nullableLong(ResultSet rs, String column) throws SQLException {
        long v = rs.getLong(column);
        return rs.wasNull() ? null : v;
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        int v = rs.getInt(column);
        return rs.wasNull() ? null : v;
    }

    private static Double nullableDouble(ResultSet rs, String column) throws SQLException {
        double v = rs.getDouble(column);
        return rs.wasNull() ? null : v;
    }

    private static Double round3(Double v) {
        return v == null ? null : Math.round(v * 1000) / 1000.0;
    }
}
