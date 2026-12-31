package com.scouthub.players;

import com.scouthub.support.PostgresContainer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.testcontainers.context.ImportTestcontainers;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** The search box on the real database: accents and unknown values. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ImportTestcontainers(PostgresContainer.class)
@Testcontainers(disabledWithoutDocker = true)
class PlayerRepositoryIT {

    @Autowired
    private PlayerRepository repository;
    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void seed() {
        club(jdbc, 10, "Club A", "ES1", "Spain");
        player(jdbc, 1, "Fermín López", "Midfield", 10, "ES1", 23, 70_000_000L, 2000, 1.0, null);
        player(jdbc, 2, "Martin Ødegaard", "Midfield", 10, "ES1", 28, 85_000_000L, 2500, 1.0, null);
        player(jdbc, 3, "Nouveau Venu", "Midfield", 10, "ES1", 18, 1L, 100, 1.0, null);
        jdbc.update("update players set market_value_eur = null where id = 3");
    }

    @Test
    void findsANameTypedWithoutItsAccents() {
        assertEquals(List.of("Fermín López"), names("fermin"));
        assertEquals(List.of("Fermín López"), names("FERMÍN LÓPEZ"));
        assertEquals(List.of("Martin Ødegaard"), names("odegaard"));
        assertEquals(List.of(), names("messi"));
    }

    @Test
    void playersWithoutAValueComeLast() {
        assertEquals(List.of("Martin Ødegaard", "Fermín López", "Nouveau Venu"), names(""));
    }

    private List<String> names(String typed) {
        PageRequest page = PageRequest.of(0, 10, PlayerService.sortFor("marketValue", "desc"));
        String q = PlayerService.escapeLike(PlayerRepository.plain(typed));
        return repository.search(q, "", "", null, page).getContent().stream().map(Player::getName).toList();
    }
}
