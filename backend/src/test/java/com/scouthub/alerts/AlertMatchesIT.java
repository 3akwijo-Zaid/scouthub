package com.scouthub.alerts;

import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.util.List;
import java.util.UUID;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class AlertMatchesIT {

    @Autowired
    private JdbcTemplate jdbc;

    private AlertRepository repository;
    private UUID fan;

    @BeforeEach
    void seed() {
        repository = new AlertRepository(new NamedParameterJdbcTemplate(jdbc));
        jdbc.update("insert into users (email, password_hash) values ('fan@club.ma', 'x')");
        fan = repository.userId("fan@club.ma").orElseThrow();
        club(jdbc, 10, "Club A", "FR1", "France");
        club(jdbc, 20, "Club B", "FR1", "France");
        player(jdbc, 1, "Buteur", "Attack", 10, "FR1", 18, 1_000_000L, 500, 1.0, null);
        player(jdbc, 2, "Autre", "Attack", 20, "FR1", 18, 1_000_000L, 500, 1.0, null);
        repository.follow(fan, 1, 10);
    }

    /** A match {@code days} from today; no score = still to play. */
    private long match(int home, int away, int days, Integer homeGoals, Integer awayGoals) {
        return jdbc.queryForObject("""
                insert into matches (season, league, matchday, day, home_club_id, away_club_id, home_goals, away_goals)
                values ('2026-27', 'FR1', 1, current_date + ?, ?, ?, ?, ?) returning id
                """, Long.class, days, home, away, homeGoals, awayGoals);
    }

    private void event(long match, String ref, String kind, long player, int club, int minute) {
        jdbc.update("insert into match_events (match_id, ref, kind, player_id, club_id, minute) values (?, ?, ?, ?, ?, ?)",
                match, ref, kind, player, club, minute);
    }

    @Test
    void eachGoalAndCardOfAFollowedPlayerIsToldOnce() {
        long recent = match(20, 10, -2, 1, 2);
        event(recent, "a", "GOAL", 1, 10, 12);
        event(recent, "b", "RED", 1, 10, 80);
        event(recent, "c", "GOAL", 2, 20, 30); // nobody follows him
        event(match(10, 20, -60, 1, 0), "d", "GOAL", 1, 10, 5); // old news

        assertEquals(List.of(AlertKind.GOAL, AlertKind.RED), repository.raiseEvents());
        assertTrue(repository.raiseEvents().isEmpty());

        List<AlertItem> alerts = repository.alerts(fan, true, 0, 10);
        assertEquals(2, alerts.size());
        AlertItem goal = alerts.get(1);
        assertEquals("Buteur a marqué à la 12e minute contre Club B", goal.message());
        assertEquals(12, goal.match().minute());
        assertEquals(2, goal.match().awayGoals());
        assertFalse(goal.match().atHome());
    }

    @Test
    void aMatchIsAnnouncedAFewDaysBeforeAndShownInTheShortlist() {
        match(20, 10, 10, null, null);
        assertTrue(repository.raiseMatches().isEmpty());
        assertEquals("Club B", repository.watchlist(fan).get(0).nextMatch().home());

        match(10, 20, 2, null, null);
        assertEquals(List.of(AlertKind.MATCH), repository.raiseMatches());
        assertTrue(repository.raiseMatches().isEmpty());

        var next = repository.watchlist(fan).get(0).nextMatch();
        assertTrue(next.atHome());
        assertEquals("Club B", next.away());
        assertNull(next.kickoff());
        assertNull(next.minute());
    }
}
