package com.scouthub.observations;

import com.scouthub.observations.ObservationRepository.Photo;
import com.scouthub.observations.dto.ObservationDtos.CreateObservation;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.OffsetDateTime;
import java.util.UUID;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class ObservationRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private ObservationRepository repository;
    private UUID scout;
    private UUID other;

    @BeforeEach
    void seed() {
        repository = new ObservationRepository(new NamedParameterJdbcTemplate(jdbc));
        jdbc.update("insert into users (email, password_hash, full_name) values ('scout@club.ma', 'x', 'Scout'), ('autre@club.ma', 'x', null)");
        scout = repository.userId("SCOUT@club.ma").orElseThrow();
        other = repository.userId("autre@club.ma").orElseThrow();
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Joueur", "Attack", 10, "FR1", 18, 1_000_000L, 500, 1.0, null);
    }

    private static CreateObservation observation(UUID id, Long playerId, Integer technique, Integer vision) {
        return new CreateObservation(id, playerId, " Joueur ", "", OffsetDateTime.parse("2026-12-20T15:00:00Z"),
                technique, vision, null, null, null, Verdict.FOLLOW, "Vif", "80,20;75,30", "Stade", 34.0, -6.8, null);
    }

    @Test
    void sentTwiceIsStoredOnceAndReadBack() {
        UUID id = UUID.randomUUID();
        Photo photo = new Photo(new byte[]{1, 2, 3}, "image/png");

        assertTrue(repository.insert(scout, observation(id, 1L, 4, 5), photo));
        assertFalse(repository.insert(scout, observation(id, 1L, 1, 1), null));

        var saved = repository.findByClientId(id, scout).orElseThrow();
        assertEquals("Joueur", saved.playerName());
        assertNull(saved.matchLabel());
        assertEquals(4.5, saved.average());
        assertEquals("Scout", saved.author());
        assertTrue(saved.mine() && saved.hasPhoto());
        assertArrayEquals(photo.bytes(), repository.photo(saved.id()).orElseThrow().bytes());
        assertTrue(repository.findByClientId(id, other).isEmpty());
    }

    @Test
    void everybodyReadsOnlyTheAuthorDeletes() {
        repository.insert(scout, observation(UUID.randomUUID(), 1L, null, null), null);
        repository.insert(scout, observation(UUID.randomUUID(), null, null, null), null);

        assertEquals(2, repository.count(other, null, false));
        assertEquals(0, repository.count(other, null, true));
        var onPlayer = repository.find(other, 1L, false, 10, 0);
        assertEquals(1, onPlayer.size());
        assertNull(onPlayer.get(0).average());
        assertFalse(onPlayer.get(0).mine());

        assertFalse(repository.delete(onPlayer.get(0).id(), other));
        assertTrue(repository.delete(onPlayer.get(0).id(), scout));
    }

    @Test
    void marksCountEachPersonOnceAndLeaveTheReaderOut() {
        jdbc.update("insert into users (email, password_hash) values ('tiers@club.ma', 'x'), ('muet@club.ma', 'x')");
        UUID third = repository.userId("tiers@club.ma").orElseThrow();
        UUID silent = repository.userId("muet@club.ma").orElseThrow();
        repository.insert(scout, observation(UUID.randomUUID(), 1L, 5, null), null);
        // changed his mind: only the latest counts, and what he left empty keeps the earlier mark
        repository.insert(other, observation(UUID.randomUUID(), 1L, 1, 4), null);
        repository.insert(other, observation(UUID.randomUUID(), 1L, 2, null), null);
        repository.insert(third, observation(UUID.randomUUID(), 1L, 3, null), null);
        repository.insert(silent, observation(UUID.randomUUID(), 1L, null, null), null);

        var seen = repository.marks(scout, 1L);

        assertEquals(2, seen.voters());
        assertEquals(java.util.Map.of("technique", 2.5, "vision", 4.0), seen.others());
        assertEquals(java.util.Map.of("technique", 5.0), seen.mine());
        assertEquals(0, repository.marks(scout, 999L).voters());
    }
}
