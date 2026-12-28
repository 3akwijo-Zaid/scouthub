package com.scouthub.players.value;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * HTTP client for the ML service internal contract ({@code docs/api/ml-service.yaml}).
 * Calls are best-effort: the player endpoints must stay available when the ML service is
 * down, has no model yet, or answers with an invalid payload, so every failure is logged
 * at debug level and yields an empty prediction map.
 */
@Component
public class FairValueClient {

    private static final Logger log = LoggerFactory.getLogger(FairValueClient.class);

    /** Contract limit for one /value/predict call; larger lists are split into batches. */
    static final int MAX_BATCH_SIZE = 100;

    private final RestClient http;

    @Autowired
    public FairValueClient(@Value("${ml.serviceUrl:http://localhost:8000}") String baseUrl,
                           @Value("${ml.connect-timeout-ms:500}") long connectTimeoutMs,
                           @Value("${ml.read-timeout-ms:2000}") long readTimeoutMs) {
        this(buildRestClient(baseUrl, connectTimeoutMs, readTimeoutMs));
    }

    /** Test seam: injects a RestClient bound to MockRestServiceServer. */
    FairValueClient(RestClient http) {
        this.http = http;
    }

    /** Predicts fair values by player id; players absent from the response are left out. */
    public Map<Long, Double> predict(List<PlayerValueFeatures> players) {
        if (players == null || players.isEmpty()) {
            return Map.of();
        }
        Map<Long, Double> predictions = new HashMap<>();
        for (int start = 0; start < players.size(); start += MAX_BATCH_SIZE) {
            List<PlayerValueFeatures> batch =
                    players.subList(start, Math.min(start + MAX_BATCH_SIZE, players.size()));
            predictions.putAll(predictBatch(batch));
        }
        return Collections.unmodifiableMap(predictions);
    }

    private Map<Long, Double> predictBatch(List<PlayerValueFeatures> batch) {
        Set<Long> requestedIds = batch.stream()
                .map(PlayerValueFeatures::playerId)
                .collect(Collectors.toSet());
        try {
            PredictResponse response = http.post()
                    .uri("/value/predict")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new PredictRequest(batch))
                    .retrieve()
                    .body(PredictResponse.class);
            if (response == null || response.predictions() == null) {
                return Map.of();
            }
            Map<Long, Double> values = new HashMap<>();
            for (Prediction prediction : response.predictions()) {
                if (prediction == null || prediction.playerId() == null || prediction.fairValue() == null) {
                    continue;
                }
                if (!requestedIds.contains(prediction.playerId())) {
                    continue;
                }
                Double fairValue = prediction.fairValue();
                if (!Double.isFinite(fairValue) || fairValue < 0) {
                    continue;
                }
                values.put(prediction.playerId(), fairValue);
            }
            return values;
        } catch (RestClientException e) {
            log.debug("Service ML indisponible pour /value/predict : {}", e.getMessage());
            return Map.of();
        }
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

    private record PredictRequest(@JsonProperty("players") List<PlayerValueFeatures> players) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record PredictResponse(@JsonProperty("predictions") List<Prediction> predictions) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record Prediction(@JsonProperty("player_id") Long playerId,
                              @JsonProperty("fair_value") Double fairValue) {
    }
}
