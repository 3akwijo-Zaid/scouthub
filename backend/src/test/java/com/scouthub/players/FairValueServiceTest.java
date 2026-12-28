package com.scouthub.players;

import com.scouthub.players.value.FairValueClient;
import com.scouthub.players.value.FairValueService;
import com.scouthub.players.value.PlayerValueFeatures;
import com.scouthub.players.value.ValueAssessment;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FairValueServiceTest {

    @Mock
    private FairValueClient client;

    private static Player player(long id, Long marketValue, LocalDate birthDate, String league, Club club) {
        return new Player(id, "Player " + id, "Defender", birthDate, "Morocco", league, marketValue, club);
    }

    private FairValueService service(boolean enabled, double tolerance) {
        return new FairValueService(client, enabled, tolerance);
    }

    @Test
    void assignsSignalsAroundMarketValueWithDefaultTwentyPercentTolerance() {
        FairValueService service = service(true, 0.20);
        Club club = new Club(1L, "PSG", "L1", "France");
        LocalDate birthDate = LocalDate.now(ZoneOffset.UTC).minusYears(27);
        Player undervalued = player(1L, 60_000_000L, birthDate, "L1", club);
        Player overvalued = player(2L, 60_000_000L, birthDate, "L1", club);
        Player fair = player(3L, 60_000_000L, birthDate, "L1", club);
        Player boundaryHigh = player(4L, 60_000_000L, birthDate, "L1", club);
        Player boundaryLow = player(5L, 60_000_000L, birthDate, "L1", club);
        Player missingMarketValue = player(6L, null, birthDate, "L1", club);
        Player missingPrediction = player(7L, 60_000_000L, birthDate, "L1", club);
        when(client.predict(anyList())).thenReturn(Map.of(
                1L, 80_000_000.0,
                2L, 45_000_000.0,
                3L, 65_000_000.0,
                4L, 72_000_000.0,
                5L, 48_000_000.0,
                6L, 10_000_000.0));

        Map<Long, ValueAssessment> result = service.assess(List.of(
                undervalued, overvalued, fair, boundaryHigh, boundaryLow, missingMarketValue, missingPrediction));

        assertEquals(new ValueAssessment(80_000_000.0, "UNDERVALUED"), result.get(1L));
        assertEquals(new ValueAssessment(45_000_000.0, "OVERVALUED"), result.get(2L));
        assertEquals(new ValueAssessment(65_000_000.0, "FAIR"), result.get(3L));
        assertEquals("FAIR", result.get(4L).signal(), "exactly +20% is FAIR (strict comparison)");
        assertEquals("FAIR", result.get(5L).signal(), "exactly -20% is FAIR (strict comparison)");
        assertEquals(new ValueAssessment(10_000_000.0, null), result.get(6L));
        assertFalse(result.containsKey(7L), "players without a prediction stay unenriched");
        assertEquals(6, result.size());
    }

    @Test
    void zeroOrNegativeMarketValueYieldsFairValueWithoutSignal() {
        FairValueService service = service(true, 0.20);
        LocalDate birthDate = LocalDate.now(ZoneOffset.UTC).minusYears(20);
        Player zero = player(1L, 0L, birthDate, "L1", null);
        Player negative = player(2L, -5L, birthDate, "L1", null);
        when(client.predict(anyList())).thenReturn(Map.of(1L, 5.0, 2L, 5.0));

        Map<Long, ValueAssessment> result = service.assess(List.of(zero, negative));

        assertNull(result.get(1L).signal());
        assertNull(result.get(2L).signal());
        assertEquals(5.0, result.get(1L).fairValue());
    }

    @Test
    void disabledServiceSkipsMlCalls() {
        FairValueService service = service(false, 0.20);
        Player player = player(1L, 60_000_000L, LocalDate.now(ZoneOffset.UTC).minusYears(25), "L1", null);

        assertTrue(service.assess(List.of(player)).isEmpty());
        assertTrue(service.assess(List.of()).isEmpty());
        verifyNoInteractions(client);
    }

    @Test
    void emptyOrUnavailablePredictionsReturnEmptyMap() {
        FairValueService service = service(true, 0.20);
        Player player = player(1L, 60_000_000L, LocalDate.now(ZoneOffset.UTC).minusYears(25), "L1", null);
        when(client.predict(anyList())).thenReturn(Map.of());

        assertTrue(service.assess(List.of(player)).isEmpty());
    }

    @Test
    void invalidToleranceFallsBackToDefault() {
        FairValueService service = service(true, Double.NaN);
        Player player = player(1L, 100L, LocalDate.now(ZoneOffset.UTC).minusYears(25), "L1", null);
        when(client.predict(anyList())).thenReturn(Map.of(1L, 119.0));

        assertEquals("FAIR", service.assess(List.of(player)).get(1L).signal());
        service = service(true, -0.5);
        when(client.predict(anyList())).thenReturn(Map.of(1L, 121.0));
        assertEquals("UNDERVALUED", service.assess(List.of(player)).get(1L).signal());
    }

    @Test
    void buildsFeaturePayloadFromPlayerAndClubFallbackLeague() {
        FairValueService service = service(true, 0.20);
        Club club = new Club(3L, "PSG", "Ligue 1", "France");
        LocalDate birthDate = LocalDate.now(ZoneOffset.UTC).minusYears(27);
        Player player = player(42L, 60_000_000L, birthDate, null, club);
        ReflectionTestUtils.setField(player, "subPosition", "Right-Back");
        ReflectionTestUtils.setField(player, "foot", "right");
        ReflectionTestUtils.setField(player, "heightCm", 181);
        ReflectionTestUtils.setField(player, "contractExpiration", LocalDate.of(2026, 6, 30));
        ReflectionTestUtils.setField(player, "minutes", 2740);
        ReflectionTestUtils.setField(player, "goalsP90", 0.16);
        ReflectionTestUtils.setField(player, "assistsP90", 0.20);
        ReflectionTestUtils.setField(player, "xgP90", 0.12);
        ReflectionTestUtils.setField(player, "progPassesP90", 5.8);
        ReflectionTestUtils.setField(player, "progCarriesP90", 4.1);
        ReflectionTestUtils.setField(player, "tacklesP90", 0.5);
        ReflectionTestUtils.setField(player, "interceptionsP90", 0.4);
        ReflectionTestUtils.setField(player, "dribblesP90", 0.3);
        when(client.predict(anyList())).thenReturn(Map.of(42L, 62_000_000.0));

        service.assess(List.of(player));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<PlayerValueFeatures>> captor = ArgumentCaptor.forClass(List.class);
        verify(client).predict(captor.capture());
        PlayerValueFeatures features = captor.getValue().get(0);
        assertEquals(42L, features.playerId());
        assertEquals(27, features.age());
        assertEquals("Defender", features.position());
        assertEquals("Right-Back", features.subPosition());
        assertEquals("right", features.foot());
        assertEquals(181, features.heightCm());
        assertEquals("Ligue 1", features.league(), "falls back to the club league when the player league is empty");
        assertEquals(3L, features.clubId());
        assertEquals(LocalDate.of(2026, 6, 30), features.contractExpiration());
        assertEquals(2740, features.minutes());
        assertEquals(0.16, features.goalsP90());
        assertEquals(0.20, features.assistsP90());
        assertEquals(0.12, features.xgP90());
        assertEquals(5.8, features.progPassesP90());
        assertEquals(4.1, features.progCarriesP90());
        assertEquals(0.5, features.tacklesP90());
        assertEquals(0.4, features.interceptionsP90());
        assertEquals(0.3, features.dribblesP90());
    }
}
