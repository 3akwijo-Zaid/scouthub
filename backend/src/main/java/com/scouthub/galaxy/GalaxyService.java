package com.scouthub.galaxy;

import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyCluster;
import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyPoint;
import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyResponse;
import com.scouthub.players.PlayerService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Merges the ML similarity projection with the current player rows. Points whose player id
 * is no longer in the database are omitted, and cluster sizes / noise count reflect the
 * returned points so the summary always matches what the map displays.
 */
@Service
public class GalaxyService {

    private final GalaxyClient client;
    private final GalaxyRepository repository;

    public GalaxyService(GalaxyClient client, GalaxyRepository repository) {
        this.client = client;
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public GalaxyResponse projection() {
        GalaxyClient.Projection projection = client.fetch();
        Map<Long, GalaxyRepository.PlayerRow> rows = repository.loadPlayers().stream()
                .collect(Collectors.toMap(GalaxyRepository.PlayerRow::id, Function.identity()));

        List<GalaxyPoint> players = new ArrayList<>();
        Map<Integer, Integer> sizes = new HashMap<>();
        for (GalaxyClient.Point point : projection.players()) {
            GalaxyRepository.PlayerRow row = rows.get(point.playerId());
            if (row == null) {
                continue;
            }
            players.add(new GalaxyPoint(
                    row.id(),
                    row.name(),
                    row.position(),
                    row.subPosition(),
                    row.club(),
                    row.league(),
                    PlayerService.age(row.birthDate()),
                    row.marketValue(),
                    row.minutes(),
                    point.x(),
                    point.y(),
                    point.cluster(),
                    row.goalsP90(),
                    row.assistsP90(),
                    row.xgP90(),
                    row.progPassesP90(),
                    row.progCarriesP90(),
                    row.tacklesP90(),
                    row.interceptionsP90(),
                    row.dribblesP90()));
            sizes.merge(point.cluster(), 1, Integer::sum);
        }
        if (players.isEmpty()) {
            throw new GalaxyUnavailableException(
                    "Aucun joueur de la projection Galaxy n'est présent dans la base.");
        }

        List<GalaxyCluster> clusters = projection.clusters().stream()
                .filter(cluster -> sizes.getOrDefault(cluster.id(), 0) > 0)
                .map(cluster -> new GalaxyCluster(
                        cluster.id(),
                        sizes.get(cluster.id()),
                        cluster.dominantPosition(),
                        cluster.topFeatures()))
                .toList();

        return new GalaxyResponse(
                projection.modelVersion(),
                projection.method(),
                projection.minMinutes(),
                projection.features(),
                sizes.getOrDefault(-1, 0),
                clusters,
                List.copyOf(players));
    }
}
