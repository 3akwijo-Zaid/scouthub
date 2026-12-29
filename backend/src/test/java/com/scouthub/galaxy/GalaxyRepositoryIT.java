package com.scouthub.galaxy;

import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Player context joined for the Galaxy map on the real schema. */
@PostgresRepositoryTest
class GalaxyRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private GalaxyRepository repository;

    @BeforeEach
    void seed() {
        repository = new GalaxyRepository(jdbc);
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Attaquant", "Attack", 10, null, 24, 20_000_000L, 2100, 0.5, null);
        player(jdbc, 2, "Sans club", "Midfield", 10, "Botola", 30, 1_000_000L, 900, 0.2, null);
        jdbc.update("update players set club_id = null where id = 2");
    }

    @Test
    void loadsContextWithClubFallbacksAndNullableStats() {
        List<GalaxyRepository.PlayerRow> rows = repository.loadPlayers();

        assertEquals(List.of(1L, 2L), rows.stream().map(GalaxyRepository.PlayerRow::id).toList());
        GalaxyRepository.PlayerRow first = rows.get(0);
        assertEquals("Club A", first.club());
        assertEquals("FR1", first.league(), "falls back to the club league when the player league is empty");
        assertEquals(20_000_000L, first.marketValue());
        assertEquals(2100, first.minutes());
        assertEquals(0.5, first.goalsP90());
        assertEquals(0.5, first.dribblesP90());

        GalaxyRepository.PlayerRow second = rows.get(1);
        assertNull(second.club());
        assertEquals("Botola", second.league());
    }
}
