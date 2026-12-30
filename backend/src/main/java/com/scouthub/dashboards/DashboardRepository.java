package com.scouthub.dashboards;

import com.scouthub.dashboards.dto.DashboardDtos.ClubRow;
import com.scouthub.dashboards.dto.DashboardDtos.CountRow;
import com.scouthub.dashboards.dto.DashboardDtos.PlayerRow;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Aggregates for the club and league dashboards, computed in PostgreSQL from {@code players}
 * and {@code clubs}. Read-only.
 * <p>
 * Every query starts from the same {@code base} CTE (one row per player, age in years, league
 * taken from the player or else from his club) and applies the optional position filter there,
 * so all numbers on a page describe the same set of players. {@code ""} means "no filter"
 * (an untyped null parameter reaches PostgreSQL as bytea, see PlayerRepository).
 */
@Repository
public class DashboardRepository {

    /** Sort keys allowed in {@link #topPlayers}: never interpolate user input into SQL. */
    public enum Ranking {
        MARKET_VALUE("mv"),
        GOALS_P90("goals_p90"),
        ASSISTS_P90("assists_p90");

        private final String column;

        Ranking(String column) {
            this.column = column;
        }
    }

    private static final String BASE = """
            with base as (
                select p.id, p.name, p.position, p.sub_position, p.club_id, c.name as club,
                       coalesce(p.league, c.league) as league, c.country,
                       date_part('year', age(current_date, coalesce(p.birth_date, make_date(p.birth_year, 7, 1))))::int as age,
                       p.market_value_eur as mv, p.minutes, p.goals_p90, p.assists_p90,
                       p.contract_expiration
                from players p
                left join clubs c on c.id = p.club_id
                where (:position = '' or lower(p.position) = lower(:position))
            )
            """;

    private static final String EXPIRING =
            "count(*) filter (where contract_expiration between current_date and :expiringBefore)";

    private final NamedParameterJdbcTemplate jdbc;

    public DashboardRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Raw league aggregates; names and top players are added by the service. */
    public record LeagueAggregate(String code, String country, int clubs, int players, Double averageAge,
                                  Long totalMarketValue, Long medianMarketValue, int under23,
                                  int expiringContracts) {
    }

    public List<LeagueAggregate> leagues(String position, LocalDate expiringBefore) {
        String sql = BASE + """
                select league, max(country) as country, count(distinct club_id) as clubs, count(*) as players,
                       avg(age) as avg_age, sum(mv) as total_mv,
                       percentile_cont(0.5) within group (order by mv) as median_mv,
                       count(*) filter (where age < 23) as under23, %s as expiring
                from base
                where league is not null
                group by league
                order by sum(mv) desc nulls last, league
                """.formatted(EXPIRING);
        return jdbc.query(sql, params(position, expiringBefore), (rs, i) -> new LeagueAggregate(
                rs.getString("league"), rs.getString("country"), rs.getInt("clubs"), rs.getInt("players"),
                roundedDouble(rs, "avg_age"), nullableLong(rs, "total_mv"), roundedLong(rs, "median_mv"),
                rs.getInt("under23"), rs.getInt("expiring")));
    }

    /** Clubs of a league with their value rank (1 = most valuable squad). */
    public List<ClubRow> clubs(String league, String position, LocalDate expiringBefore) {
        String sql = BASE + """
                select club_id, max(club) as club, count(*) as players, avg(age) as avg_age, sum(mv) as squad_mv,
                       rank() over (order by sum(mv) desc nulls last) as value_rank,
                       count(*) filter (where age < 23) as under23, %s as expiring
                from base
                where lower(league) = lower(:league) and club_id is not null
                group by club_id
                order by value_rank, max(club)
                """.formatted(EXPIRING);
        MapSqlParameterSource p = params(position, expiringBefore).addValue("league", league);
        return jdbc.query(sql, p, (rs, i) -> new ClubRow(
                rs.getLong("club_id"), rs.getString("club"), rs.getInt("players"), roundedDouble(rs, "avg_age"),
                nullableLong(rs, "squad_mv"), rs.getInt("value_rank"), rs.getInt("under23"), rs.getInt("expiring")));
    }

