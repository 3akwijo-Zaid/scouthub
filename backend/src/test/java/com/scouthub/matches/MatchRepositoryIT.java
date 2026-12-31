package com.scouthub.matches;

import com.scouthub.alerts.AlertKind;
import com.scouthub.alerts.AlertRepository;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class MatchRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private MatchRepository repository;
    private UUID fan;
    private long played;

    @BeforeEach
    void seed() {
        repository = new MatchRepository(new NamedParameterJdbcTemplate(jdbc));
        jdbc.update("insert into users (email, password_hash) values ('fan@club.ma', 'x')");
        fan = repository.userId("FAN@club.ma").orElseThrow();
        club(jdbc, 10, "Club A", "FR1", "France");
        club(jdbc, 20, "Club B", "FR1", "France");
        club(jdbc, 30, "Club C", "GB1", "Angleterre");
        player(jdbc, 1, "Jeune", "Attack", 10, "FR1", 18, 1_000_000L, 500, 1.0, null);
        played = match(10, 20, -3, 2, 1);
        match(20, 10, 5, null, null);
        match(30, 20, 1, null, null);
        line(match(20, 30, -40, 0, 0), 12, 0);
        line(played, 90, 1);
        jdbc.update("insert into match_events (match_id, ref, kind, player_id, club_id, minute) values (?, 'a', 'GOAL', 1, 10, 33)", played);
    }

    private long match(int home, int away, int days, Integer homeGoals, Integer awayGoals) {
        return jdbc.queryForObject("""
                insert into matches (season, league, matchday, day, home_club_id, away_club_id, home_goals, away_goals)
                values ('2026-27', 'FR1', 1, current_date + ?, ?, ?, ?, ?) returning id
                """, Long.class, days, home, away, homeGoals, awayGoals);
    }

    private void line(long match, int minutes, int goals) {
        jdbc.update("insert into player_matches (match_id, player_id, club_id, minutes, goals) values (?, 1, 10, ?, ?)", match, minutes, goals);
    }

    @Test
    void theCalendarMarksMyTeamsAndTellsWhoScored() {
        LocalDate today = LocalDate.now();
        assertTrue(repository.follow(fan, 10));
        assertTrue(repository.follow(fan, 10));
        assertFalse(repository.follow(fan, 99));

        var all = repository.matches(fan, today.minusDays(7), today.plusDays(7), null, null, false);
        assertEquals(3, all.size());
        assertEquals("Jeune", all.get(0).events().get(0).playerName());
        assertTrue(all.get(0).mine());
        assertFalse(all.get(1).mine());
        assertEquals(2, repository.matches(fan, today.minusDays(7), today.plusDays(7), "FR1", null, true).size());
        assertEquals(1, repository.matches(fan, today.minusDays(7), today.plusDays(7), null, 30L, false).size());

        var mine = repository.followedClubs(fan);
        assertEquals(2, mine.get(0).lastMatch().homeGoals());
        assertFalse(mine.get(0).nextMatch().atHome());

        repository.unfollow(fan, 10);
        assertTrue(repository.followedClubs(fan).isEmpty());
    }

    @Test
    void theStoryOfAYoungPlayer() {
        var matches = repository.playerMatches(1);
        assertEquals(List.of(12, 90), matches.stream().map(m -> m.minutes()).toList());
        assertTrue(matches.get(1).match().atHome());
        assertNull(matches.get(1).xg());

        var firsts = repository.firstTimes(fan, 20, 30, 10);
        assertEquals(1, firsts.size()); // first whole match and first goal the same day: the goal is the news
        assertEquals("GOAL", firsts.get(0).kind());
        assertEquals(2, repository.firstTimes(fan, 20, 60, 10).size());
        assertTrue(repository.firstTimes(fan, 15, 60, 10).isEmpty());
    }

    @Test
    void aFollowedTeamTellsItsScoreAndItsNextMatchOnce() {
        repository.follow(fan, 20);
        AlertRepository alerts = new AlertRepository(new NamedParameterJdbcTemplate(jdbc));

        assertEquals(List.of(AlertKind.MATCH, AlertKind.RESULT), alerts.raiseTeams());
        assertTrue(alerts.raiseTeams().isEmpty());

        var result = alerts.alerts(fan, true, 0, 10).get(0);
        assertEquals("Club A 2 - 1 Club B", result.message());
        assertEquals("Club B", result.club());
        assertNull(result.playerId());
        assertFalse(result.match().atHome());
    }
}
