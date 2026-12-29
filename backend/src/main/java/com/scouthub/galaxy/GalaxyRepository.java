package com.scouthub.galaxy;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;

/**
 * Read-only player context for the Galaxy points. The projection itself comes from the
 * ML artifact; this repository joins it with the current rows of the players table.
 */
@Repository
public class GalaxyRepository {

    private static final String SELECT = """
            select p.id, p.name, p.position, p.sub_position,
                   c.name as club_name, coalesce(p.league, c.league) as league_code,
                   coalesce(p.birth_date, make_date(p.birth_year, 7, 1)) as birth_date, p.market_value_eur, p.minutes,
                   p.goals_p90, p.assists_p90, p.xg_p90, p.prog_passes_p90,
                   p.prog_carries_p90, p.tackles_p90, p.interceptions_p90, p.dribbles_p90
            from players p
            left join clubs c on c.id = p.club_id
            order by p.id
            """;

    private final JdbcTemplate jdbc;

    public GalaxyRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<PlayerRow> loadPlayers() {
        return jdbc.query(SELECT, (rs, index) -> map(rs));
    }

    private static PlayerRow map(ResultSet rs) throws SQLException {
        Date birth = rs.getDate("birth_date");
        return new PlayerRow(
                rs.getLong("id"),
                rs.getString("name"),
                rs.getString("position"),
                rs.getString("sub_position"),
                rs.getString("club_name"),
                rs.getString("league_code"),
                birth == null ? null : birth.toLocalDate(),
                nullableLong(rs, "market_value_eur"),
                nullableInt(rs, "minutes"),
                nullableDouble(rs, "goals_p90"),
                nullableDouble(rs, "assists_p90"),
                nullableDouble(rs, "xg_p90"),
                nullableDouble(rs, "prog_passes_p90"),
                nullableDouble(rs, "prog_carries_p90"),
                nullableDouble(rs, "tackles_p90"),
                nullableDouble(rs, "interceptions_p90"),
                nullableDouble(rs, "dribbles_p90"));
    }

    private static Long nullableLong(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static Double nullableDouble(ResultSet rs, String column) throws SQLException {
        double value = rs.getDouble(column);
        return rs.wasNull() ? null : value;
    }

    public record PlayerRow(
            long id,
            String name,
            String position,
            String subPosition,
            String club,
            String league,
            LocalDate birthDate,
            Long marketValue,
            Integer minutes,
            Double goalsP90,
            Double assistsP90,
            Double xgP90,
            Double progPassesP90,
            Double progCarriesP90,
            Double tacklesP90,
            Double interceptionsP90,
            Double dribblesP90) {
    }
}
