package com.scouthub.players.value;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

/**
 * Figures of the season the value model was trained on. Market values are those of the end of that season:
 * comparing them with an estimate made from half of the next one would call everybody overvalued.
 */
@Repository
public class ValueProfileRepository {

    /** Minutes and per-90 figures of that season; a figure may be null. */
    public record Profile(int minutes, Double goals, Double assists, Double xg, Double progPasses, Double progCarries,
                          Double tackles, Double interceptions, Double dribbles) {
    }

    private final NamedParameterJdbcTemplate jdbc;
    private final String season;

    public ValueProfileRepository(NamedParameterJdbcTemplate jdbc,
                                  @Value("${scouthub.value.season:2024-25}") String season) {
        this.jdbc = jdbc;
        this.season = season;
    }

    /** Keyed by player id; players absent from that season are left out. */
    public Map<Long, Profile> profiles(Collection<Long> playerIds) {
        if (playerIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Profile> profiles = new HashMap<>();
        jdbc.query("""
                select player_id, minutes, goals, assists, xg, prog_passes, prog_carries, tackles, interceptions, dribbles
                from player_seasons
                where season = :season and minutes > 0 and player_id in (:ids)
                """, new MapSqlParameterSource().addValue("season", season).addValue("ids", playerIds), rs -> {
            profiles.put(rs.getLong("player_id"), new Profile(rs.getInt("minutes"),
                    per90(rs, "goals"), per90(rs, "assists"), per90(rs, "xg"), per90(rs, "prog_passes"),
                    per90(rs, "prog_carries"), per90(rs, "tackles"), per90(rs, "interceptions"), per90(rs, "dribbles")));
        });
        return profiles;
    }

    private static Double per90(ResultSet rs, String column) throws SQLException {
        double total = rs.getDouble(column);
        return rs.wasNull() ? null : total * 90 / rs.getInt("minutes");
    }
}
