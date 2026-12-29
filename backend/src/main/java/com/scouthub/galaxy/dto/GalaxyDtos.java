package com.scouthub.galaxy.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/** Response body of {@code GET /galaxy}. */
public final class GalaxyDtos {

    private GalaxyDtos() {
    }

    /** Metadata and members of one HDBSCAN density group. */
    public record GalaxyCluster(
            int id,
            int size,
            String dominantPosition,
            List<String> topFeatures) {
    }

    /**
     * One projected player. Coordinates are UMAP units (similarity only, no axis meaning);
     * the per-90 values let the UI explain the point without a second request.
     * Unknown optional fields are omitted.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record GalaxyPoint(
            Long id,
            String name,
            String position,
            String subPosition,
            String club,
            String league,
            Integer age,
            Long marketValue,
            Integer minutes,
            double x,
            double y,
            int cluster,
            Double goalsP90,
            Double assistsP90,
            Double xgP90,
            Double progPassesP90,
            Double progCarriesP90,
            Double tacklesP90,
            Double interceptionsP90,
            Double dribblesP90) {
    }

    /**
     * The Player Galaxy: a two-dimensional similarity map of outfield players with enough
     * minutes and complete per-90 stats. Cluster {@code -1} marks density noise.
     */
    public record GalaxyResponse(
            String modelVersion,
            String method,
            int minMinutes,
            List<String> features,
            int noiseCount,
            List<GalaxyCluster> clusters,
            List<GalaxyPoint> players) {
    }
}
