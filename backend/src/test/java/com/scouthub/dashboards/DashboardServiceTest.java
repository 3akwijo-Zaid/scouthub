package com.scouthub.dashboards;

import com.scouthub.dashboards.DashboardRepository.ClubInfo;
import com.scouthub.dashboards.DashboardRepository.LeagueAggregate;
import com.scouthub.dashboards.DashboardRepository.Ranking;
import com.scouthub.dashboards.dto.DashboardDtos.ClubDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.ClubRow;
import com.scouthub.dashboards.dto.DashboardDtos.CountRow;
import com.scouthub.dashboards.dto.DashboardDtos.LeagueDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.LeaguesOverview;
import com.scouthub.dashboards.dto.DashboardDtos.PlayerRow;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardServiceTest {

    @Mock
    private DashboardRepository repository;

    private DashboardService service;

    private static final LocalDate EXPIRING = LocalDate.of(2027, 12, 22);

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-22T10:00:00Z"), ZoneOffset.UTC);
        service = new DashboardService(repository, clock);
    }

    private static PlayerRow player(long id, String name) {
        return new PlayerRow(id, name, "Attack", "Centre-Forward", 10L, "Club", 24, 50_000_000L, 2500,
                0.6, 0.2, LocalDate.of(2027, 6, 30));
    }

    private static LeagueAggregate fr1() {
        return new LeagueAggregate("FR1", "France", 18, 360, 25.4, 3_000_000_000L, 4_000_000L, 90, 40);
    }

    @Test
    void overviewNamesLeaguesAndAddsTheirStandoutPlayers() {
        when(repository.leagues("", EXPIRING)).thenReturn(List.of(fr1(),
                new LeagueAggregate("XX9", "Maroc", 16, 300, 26.0, null, null, 50, 10)));
        when(repository.topPlayers(eq("FR1"), isNull(), eq(""), eq(Ranking.MARKET_VALUE), eq(0), eq(1)))
                .thenReturn(List.of(player(1, "Star")));
        when(repository.topPlayers(eq("FR1"), isNull(), eq(""), eq(Ranking.GOALS_P90), eq(900), eq(1)))
                .thenReturn(List.of(player(2, "Buteur")));
        when(repository.topPlayers(eq("XX9"), isNull(), eq(""), eq(Ranking.MARKET_VALUE), eq(0), eq(1)))
                .thenReturn(List.of());
        when(repository.topPlayers(eq("XX9"), isNull(), eq(""), eq(Ranking.GOALS_P90), eq(900), eq(1)))
                .thenReturn(List.of());

        LeaguesOverview overview = service.leagues(null);

        assertEquals(EXPIRING, overview.expiringBefore());
        assertEquals("Ligue 1", overview.leagues().get(0).name());
        assertEquals("France", overview.leagues().get(0).country());
        assertEquals("Star", overview.leagues().get(0).mostValuable().name());
        assertEquals("Buteur", overview.leagues().get(0).topScorer().name());
        assertEquals("XX9", overview.leagues().get(1).name());          // unknown code: shown as is
        assertEquals("Maroc", overview.leagues().get(1).country());
        assertNull(overview.leagues().get(1).mostValuable());
    }

    @Test
    void leagueDashboardUsesThePositionFilterAndRateThreshold() {
        when(repository.leagues("Midfield", EXPIRING)).thenReturn(List.of(fr1()));
        when(repository.topPlayers(eq("FR1"), isNull(), eq("Midfield"), eq(Ranking.MARKET_VALUE), eq(0), anyInt()))
                .thenReturn(List.of(player(1, "Star")));
        when(repository.topPlayers(eq("FR1"), isNull(), eq("Midfield"), eq(Ranking.GOALS_P90), eq(900), anyInt()))
                .thenReturn(List.of(player(2, "Buteur")));
        when(repository.topPlayers(eq("FR1"), isNull(), eq("Midfield"), eq(Ranking.ASSISTS_P90), eq(900), eq(5)))
                .thenReturn(List.of(player(3, "Passeur")));
        when(repository.clubs("FR1", "Midfield", EXPIRING))
                .thenReturn(List.of(new ClubRow(10, "Club", 20, 25.0, 300_000_000L, 1, 5, 2)));
        when(repository.positions("FR1", null)).thenReturn(List.of(new CountRow("Midfield", 120, 1L)));

        LeagueDashboard d = service.league(" fr1 ", "midfield");

        assertEquals("FR1", d.league().code());
        assertEquals(1, d.clubs().size());
        assertEquals("Passeur", d.topCreators().get(0).name());
        assertEquals("Midfield", d.positions().get(0).label());
    }

    @Test
    void unknownLeagueOrClubIs404AndBadPositionIs400() {
        when(repository.leagues("", EXPIRING)).thenReturn(List.of(fr1()));
        assertThrows(DashboardNotFoundException.class, () -> service.league("ZZ1", null));

        when(repository.club(404)).thenReturn(Optional.empty());
        assertThrows(DashboardNotFoundException.class, () -> service.club(404));

        assertThrows(DashboardQueryException.class, () -> DashboardService.normalizePosition("striker"));
        assertEquals("Goalkeeper", DashboardService.normalizePosition(" GOALKEEPER "));
        assertEquals("", DashboardService.normalizePosition("any"));
        assertEquals("", DashboardService.normalizePosition(null));
    }

    @Test
    void clubDashboardTakesRankAndKpisFromItsLeagueTable() {
        when(repository.club(10)).thenReturn(Optional.of(new ClubInfo(10, "Club", "FR1", "France")));
        when(repository.clubs("FR1", "", EXPIRING)).thenReturn(List.of(
                new ClubRow(7, "Other", 22, 26.0, 900_000_000L, 1, 3, 1),
                new ClubRow(10, "Club", 20, 24.5, 300_000_000L, 2, 6, 4)));
        when(repository.positions(null, 10L)).thenReturn(List.of());
        when(repository.ageBands(10)).thenReturn(List.of(new CountRow("20 ans et moins", 3, 10L)));
        when(repository.squad(10)).thenReturn(List.of(player(1, "Star")));

        ClubDashboard d = service.club(10);

        assertEquals("Ligue 1", d.club().leagueName());
        assertEquals(2, d.club().valueRank());
        assertEquals(2, d.club().leagueClubs());
        assertEquals(20, d.club().players());
        assertEquals(4, d.club().expiringContracts());
        assertEquals(1, d.squad().size());
        assertEquals(EXPIRING, d.expiringBefore());
    }

    @Test
    void clubWithoutLeagueStillAnswers() {
        when(repository.club(11)).thenReturn(Optional.of(new ClubInfo(11, "Sans ligue", null, null)));
        when(repository.positions(null, 11L)).thenReturn(List.of());
        when(repository.ageBands(11)).thenReturn(List.of());
        when(repository.squad(11)).thenReturn(List.of());

        ClubDashboard d = service.club(11);

        assertNull(d.club().valueRank());
        assertEquals(0, d.club().leagueClubs());
        verify(repository, never()).clubs(eq(null), eq(""), eq(EXPIRING));
    }
}