    /**
     * Best players by {@code ranking}, inside a league or a club (null = everywhere).
     * Per-90 rankings only count players with at least {@code minMinutes}.
     */
    public List<PlayerRow> topPlayers(String league, Long clubId, String position, Ranking ranking,
                                      int minMinutes, int limit) {
        String sql = BASE + """
                select * from base
                where (:league = '' or lower(league) = lower(:league))
                  and (cast(:clubId as bigint) is null or club_id = :clubId)
                  and %1$s is not null
                  and coalesce(minutes, 0) >= :minMinutes
                order by %1$s desc, id
                limit :limit
                """.formatted(ranking.column);
        MapSqlParameterSource p = params(position, null)
                .addValue("league", league == null ? "" : league)
                .addValue("clubId", clubId)
                .addValue("minMinutes", minMinutes)
                .addValue("limit", limit);
        return jdbc.query(sql, p, PLAYER);
    }

    /** Players and market value per position (Attack, Midfield, Defender, Goalkeeper). */
    public List<CountRow> positions(String league, Long clubId) {
        String sql = BASE + """
                select coalesce(position, 'Inconnu') as label, count(*) as players, sum(mv) as total_mv
                from base
                where (:league = '' or lower(league) = lower(:league))
                  and (cast(:clubId as bigint) is null or club_id = :clubId)
                group by 1
                order by count(*) desc, 1
                """;
        MapSqlParameterSource p = params("", null)
                .addValue("league", league == null ? "" : league)
                .addValue("clubId", clubId);
        return jdbc.query(sql, p, COUNT);
    }

    /** Squad size per age band, bands in order even when empty. */
    public List<CountRow> ageBands(long clubId) {
        String sql = BASE + """
                , bands(label, lo, hi, ord) as (values
                    ('20 ans et moins', 0, 20, 1), ('21 à 23 ans', 21, 23, 2), ('24 à 27 ans', 24, 27, 3),
                    ('28 à 30 ans', 28, 30, 4), ('31 ans et plus', 31, 200, 5))
                select b.label, count(base.id) as players, sum(base.mv) as total_mv
                from bands b
                left join base on base.club_id = :clubId and base.age between b.lo and b.hi
                group by b.label, b.ord
                order by b.ord
                """;
        return jdbc.query(sql, params("", null).addValue("clubId", clubId), COUNT);
    }

    /** Whole squad of a club, most valuable first. */
    public List<PlayerRow> squad(long clubId) {
        String sql = BASE + """
                select * from base
                where club_id = :clubId
                order by mv desc nulls last, name
                """;
        return jdbc.query(sql, params("", null).addValue("clubId", clubId), PLAYER);
    }

    public record ClubInfo(long id, String name, String league, String country) {
    }

    public Optional<ClubInfo> club(long id) {
        List<ClubInfo> rows = jdbc.query("select id, name, league, country from clubs where id = :id",
                Map.of("id", id), (rs, i) -> new ClubInfo(rs.getLong("id"), rs.getString("name"),
                        rs.getString("league"), rs.getString("country")));
        return rows.stream().findFirst();
    }

    private static MapSqlParameterSource params(String position, LocalDate expiringBefore) {
        return new MapSqlParameterSource()
                .addValue("position", position == null ? "" : position.trim())
                .addValue("expiringBefore", expiringBefore == null ? null : Date.valueOf(expiringBefore));
    }

    private static final RowMapper<PlayerRow> PLAYER = (rs, i) -> {
        Date contract = rs.getDate("contract_expiration");
        return new PlayerRow(
                rs.getLong("id"), rs.getString("name"), rs.getString("position"), rs.getString("sub_position"),
                nullableLong(rs, "club_id"), rs.getString("club"), nullableInt(rs, "age"), nullableLong(rs, "mv"),
                nullableInt(rs, "minutes"), nullableDouble(rs, "goals_p90"), nullableDouble(rs, "assists_p90"),
                contract == null ? null : contract.toLocalDate());
    };

    private static final RowMapper<CountRow> COUNT = (rs, i) ->
            new CountRow(rs.getString("label"), rs.getInt("players"), nullableLong(rs, "total_mv"));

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

    private static Double roundedDouble(ResultSet rs, String column) throws SQLException {
        Double v = nullableDouble(rs, column);
        return v == null ? null : Math.round(v * 10) / 10.0;
    }

    private static Long roundedLong(ResultSet rs, String column) throws SQLException {
        Double v = nullableDouble(rs, column);
        return v == null ? null : Math.round(v);
    }
}
