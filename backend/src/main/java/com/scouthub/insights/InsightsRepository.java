package com.scouthub.insights;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/** Read-only coverage and freshness queries over every data store of ScoutHub. */
@Repository
public class InsightsRepository {

    private final JdbcTemplate jdbc;

    public InsightsRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record SourceRow(long count, String detail, OffsetDateTime lastUpdated) {
    }

    public SourceRow players() {
        return jdbc.queryForObject("""
                select count(*) as n, max(updated_at) as last
                from players""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                rs.getLong("n") + " joueurs · statistiques par 90 min",
                time(rs.getTimestamp("last"))));
    }

    public SourceRow seasons() {
        return jdbc.queryForObject("""
                select count(*) as n, count(distinct player_id) as players, max(season) as latest,
                       max(updated_at) as last
                from player_seasons""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                (rs.getString("latest") == null ? "aucune saison" : "saison " + rs.getString("latest"))
                        + " · " + rs.getLong("players") + " joueurs",
                time(rs.getTimestamp("last"))));
    }

    public SourceRow photos() {
        return jdbc.queryForObject("""
                select count(*) as n, count(fotmob_id) as with_file, max(checked_at) as last
                from player_photos""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                rs.getLong("with_file") + " photos résolues sur " + rs.getLong("n") + " vérifiées",
                time(rs.getTimestamp("last"))));
    }

    public SourceRow observations() {
        return jdbc.queryForObject("""
                select count(*) as n, max(created_at) as last, max(seen_at) as seen
                from observations""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                "dernier match observé : " + date(rs.getTimestamp("seen")),
                time(rs.getTimestamp("last"))));
    }

    public SourceRow reports() {
        return jdbc.queryForObject("""
                select count(*) as n, max(greatest(created_at, coalesce(updated_at, created_at))) as last
                from scout_reports""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                "rapports indexés pour le Copilot",
                time(rs.getTimestamp("last"))));
    }

    public SourceRow datasets() {
        return jdbc.queryForObject("""
                select count(*) as n, coalesce(sum(row_count), 0) as rows, max(imported_at) as last
                from datasets""", (rs, i) -> new SourceRow(
                rs.getLong("n"),
                rs.getLong("rows") + " lignes importées",
                time(rs.getTimestamp("last"))));
    }

    public record PlayerQualityRow(
            long total, long birth, long position, long club, long value, long minutes, long eligible,
            long per90, long contract, long nationality, long foot, long height, long photo, long season) {
    }

    public PlayerQualityRow playerQuality() {
        return jdbc.queryForObject("""
                select count(*) as total,
                       count(*) filter (where p.birth_date is not null or p.birth_year is not null) as birth,
                       count(*) filter (where p.position is not null or p.sub_position is not null) as position,
                       count(*) filter (where p.club_id is not null) as club,
                       count(*) filter (where p.market_value_eur is not null) as value,
                       count(*) filter (where p.minutes is not null and p.minutes > 0) as minutes,
                       count(*) filter (where p.minutes >= 450) as eligible,
                       count(*) filter (where p.goals_p90 is not null and p.assists_p90 is not null) as per90,
                       count(*) filter (where p.contract_expiration is not null) as contract,
                       count(*) filter (where p.nationality is not null) as nationality,
                       count(*) filter (where p.foot is not null) as foot,
                       count(*) filter (where p.height_cm is not null) as height,
                       count(*) filter (where exists (
                           select 1 from player_photos pp
                           where pp.player_id = p.id and pp.fotmob_id is not null)) as photo,
                       count(*) filter (where p.stats_season is not null and p.stats_season <> '') as season
                from players p""", (rs, i) -> new PlayerQualityRow(
                rs.getLong("total"), rs.getLong("birth"), rs.getLong("position"), rs.getLong("club"),
                rs.getLong("value"), rs.getLong("minutes"), rs.getLong("eligible"), rs.getLong("per90"),
                rs.getLong("contract"), rs.getLong("nationality"), rs.getLong("foot"), rs.getLong("height"),
                rs.getLong("photo"), rs.getLong("season")));
    }

    public record DatasetQualityRow(long count, Double averageScore) {
    }

    public DatasetQualityRow datasetQuality() {
        return jdbc.queryForObject("""
                select count(*) as n, avg(quality_score) as avg_score
                from datasets""", (rs, i) -> {
            Double avg = rs.getObject("avg_score") == null ? null : rs.getDouble("avg_score");
            return new DatasetQualityRow(rs.getLong("n"), avg);
        });
    }

    private static OffsetDateTime time(Timestamp t) {
        return t == null ? null : t.toInstant().atOffset(ZoneOffset.UTC);
    }

    private static String date(Timestamp t) {
        return t == null ? "–" : t.toInstant().atOffset(ZoneOffset.UTC).toLocalDate().toString();
    }
}
