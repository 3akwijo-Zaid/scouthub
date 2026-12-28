package com.scouthub.players.value;

import com.scouthub.players.Player;
import com.scouthub.players.PlayerService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Enriches players with the fair value predicted by the ML service and a market signal.
 * The comparison is relative to the current Transfermarkt value:
 * {@code UNDERVALUED} strictly above {@code marketValue * (1 + tolerance)},
 * {@code OVERVALUED} strictly below {@code marketValue * (1 - tolerance)}, {@code FAIR} otherwise.
 */
@Service
public class FairValueService {

    static final double DEFAULT_TOLERANCE = 0.20;

    private final FairValueClient client;
    private final boolean enabled;
    private final double tolerance;

    public FairValueService(FairValueClient client,
                            @Value("${ml.value-enabled:true}") boolean enabled,
                            @Value("${scouthub.value.signal-tolerance:0.20}") double tolerance) {
        this.client = client;
        this.enabled = enabled;
        this.tolerance = Double.isFinite(tolerance) && tolerance >= 0 ? tolerance : DEFAULT_TOLERANCE;
    }

    /** Returns assessments keyed by player id; missing predictions are simply omitted. */
    public Map<Long, ValueAssessment> assess(List<Player> players) {
        if (!enabled || players == null || players.isEmpty()) {
            return Map.of();
        }
        List<PlayerValueFeatures> features = players.stream()
                .map(FairValueService::toFeatures)
                .toList();
        Map<Long, Double> predictions = client.predict(features);
        if (predictions == null || predictions.isEmpty()) {
            return Map.of();
        }
        Map<Long, ValueAssessment> assessments = new HashMap<>();
        for (Player player : players) {
            Double fairValue = predictions.get(player.getId());
            if (fairValue == null) {
                continue;
            }
            assessments.put(player.getId(),
                    new ValueAssessment(fairValue, signal(fairValue, player.getMarketValueEur())));
        }
        return Map.copyOf(assessments);
    }

    String signal(double fairValue, Long marketValue) {
        if (marketValue == null || marketValue <= 0) {
            return null;
        }
        double market = marketValue;
        if (fairValue > market * (1.0 + tolerance)) {
            return "UNDERVALUED";
        }
        if (fairValue < market * (1.0 - tolerance)) {
            return "OVERVALUED";
        }
        return "FAIR";
    }

    static PlayerValueFeatures toFeatures(Player player) {
        return new PlayerValueFeatures(
                player.getId(),
                PlayerService.age(player.getBirthDate()),
                player.getPosition(),
                player.getSubPosition(),
                player.getFoot(),
                player.getHeightCm(),
                effectiveLeague(player),
                player.getClub() == null ? null : player.getClub().getId(),
                player.getContractExpiration(),
                player.getMinutes(),
                player.getGoalsP90(),
                player.getAssistsP90(),
                player.getXgP90(),
                player.getProgPassesP90(),
                player.getProgCarriesP90(),
                player.getTacklesP90(),
                player.getInterceptionsP90(),
                player.getDribblesP90());
    }

    private static String effectiveLeague(Player player) {
        if (player.getLeague() != null && !player.getLeague().isBlank()) {
            return player.getLeague();
        }
        return player.getClub() == null ? null : player.getClub().getLeague();
    }
}
