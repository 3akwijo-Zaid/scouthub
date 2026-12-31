package com.scouthub.twins;

import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.twins.dto.TwinDtos.ScoutedProfile;
import com.scouthub.twins.dto.TwinDtos.TwinPlayer;
import com.scouthub.twins.dto.TwinDtos.TwinResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TwinServiceTest {

    @Mock
    private TwinRepository repository;

    @InjectMocks
    private TwinService service;

    private static final LocalDate TODAY = LocalDate.now(ZoneOffset.UTC);

    private static TwinCandidate player(long id, String position, long clubId, int age, long value, double v) {
        return new TwinCandidate(id, "P" + id, position, null, "Club " + clubId, clubId, "FR1",
                TODAY.minusYears(age).minusDays(1), value, 2000,
                new double[]{v, v, v, v, v, v, v, v});
    }

    private static Double[] stats(double v) {
        return new Double[]{v, v, v, v, v, v, v, v};
    }

    /** Target 1 (Midfield, club 10, 25 y, 50 M) and a pool around him. */
    private List<TwinCandidate> pool() {
        return List.of(
                player(1, "Midfield", 10, 25, 50_000_000, 2.0),   // the target himself
                player(2, "Midfield", 10, 24, 40_000_000, 2.0),   // same club, identical
                player(3, "Midfield", 20, 22, 10_000_000, 2.1),   // other club, cheap, very close
                player(4, "Midfield", 30, 33, 5_000_000, 2.2),    // close but old
                player(5, "Attack", 40, 23, 8_000_000, 2.0),      // identical but other position
                player(6, "Midfield", 50, 27, 90_000_000, 5.0));  // far
    }

    private void target(TwinCandidate identity, Double[] stats, boolean goalkeeper) {
        when(repository.findPlayer(identity.id()))
                .thenReturn(Optional.of(new TwinRepository.PlayerRow(identity, stats, goalkeeper)));
    }

    @Test
    void findsSamePositionTwinsAndNeverReturnsTheTargetHimself() {
        List<TwinCandidate> pool = pool();
        target(pool.get(0), stats(2.0), false);
        when(repository.loadPool()).thenReturn(pool);

        TwinResponse r = service.forPlayer(1, TwinService.Filters.none());

        assertEquals("P1", r.target().name());
        assertEquals(6, r.poolSize());
        assertEquals(4, r.candidates());                     // 2, 3, 4, 6 (not himself, not the striker)
        assertEquals(2L, r.twins().get(0).player().id());
        assertEquals(100.0, r.twins().get(0).score());
        assertEquals(0.8, r.twins().get(0).valueRatio());    // 40 M / 50 M
        assertEquals(8, r.twins().get(0).breakdown().size());
        assertEquals(8, r.comparedOn().size());
        assertTrue(r.twins().stream().noneMatch(t -> t.player().id() == 1L));
        assertTrue(r.twins().stream().noneMatch(t -> t.player().id() == 5L));
    }

    @Test
    void replacementModeExcludesOwnClubAndAppliesBudgetAndAge() {
        List<TwinCandidate> pool = pool();
        target(pool.get(0), stats(2.0), false);
        when(repository.loadPool()).thenReturn(pool);

        TwinResponse r = service.forPlayer(1, new TwinService.Filters(null, 30, 20_000_000L, null,
                true, 5, null));

        assertEquals(1, r.twins().size());
        assertEquals(3L, r.twins().get(0).player().id());
        assertEquals(0.2, r.twins().get(0).valueRatio());
    }

    @Test
    void anUnknownValueIsKeptOnlyWhenAskedFor() {
        List<TwinCandidate> pool = new ArrayList<>(pool());
        target(pool.get(0), stats(2.0), false);
        // came up this season: nobody has written down his value yet
        pool.add(new TwinCandidate(99, "Newcomer", "Midfield", null, "Club 9", 9L, "FR1",
                TODAY.minusYears(19), null, 2000, new double[]{2, 2, 2, 2, 2, 2, 2, 2}));
        when(repository.loadPool()).thenReturn(pool);

        TwinResponse strict = service.forPlayer(1, new TwinService.Filters(null, 21, 20_000_000L, null, true, 5, null));
        TwinResponse open = service.forPlayer(1, new TwinService.Filters(null, 21, 20_000_000L, null, true, 5, null, true));

        assertTrue(strict.twins().stream().noneMatch(t -> t.player().id() == 99L));
        assertEquals(99L, open.twins().get(0).player().id());
    }

    @Test
    void anyPositionIncludesOtherRoles() {
        List<TwinCandidate> pool = pool();
        target(pool.get(0), stats(2.0), false);
        when(repository.loadPool()).thenReturn(pool);

        TwinResponse r = service.forPlayer(1, new TwinService.Filters("any", null, null, null,
                false, null, null));

        assertTrue(r.twins().stream().anyMatch(t -> t.player().id() == 5L));
    }

    @Test
    void scoutedProfileWithPartialStatsIsComparedOnKnownMetricsOnly() {
        when(repository.loadPool()).thenReturn(pool());
        ScoutedProfile profile = new ScoutedProfile("Ayoub (Botola)", "Midfield", "Club 20",
                null, null, null, 2.0, 2.0, 2.0, 2.0, 2.0);

        TwinResponse r = service.forProfile(profile, new TwinService.Filters(null, null, null, null,
                true, null, null));

        assertNull(r.target().id());
        assertEquals("Ayoub (Botola)", r.target().name());
        assertEquals(List.of("progPassesP90", "progCarriesP90", "tacklesP90", "interceptionsP90", "dribblesP90"),
                r.comparedOn());
        assertEquals(5, r.twins().get(0).breakdown().size());
        assertTrue(r.twins().stream().noneMatch(t -> "Club 20".equals(t.player().club())));
        assertNull(r.twins().get(0).valueRatio());           // no market value for a scouted player
        assertNull(r.targetProfile().get(0).value());
    }

    @Test
    void goalkeeperUnknownPlayerAndTooFewStatsAreRefused() {
        TwinCandidate keeper = player(9, "Goalkeeper", 10, 30, 1, 0);
        target(keeper, stats(0), true);
        assertThrows(TwinUnavailableException.class, () -> service.forPlayer(9, TwinService.Filters.none()));

        TwinCandidate unverified = player(8, "Attack", 10, 24, 1, 0);
        target(unverified, new Double[8], false);
        TwinUnavailableException masked = assertThrows(TwinUnavailableException.class,
                () -> service.forPlayer(8, TwinService.Filters.none()));
        assertTrue(masked.getMessage().contains("pas encore vérifiées"));

        when(repository.findPlayer(404)).thenReturn(Optional.empty());
        assertThrows(PlayerNotFoundException.class, () -> service.forPlayer(404, TwinService.Filters.none()));
        verify(repository, never()).loadPool();

        when(repository.loadPool()).thenReturn(pool());
        ScoutedProfile thin = new ScoutedProfile(null, null, null, 0.5, 0.2, null, null, null, null, null, null);
        TwinUnavailableException e = assertThrows(TwinUnavailableException.class,
                () -> service.forProfile(thin, TwinService.Filters.none()));
        assertTrue(e.getMessage().contains("au moins 3"));
    }

    private static TwinCandidate at(long id, String position, String subPosition, int minutes, double... stats) {
        return new TwinCandidate(id, "P" + id, position, subPosition, "Club " + id, id, "FR1",
                TODAY.minusYears(25), 20_000_000L, minutes, stats);
    }

    @Test
    void aStarStrikerOnlyGetsPlayersWhoScore() {
        double[] star = {0.96, 0.1, 0.8, 4.3, 4.6, 0.3, 0.1, 2.6};
        List<TwinCandidate> pool = new java.util.ArrayList<>(List.of(
                at(1, "Attack", "Centre-Forward", 2900, star),
                at(2, "Attack", "Centre-Forward", 1700, 1.0, 0.3, 0.85, 6, 5.5, 0.6, 0.4, 2.2),   // the one
                at(3, "Attack", "Right Winger", 2000, 0.37, 0.1, 0.21, 4.3, 4.6, 0.3, 0.1, 2.6),  // same style, does not score
                at(4, "Attack", "Right Winger", 2000, 0.8, 0.2, 0.7, 4, 4, 0.4, 0.1, 2),          // neighbouring role
                at(5, "Attack", "Centre-Forward", 400, star),                                     // hardly played
                at(6, "Midfield", "Defensive Midfield", 2000, star)));                            // another job
        for (int i = 10; i < 22; i++) {
            pool.add(at(i, "Attack", "Centre-Forward", 1800, 0.2 + i * 0.01, 0.1, 0.25, 1.5, 1, 0.5, 0.2, 0.5));
        }
        target(pool.get(0), java.util.Arrays.stream(star).boxed().toArray(Double[]::new), false);
        when(repository.loadPool()).thenReturn(pool);

        TwinResponse r = service.forPlayer(1, TwinService.Filters.none());

        assertTrue(r.strengths().contains("goalsP90"));
        assertEquals("avants-centres", r.peers());
        assertEquals(List.of(2L, 4L), r.twins().stream().map(t -> t.player().id()).toList());
        assertEquals(0, r.twins().get(0).roleCost());
        assertEquals(TwinEngine.NEAR_ROLE_COST, r.twins().get(1).roleCost());
        assertEquals(r.candidates() - 2, r.setAside());
    }

    @Test
    void aFullBackIsReplacedOnHisOwnSide() {
        TwinCandidate left = at(1, "Defender", "Left-Back", 2000, 0, 0, 0, 0, 0, 0, 0, 0);
        TwinCandidate right = at(2, "Defender", "Right-Back", 2000, 0, 0, 0, 0, 0, 0, 0, 0);
        TwinPlayer target = new TwinPlayer(9L, "Cible", "Defender", "Right-Back", null, null, null, null, null, null);

        assertTrue(TwinService.rightPosition(right, null, target));
        assertFalse(TwinService.rightPosition(left, null, target));
        assertTrue(TwinService.rightPosition(left, "Defender", target));   // asked for explicitly
        assertTrue(TwinService.rightPosition(left, "any", target));
        assertFalse(TwinService.rightPosition(left, " Attack ", target));
    }

    @Test
    void validatesFilters() {
        assertEquals(10, TwinService.limit(null));
        assertThrows(TwinQueryException.class, () -> TwinService.limit(0));
        assertThrows(TwinQueryException.class, () -> TwinService.limit(51));
        assertEquals(8, TwinService.metrics(null).size());
        assertThrows(TwinQueryException.class, () -> TwinService.metrics(List.of("goalsP90", "nope", "xgP90")));
        assertThrows(TwinQueryException.class, () -> TwinService.metrics(List.of("goalsP90", "xgP90")));
        assertEquals(3, TwinService.metrics(List.of("GOALSP90", " xgP90 ", "tacklesP90")).size());
        assertNull(TwinService.valueRatio(null, 5L));
        assertFalse(TwinService.valueRatio(10L, 5L) == null);
    }

    @Test
    void refusesOutOfRangeCaps() {
        when(repository.findPlayer(1)).thenReturn(Optional.of(
                new TwinRepository.PlayerRow(pool().get(0), stats(2.0), false)));
        assertThrows(TwinQueryException.class, () -> service.forPlayer(1,
                new TwinService.Filters(null, 12, null, null, false, null, null)));
        assertThrows(TwinQueryException.class, () -> service.forPlayer(1,
                new TwinService.Filters(null, null, -1L, null, false, null, null)));
    }
}
