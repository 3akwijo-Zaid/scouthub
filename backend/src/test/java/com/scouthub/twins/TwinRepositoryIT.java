package com.scouthub.twins;

import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.fbrefMatch;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The twin reference pool on the real schema: who is in it, who is left out, and why. */
@PostgresRepositoryTest
class TwinRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private TwinRepository repository;

    @BeforeEach
    void seed() {
        repository = new TwinRepository(jdbc);
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Milieu complet", "Midfield", 10, "FR1", 24, 20_000_000L, 2000, 1.0, null);
        player(jdbc, 2, "Attaquant complet", "Attack", 10, null, 27, 30_000_000L, 2500, 2.0, null); // league from club
        player(jdbc, 3, "Gardien Transfermarkt", "Goalkeeper", 10, "FR1", 30, 5_000_000L, 3000, 0.1, null);
        player(jdbc, 4, "Gardien selon FBref", "Midfield", 10, "FR1", 29, 4_000_000L, 2800, 0.1, null);
        fbrefMatch(jdbc, 4, true);
        player(jdbc, 5, "Stats non vérifiées", "Attack", 10, "FR1", 22, 8_000_000L, 1500, null, null);
    }

    @Test
    void poolKeepsOnlyOutfieldPlayersWithCompleteStats() {
        List<TwinCandidate> pool = repository.loadPool();

        assertEquals(List.of(1L, 2L), pool.stream().map(TwinCandidate::id).toList());
        TwinCandidate attacker = pool.get(1);
        assertEquals("FR1", attacker.league());
        assertEquals("Club A", attacker.club());
        assertEquals(30_000_000L, attacker.marketValue());
        assertArrayEquals(new double[]{2, 2, 2, 2, 2, 2, 2, 2}, attacker.stats());
    }

    @Test
    void findPlayerTellsGoalkeepersAndMissingStatsApart() {
        assertTrue(repository.findPlayer(3).orElseThrow().goalkeeper());
        assertTrue(repository.findPlayer(4).orElseThrow().goalkeeper());

        TwinRepository.PlayerRow unverified = repository.findPlayer(5).orElseThrow();
        assertFalse(unverified.goalkeeper());
        assertNull(unverified.stats()[TwinMetric.GOALS.ordinal()]);

        assertTrue(repository.findPlayer(999).isEmpty());
    }
}
