package com.scouthub.support;

import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDate;

/** Small helpers to insert clubs and players with plain SQL in integration tests. */
public final class Fixtures {

    private Fixtures() {
    }

    public static void club(JdbcTemplate jdbc, long id, String name, String league, String country) {
        jdbc.update("insert into clubs (id, name, league, country) values (?, ?, ?, ?)", id, name, league, country);
    }

    /** A player whose eight per-90 values are all {@code v} (null = unverified FBref match). */
    public static void player(JdbcTemplate jdbc, long id, String name, String position, long clubId, String league,
                              int age, long marketValue, int minutes, Double v, LocalDate contract) {
        jdbc.update("""
                insert into players (id, name, birth_date, position, club_id, league, market_value_eur, minutes,
                                     goals_p90, assists_p90, xg_p90, prog_passes_p90, prog_carries_p90,
                                     tackles_p90, interceptions_p90, dribbles_p90, contract_expiration)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, name, LocalDate.now().minusYears(age).minusDays(10), position, clubId, league,
                marketValue, minutes, v, v, v, v, v, v, v, v, contract);
    }

    public static void fbrefMatch(JdbcTemplate jdbc, long playerId, boolean goalkeeper) {
        jdbc.update("""
                insert into player_fbref_matches (player_id, fbref_row_index, source_sha256, fbref_player,
                                                  fbref_squad, fbref_birth_year, match_status, is_goalkeeper)
                values (?, ?, ?, 'x', 'x', 2000, 'exact', ?)
                """, playerId, (int) playerId, "a".repeat(64), goalkeeper);
    }
}
