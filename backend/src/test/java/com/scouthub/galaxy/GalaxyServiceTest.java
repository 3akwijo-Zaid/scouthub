package com.scouthub.galaxy;

import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GalaxyServiceTest {

    @Mock
    private GalaxyClient client;

    @Mock
    private GalaxyRepository repository;

    @InjectMocks
    private GalaxyService service;

    private static GalaxyRepository.PlayerRow row(long id, String position, String league, LocalDate birth) {
        return new GalaxyRepository.PlayerRow(id, "Player " + id, position, "Sub " + id, "Club " + id,
                league, birth, 20_000_000L, 2100, 0.2, 0.1, 0.18, 4.0, 2.5, 1.2, 0.7, 0.9);
    }

    private static GalaxyClient.Projection projection() {
        return new GalaxyClient.Projection(
                "galaxy-v1", "umap+hdbscan", 450, List.of("goals_p90", "xg_p90"),
                List.of(
                        new GalaxyClient.Cluster(0, 3, "Attack", List.of("goals_p90", "xg_p90")),
                        new GalaxyClient.Cluster(1, 1, "Defender", List.of("xg_p90")),
                        new GalaxyClient.Cluster(2, 1, "Midfield", List.of("goals_p90"))),
                List.of(
                        new GalaxyClient.Point(1, 1.0, 2.0, 0),
                        new GalaxyClient.Point(2, 1.5, 2.5, 0),
                        new GalaxyClient.Point(3, -1.0, 0.5, 1),
                        new GalaxyClient.Point(4, 0.0, 0.0, -1),
                        new GalaxyClient.Point(99, 9.0, 9.0, 0),
                        new GalaxyClient.Point(5, 3.0, 3.0, 2)));
    }

    @Test
    void mergesPlayerRowsAndRecomputesCountsForMatchedPoints() {
        when(client.fetch()).thenReturn(projection());
        LocalDate birth = LocalDate.now(ZoneOffset.UTC).minusYears(25).minusDays(1);
        when(repository.loadPlayers()).thenReturn(List.of(
                row(1, "Attack", "FR1", birth),
                row(2, "Attack", "FR1", birth),
                row(3, "Defender", "ES1", birth),
                row(4, "Midfield", "GB1", birth),
                row(7, "Attack", "IT1", birth)));

        GalaxyResponse response = service.projection();

        assertEquals("galaxy-v1", response.modelVersion());
        assertEquals("umap+hdbscan", response.method());
        assertEquals(450, response.minMinutes());
        assertEquals(4, response.players().size());
        assertEquals(1, response.noiseCount());
        assertEquals(2, response.clusters().size(), "empty clusters are dropped");
        assertEquals(0, response.clusters().get(0).id());
        assertEquals(2, response.clusters().get(0).size());
        assertEquals(1, response.clusters().get(1).size());

        var first = response.players().get(0);
        assertEquals(1L, first.id());
        assertEquals("Player 1", first.name());
        assertEquals("Club 1", first.club());
        assertEquals("FR1", first.league());
        assertEquals(25, first.age());
        assertEquals(20_000_000L, first.marketValue());
        assertEquals(2100, first.minutes());
        assertEquals(1.0, first.x());
        assertEquals(2.0, first.y());
        assertEquals(0.2, first.goalsP90());
        assertEquals(0.9, first.dribblesP90());
    }

    @Test
    void failsWhenNoProjectedPlayerExistsInTheDatabase() {
        when(client.fetch()).thenReturn(projection());
        when(repository.loadPlayers()).thenReturn(List.of(row(7, "Attack", "FR1", null)));

        GalaxyUnavailableException error =
                assertThrows(GalaxyUnavailableException.class, () -> service.projection());

        assertEquals("Aucun joueur de la projection Galaxy n'est présent dans la base.", error.getMessage());
    }
}
