package com.scouthub.talents;

import com.scouthub.players.value.ValueProfileRepository;
import com.scouthub.support.PostgresRepositoryTest;
import com.scouthub.twins.TwinCandidate;
import com.scouthub.twins.TwinMetric;
import com.scouthub.twins.TwinRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class TalentRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private void seen(long playerId, String season, int minutes) {
        jdbc.update("""
                insert into player_seasons (player_id, season, club_id, league, matches, starts, minutes, goals, assists,
                                            shots, tackles_won, interceptions, source)
                values (?, ?, 10, 'FR1', 5, 4, ?, 2, 1, 6, 3, 2, 'fbref')
                """, playerId, season, minutes);
    }

    @Test
    void readsTheLatestSeasonAndDropsWhoeverIsNotInItFromTheTwinPool() {
        TalentRepository repository = new TalentRepository(jdbc);
        TwinRepository twins = new TwinRepository(jdbc);
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Toujours là", "Attack", 10, "FR1", 25, 1_000_000L, 2000, 1.0, null);
        player(jdbc, 2, "Parti ailleurs", "Attack", 10, "FR1", 25, 1_000_000L, 2000, 1.0, null);
        jdbc.update("insert into players (id, name, birth_year, position, club_id, league) values (9000000001, 'Jeune', ?, 'Midfield', 10, 'FR1')",
                LocalDate.now().getYear() - 17);
        assertTrue(repository.currentSeason().isEmpty());
        assertEquals(2, twins.loadPool().size());

        seen(1, "2025-26", 900);
        seen(1, "2026-27", 450);
        seen(9000000001L, "2026-27", 300);

        assertEquals("2026-27", repository.currentSeason().orElseThrow());
        List<SeasonLine> season = repository.season("2026-27");
        assertEquals(List.of(1L, 9000000001L), season.stream().map(SeasonLine::id).toList());
        assertTrue(season.get(1).age() == 16 || season.get(1).age() == 17);
        assertEquals(List.of("2026-27", "2025-26"), repository.playerSeasons(1).stream().map(s -> s.season()).toList());
        assertEquals(List.of(1L), twins.loadPool().stream().map(TwinCandidate::id).toList());
        assertEquals(List.of("2026-27", "2025-26"), repository.seasons());
    }

    @Test
    void readsTheFiguresOfEverySeasonAndKeepsTheOldOnesForTheValue() {
        TalentRepository repository = new TalentRepository(jdbc);
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Un attaquant", "Attack", 10, "FR1", 25, 1_000_000L, 2000, 1.0, null);
        player(jdbc, 2, "Un défenseur", "Defender", 10, "FR1", 25, 1_000_000L, 2000, 1.0, null);
        seen(1, "2024-25", 1800);
        seen(1, "2026-27", 900);
        seen(2, "2026-27", 900);
        jdbc.update("update player_seasons set xg = 4, dribbles = 20");

        List<SeasonProfile.Line> lines = repository.profileLines(1);
        assertEquals(List.of("2024-25", "2026-27"), lines.stream().map(SeasonProfile.Line::season).sorted().toList());
        SeasonProfile.Line first = lines.stream().filter(l -> l.season().equals("2024-25")).findFirst().orElseThrow();
        assertEquals(1.0, first.per90(TwinMetric.DRIBBLES));
        assertEquals(0.2, first.per90(TwinMetric.XG), 1e-9);

        var then = new ValueProfileRepository(new NamedParameterJdbcTemplate(jdbc), "2024-25").profiles(List.of(1L, 2L));
        assertEquals(Set.of(1L), then.keySet());
        assertEquals(1800, then.get(1L).minutes());
        assertEquals(0.1, then.get(1L).goals(), 1e-9);
    }
}
