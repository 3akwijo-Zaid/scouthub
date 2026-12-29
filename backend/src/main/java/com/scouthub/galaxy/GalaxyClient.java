package com.scouthub.galaxy;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * HTTP client for the ML service Player Galaxy contract ({@code docs/api/ml-service.yaml}).
 * Unlike Fair Value, the Galaxy has no degraded mode: any transport error or invalid payload
 * throws {@link GalaxyUnavailableException} so the backend answers with a clear 503.
 */
@Component
public class GalaxyClient {

    private static final Logger log = LoggerFactory.getLogger(GalaxyClient.class);

    private final RestClient http;

    @Autowired
    public GalaxyClient(@Value("${ml.serviceUrl:http://localhost:8000}") String baseUrl,
                        @Value("${ml.connect-timeout-ms:500}") long connectTimeoutMs,
                        @Value("${ml.read-timeout-ms:2000}") long readTimeoutMs) {
        this(buildRestClient(baseUrl, connectTimeoutMs, readTimeoutMs));
    }

    /** Test seam: injects a RestClient bound to MockRestServiceServer. */
    GalaxyClient(RestClient http) {
        this.http = http;
    }

    /** Fetches and validates the deterministic galaxy-v1 projection. */
    public Projection fetch() {
        ProjectionPayload payload;
        try {
            payload = http.get()
                    .uri("/galaxy/projection")
                    .retrieve()
                    .body(ProjectionPayload.class);
        } catch (RestClientException e) {
            log.debug("Service ML indisponible pour /galaxy/projection : {}", e.getMessage());
            throw new GalaxyUnavailableException("Le service de projection Galaxy est indisponible.");
        }
        return validate(payload);
    }

    static Projection validate(ProjectionPayload payload) {
        if (payload == null) {
            throw invalid();
        }
        String version = trimToNull(payload.modelVersion());
        String method = trimToNull(payload.method());
        if (version == null || method == null) {
            throw invalid();
        }
        Integer minMinutes = payload.minMinutes();
        if (minMinutes == null || minMinutes < 0) {
            throw invalid();
        }
        List<String> features = payload.features();
        if (features == null || features.isEmpty() || features.stream().anyMatch(f -> trimToNull(f) == null)) {
            throw invalid();
        }
        Set<String> knownFeatures = Set.copyOf(features);
        List<ClusterPayload> rawClusters = payload.clusters();
        List<PointPayload> rawPlayers = payload.players();
        if (rawClusters == null || rawPlayers == null || rawPlayers.isEmpty()) {
            throw invalid();
        }

        List<Cluster> clusters = new ArrayList<>(rawClusters.size());
        Set<Integer> clusterIds = new HashSet<>();
        Map<Integer, Integer> clusterSizes = new HashMap<>();
        for (ClusterPayload raw : rawClusters) {
            if (raw == null || raw.id() == null || raw.id() < 0 || raw.size() == null || raw.size() < 1
                    || !clusterIds.add(raw.id())) {
                throw invalid();
            }
            List<String> topFeatures = raw.topFeatures();
            if (topFeatures == null || topFeatures.stream().anyMatch(f -> !knownFeatures.contains(f))) {
                throw invalid();
            }
            clusterSizes.put(raw.id(), raw.size());
            clusters.add(new Cluster(raw.id(), raw.size(), trimToNull(raw.dominantPosition()),
                    List.copyOf(topFeatures)));
        }

        List<Point> players = new ArrayList<>(rawPlayers.size());
        Set<Long> playerIds = new HashSet<>();
        Map<Integer, Integer> matchedSizes = new HashMap<>();
        for (PointPayload raw : rawPlayers) {
            if (raw == null || raw.playerId() == null || raw.playerId() <= 0 || !playerIds.add(raw.playerId())
                    || raw.x() == null || raw.y() == null
                    || !Double.isFinite(raw.x()) || !Double.isFinite(raw.y())
                    || raw.cluster() == null || raw.cluster() < -1
                    || (raw.cluster() >= 0 && !clusterIds.contains(raw.cluster()))) {
                throw invalid();
            }
            matchedSizes.merge(raw.cluster(), 1, Integer::sum);
            players.add(new Point(raw.playerId(), raw.x(), raw.y(), raw.cluster()));
        }
        for (Cluster cluster : clusters) {
            if (!Integer.valueOf(cluster.size()).equals(clusterSizes.get(cluster.id()))) {
                throw invalid();
            }
        }
        for (Map.Entry<Integer, Integer> entry : clusterSizes.entrySet()) {
            if (!entry.getKey().equals(-1) && !matchedSizes.getOrDefault(entry.getKey(), 0).equals(entry.getValue())) {
                throw invalid();
            }
        }

        return new Projection(version, method, minMinutes, List.copyOf(features), List.copyOf(clusters),
                List.copyOf(players));
    }

    private static GalaxyUnavailableException invalid() {
        return new GalaxyUnavailableException("La projection Galaxy renvoyée par le service ML est invalide.");
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static RestClient buildRestClient(String baseUrl, long connectTimeoutMs, long readTimeoutMs) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.max(1, connectTimeoutMs)));
        requestFactory.setReadTimeout(Duration.ofMillis(Math.max(1, readTimeoutMs)));
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(requestFactory)
                .build();
    }

    public record Projection(
            String modelVersion,
            String method,
            int minMinutes,
            List<String> features,
            List<Cluster> clusters,
            List<Point> players) {
    }

    public record Cluster(int id, int size, String dominantPosition, List<String> topFeatures) {
    }

    public record Point(long playerId, double x, double y, int cluster) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ProjectionPayload(
            @JsonProperty("model_version") String modelVersion,
            @JsonProperty("method") String method,
            @JsonProperty("min_minutes") Integer minMinutes,
            @JsonProperty("features") List<String> features,
            @JsonProperty("clusters") List<ClusterPayload> clusters,
            @JsonProperty("players") List<PointPayload> players) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ClusterPayload(
            @JsonProperty("id") Integer id,
            @JsonProperty("size") Integer size,
            @JsonProperty("dominant_position") String dominantPosition,
            @JsonProperty("top_features") List<String> topFeatures) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PointPayload(
            @JsonProperty("player_id") Long playerId,
            @JsonProperty("x") Double x,
            @JsonProperty("y") Double y,
            @JsonProperty("cluster") Integer cluster) {
    }
}
