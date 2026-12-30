package com.scouthub.twins;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Reads the players the twin search works on. Read-only: it never writes.
 * <p>
 * The reference pool is every outfield player with all eight per-90 values. The import
 * leaves stats empty for unverified FBref matches, so those players are left out until
 * their identity is confirmed. Goalkeepers are excluded: the base has no goalkeeper stats.
 */
@Repository
public class TwinRepository {

    private static final String STAT_COLUMNS = Stream.of(TwinMetric.values())
            .map(m -> "p." + m.column())
            .collect(Collectors.joining(", "));

    private static final String SELECT = """
            select p.id, p.name, p.position, p.sub_position, c.name as club, p.club_id,
                   coalesce(p.league, c.league) as league, coalesce(p.birth_date, make_date(p.birth_year, 7, 1)) as birth_date, p.market_value_eur, p.minutes,
                   coalesce(m.is_goalkeeper, false) as fbref_goalkeeper, %s
            from players p
            left join clubs c on c.id = p.club_id
            left join player_fbref_matches m on m.player_id = p.id
            """.formatted(STAT_COLUMNS);

    private static final String COMPLETE_STATS = Stream.of(TwinMetric.values())
            .map(m -> "p." + m.column() + " is not null")
            .collect(Collectors.joining(" and "));

    /** Once a season is loaded: only players seen in it, described by the same season as each other. */
    private static final String CURRENT = """
              and (not exists (select 1 from player_seasons)
                   or exists (select 1 from player_seasons s where s.player_id = p.id
                              and s.season = (select max(season) from player_seasons)))
              and p.stats_season = (select max(stats_season) from players where xg_p90 is not null)
            """;

    private final JdbcTemplate jdbc;

    public TwinRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Outfield players with complete per-90 stats. */
    public List<TwinCandidate> loadPool() {
        String sql = SELECT + """
                where %s
                  and lower(coalesce(p.position, '')) <> 'goalkeeper'
                  and coalesce(m.is_goalkeeper, false) = false
                """.formatted(COMPLETE_STATS) + CURRENT + " order by p.id";
        return jdbc.query(sql, (rs, i) -> toCandidate(rs));
    }

    /** One player, whatever his stats, so the service can explain why he has no twin. */
    public Optional<PlayerRow> findPlayer(long id) {
        List<PlayerRow> rows = jdbc.query(SELECT + " where p.id = ?", PLAYER_ROW, id);
        return rows.stream().findFirst();
    }

    /** A player as stored, stats possibly null. */
    public record PlayerRow(TwinCandidate identity, Double[] stats, boolean goalkeeper) {
    }

    private static final RowMapper<PlayerRow> PLAYER_ROW = (rs, i) -> {
        Double[] stats = new Double[TwinMetric.values().length];
        for (TwinMetric metric : TwinMetric.values()) {
            double value = rs.getDouble(metric.column());
            stats[metric.ordinal()] = rs.wasNull() ? null : value;
        }
        boolean goalkeeper = rs.getBoolean("fbref_goalkeeper")
                || "goalkeeper".equalsIgnoreCase(rs.getString("position"));
        return new PlayerRow(identity(rs, new double[0]), stats, goalkeeper);
    };

    private static TwinCandidate toCandidate(ResultSet rs) throws SQLException {
        double[] stats = new double[TwinMetric.values().length];
        for (TwinMetric metric : TwinMetric.values()) {
            stats[metric.ordinal()] = rs.getDouble(metric.column());
        }
        return identity(rs, stats);
    }

    private static TwinCandidate identity(ResultSet rs, double[] stats) throws SQLException {
        Date birth = rs.getDate("birth_date");
        long clubId = rs.getLong("club_id");
        Long club = rs.wasNull() ? null : clubId;
        long value = rs.getLong("market_value_eur");
        Long marketValue = rs.wasNull() ? null : value;
        int minutes = rs.getInt("minutes");
        Integer mins = rs.wasNull() ? null : minutes;
        return new TwinCandidate(
                rs.getLong("id"),
                rs.getString("name"),
                rs.getString("position"),
                rs.getString("sub_position"),
                rs.getString("club"),
                club,
                rs.getString("league"),
                birth == null ? null : birth.toLocalDate(),
                marketValue,
                mins,
                stats);
    }
}
