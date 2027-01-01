package com.scouthub.players;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Repository
public class PlayerSeasonLookup {

    private final NamedParameterJdbcTemplate jdbc;

    public PlayerSeasonLookup(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String latestSeason() {
        return jdbc.getJdbcTemplate().queryForObject("select max(season) from player_seasons", String.class);
    }

    /**
     * Latest season row per player. If a player has season history but no row in the global latest season,
     * we still return their latest row so callers can detect "departed/not in top-5 this season".
     */
    public Map<Long, SeasonClub> latestByPlayerIds(List<Long> playerIds) {
        if (playerIds == null || playerIds.isEmpty()) return Map.of();
        String globalLatest = latestSeason();
        List<SeasonClub> rows = jdbc.query("""
                select distinct on (ps.player_id)
                    ps.player_id, ps.season, ps.club_id, c.name as club_name, ps.league
                from player_seasons ps
                left join clubs c on c.id = ps.club_id
                where ps.player_id in (:ids)
                order by ps.player_id, ps.season desc
                """, Map.of("ids", playerIds), (rs, i) -> new SeasonClub(
                rs.getLong("player_id"),
                rs.getString("season"),
                (Long) rs.getObject("club_id"),
                rs.getString("club_name"),
                rs.getString("league"),
                globalLatest
        ));
        Map<Long, SeasonClub> out = new HashMap<>();
        for (SeasonClub row : rows) out.put(row.playerId(), row);
        return out;
    }

    public record SeasonClub(Long playerId, String season, Long clubId, String clubName, String league, String globalLatestSeason) {
        public boolean isCurrentSeason() {
            return season != null && season.equals(globalLatestSeason);
        }
    }
}
