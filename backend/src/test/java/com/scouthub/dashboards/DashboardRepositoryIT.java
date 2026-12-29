package com.scouthub.dashboards;

import com.scouthub.dashboards.DashboardRepository.LeagueAggregate;
import com.scouthub.dashboards.DashboardRepository.Ranking;
import com.scouthub.dashboards.dto.DashboardDtos.ClubRow;
import com.scouthub.dashboards.dto.DashboardDtos.CountRow;
import com.scouthub.dashboards.dto.DashboardDtos.PlayerRow;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.LocalDate;
import java.util.List;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** Dashboard aggregates computed by PostgreSQL on a small, fully known league. */
@PostgresRepositoryTest
class DashboardRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private NamedParameterJdbcTemplate named;

    private DashboardRepository repository;

    private static final LocalDate TODAY = LocalDate.now();
    private static final LocalDate EXPIRING_BEFORE = TODAY.plusMonths(12);
    private static final LocalDate SOON = TODAY.plusMonths(6);
    private static final LocalDate LATER = TODAY.plusYears(3);
    private static final LocalDate PAST = TODAY.minusYears(1);

    @BeforeEach
    void seed() {
        repository = new DashboardRepository(named);
        club(jdbc, 10, "Raja", "FR1", "France");
        club(jdbc, 11, "Wydad", "FR1", "France");
        club(jdbc, 20, "Real", "ES1", "Espagne");
        //                id   name     position     club league age  value          minutes  p90   contract
        player(jdbc, 1, "R1", "Attack", 10, "FR1", 20, 30_000_000L, 2000, 0.6, SOON);
        player(jdbc, 2, "R2", "Midfield", 10, "FR1", 25, 10_000_000L, 800, 0.9, LATER);   // < 900 min
        player(jdbc, 3, "W1", "Attack", 11, "FR1", 31, 5_000_000L, 2500, 0.3, PAST);      // contract already over
        player(jdbc, 4, "W2", "Defender", 11, "FR1", 22, 15_000_000L, 1800, 0.1, SOON);
        player(jdbc, 5, "E1", "Midfield", 20, "ES1", 28, 100_000_000L, 3000, 0.4, LATER);
    }

    @Test
    void leagueKpisAreSummedPerLeagueMostValuableFirst() {
        List<LeagueAggregate> leagues = repository.leagues("", EXPIRING_BEFORE);

        assertEquals(List.of("ES1", "FR1"), leagues.stream().map(LeagueAggregate::code).toList());
        LeagueAggregate fr1 = leagues.get(1);
        assertEquals(2, fr1.clubs());
        assertEquals(4, fr1.players());
        assertEquals(60_000_000L, fr1.totalMarketValue());
        assertEquals(12_500_000L, fr1.medianMarketValue());   // median of 5, 10, 15, 30 M
        assertEquals(24.5, fr1.averageAge());
        assertEquals(2, fr1.under23());                       // ages 20 and 22
        assertEquals(2, fr1.expiringContracts());             // R1 and W2; W1's contract is already over
    }

    @Test
    void positionFilterAppliesToEveryNumber() {
        LeagueAggregate fr1Attack = repository.leagues("Attack", EXPIRING_BEFORE).stream()
                .filter(l -> l.code().equals("FR1")).findFirst().orElseThrow();
        assertEquals(2, fr1Attack.players());
        assertEquals(35_000_000L, fr1Attack.totalMarketValue());
    }

    @Test
    void clubsAreRankedByValueInsideTheLeague() {
        List<ClubRow> clubs = repository.clubs("fr1", "", EXPIRING_BEFORE);

        assertEquals(List.of("Raja", "Wydad"), clubs.stream().map(ClubRow::name).toList());
        assertEquals(1, clubs.get(0).valueRank());
        assertEquals(40_000_000L, clubs.get(0).squadValue());
        assertEquals(1, clubs.get(1).expiringContracts());
    }

    @Test
    void perNinetyRankingIgnoresPlayersWithFewMinutes() {
        List<PlayerRow> scorers = repository.topPlayers("FR1", null, "", Ranking.GOALS_P90, 900, 5);
        assertEquals(List.of("R1", "W1", "W2"), scorers.stream().map(PlayerRow::name).toList()); // R2 has 800 min

        List<PlayerRow> valuable = repository.topPlayers("", null, "", Ranking.MARKET_VALUE, 0, 2);
        assertEquals(List.of("E1", "R1"), valuable.stream().map(PlayerRow::name).toList());

        List<PlayerRow> clubOnly = repository.topPlayers("", 11L, "", Ranking.MARKET_VALUE, 0, 5);
        assertEquals(List.of("W2", "W1"), clubOnly.stream().map(PlayerRow::name).toList());
    }

    @Test
    void ageBandsAlwaysListTheFiveBandsAndSquadIsSortedByValue() {
        List<CountRow> bands = repository.ageBands(11);
        assertEquals(5, bands.size());
        assertEquals(List.of(0, 1, 0, 0, 1), bands.stream().map(CountRow::players).toList()); // 22 and 31

        assertEquals(List.of("R1", "R2"), repository.squad(10).stream().map(PlayerRow::name).toList());
        assertEquals("Raja", repository.club(10).orElseThrow().name());
    }
}
