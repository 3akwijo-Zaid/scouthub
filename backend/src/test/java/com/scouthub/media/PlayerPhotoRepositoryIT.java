package com.scouthub.media;

import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;

@PostgresRepositoryTest
class PlayerPhotoRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private PlayerPhotoRepository photos;

    @BeforeEach
    void seed() {
        photos = new PlayerPhotoRepository(jdbc);
        club(jdbc, 10, "Raja", "FR1", "France");
        player(jdbc, 1, "A", "Attack", 10, "FR1", 22, 5_000_000L, 900, 0.1, null);
        player(jdbc, 2, "B", "Attack", 10, "FR1", 22, 50_000_000L, 900, 0.1, null);
    }

    @Test
    void checksEachPlayerOnceThenAgainAfterAMonth() {
        assertEquals(List.of(2L, 1L), photos.playersToCheck(10)); // most valuable first
        photos.save(List.of(1L, 2L), Map.of(2L, "B.jpg"));
        assertEquals(List.of(), photos.playersToCheck(10));
        assertEquals(Optional.of("B.jpg"), photos.findFile(2));
        assertEquals(Optional.empty(), photos.findFile(1));
        assertEquals(Optional.of(10L), photos.findClubId(1));

        jdbc.update("update player_photos set checked_at = now() - interval '31 days' where player_id = 1");
        assertEquals(List.of(1L), photos.playersToCheck(10));
        photos.save(List.of(1L), Map.of(1L, "A.jpg"));
        assertEquals(Optional.of("A.jpg"), photos.findFile(1));
    }
}
