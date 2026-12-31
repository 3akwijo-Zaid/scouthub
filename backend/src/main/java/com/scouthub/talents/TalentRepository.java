package com.scouthub.talents;

import com.scouthub.talents.dto.TalentDtos.SeasonFigures;
import com.scouthub.twins.TwinMetric;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;

/** Table {@code player_seasons}, filled by {@code ml/scripts/update_season.py}. Read-only. */
@Repository
public class TalentRepository {

    /** Column of the totals behind each per-90 statistic. FBref counts tackles won when event data is missing. */
    private static final String TOTALS = """
            s.goals, s.assists, s.xg, s.prog_passes, s.prog_carries, s.tackles, s.interceptions, s.dribbles""";

    private final JdbcTemplate jdbc;

    public TalentRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<String> currentSeason() {
        return Optional.ofNullable(jdbc.queryForObject("select max(season) from player_seasons", String.class));
    }

    /** Every season loaded, the latest first. */
    public List<String> seasons() {
        return jdbc.queryForList("select distinct season from player_seasons order by season desc", String.class);
    }

    /** Latest season for which full per-90 profiles exist: the one twins are looked for in. */
    public Optional<String> profileSeason() {
        return Optional.ofNullable(jdbc.queryForObject(
                "select max(stats_season) from players where xg_p90 is not null", String.class));
    }

    /** The seasons of a player with those of everybody who plays in the same line, for {@link SeasonProfile}. */
    List<SeasonProfile.Line> profileLines(long playerId) {
        return jdbc.query("""
                select s.player_id, s.season, p.position, p.sub_position, s.minutes, %s
                from player_seasons s
                join players p on p.id = s.player_id
                where p.position = (select position from players where id = ?)
                  and s.season in (select season from player_seasons where player_id = ?)
                  and s.minutes > 0 and (s.xg is not null or s.player_id = ?)
                """.formatted(TOTALS), (rs, i) -> new SeasonProfile.Line(
                rs.getLong("player_id"), rs.getString("season"), rs.getString("position"), rs.getString("sub_position"),
                rs.getInt("minutes"), totals(rs)), playerId, playerId, playerId);
    }

    private static Double[] totals(ResultSet rs) throws SQLException {
        Double[] totals = new Double[TwinMetric.values().length];
        for (TwinMetric metric : TwinMetric.values()) {
            totals[metric.ordinal()] = nullableDouble(rs, metric.column().replace("_p90", ""));
        }
        return totals;
    }

    public List<SeasonLine> season(String season) {
        return jdbc.query("""
                select p.id, p.name, p.nationality, p.position, p.sub_position, p.market_value_eur,
                       date_part('year', age(current_date, coalesce(p.birth_date, make_date(p.birth_year, 7, 1))))::int as age,
                       s.club_id, c.name as club, s.league, s.matches, s.starts, s.minutes,
                       s.goals, s.assists, s.shots, s.tackles_won, s.interceptions
                from player_seasons s
                join players p on p.id = s.player_id
                left join clubs c on c.id = s.club_id
                where s.season = ? and s.minutes > 0
                order by p.id
                """, (rs, i) -> new SeasonLine(
                rs.getLong("id"), rs.getString("name"), nullableInt(rs, "age"), rs.getString("nationality"),
                rs.getString("position"), rs.getString("sub_position"),
                nullableLong(rs, "club_id"), rs.getString("club"), rs.getString("league"), nullableLong(rs, "market_value_eur"),
                rs.getInt("matches"), rs.getInt("starts"), rs.getInt("minutes"),
                rs.getInt("goals"), rs.getInt("assists"), rs.getInt("shots"), rs.getInt("tackles_won"),
                rs.getInt("interceptions")), season);
    }

    /** Season described by the player's per-90 profile; empty when the player does not exist. */
    public Optional<String> statsSeason(long playerId) {
        return jdbc.query("select stats_season from players where id = ?", (rs, i) -> rs.getString(1), playerId)
                .stream().findFirst();
    }

    public List<SeasonFigures> playerSeasons(long playerId) {
        return jdbc.query("""
                select s.*, c.name as club
                from player_seasons s
                left join clubs c on c.id = s.club_id
                where s.player_id = ?
                order by s.season desc
                """, (rs, i) -> new SeasonFigures(
                rs.getString("season"), rs.getString("club"), nullableLong(rs, "club_id"), rs.getString("league"),
                nullableInt(rs, "matches"), nullableInt(rs, "starts"), rs.getInt("minutes"),
                nullableInt(rs, "goals"), nullableInt(rs, "assists"), nullableInt(rs, "shots"),
                nullableInt(rs, "tackles_won"), nullableInt(rs, "interceptions"),
                nullableDouble(rs, "xg"), rs.getString("source"), List.of()), playerId);
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static Long nullableLong(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }

    private static Double nullableDouble(ResultSet rs, String column) throws SQLException {
        double value = rs.getDouble(column);
        return rs.wasNull() ? null : value;
    }
}
