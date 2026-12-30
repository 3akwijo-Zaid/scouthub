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
 * The model is often wrong by a third, so its estimate is read as a range, from {@code fairValue / margin}
 * to {@code fairValue * margin}. Only a market value outside that range says something:
 * {@code UNDERVALUED} below it, {@code OVERVALUED} above it, {@code FAIR} inside.
 */
@Service
public class FairValueService {

    static final double DEFAULT_MARGIN = 2.0;

    private final FairValueClient client;
    private final boolean enabled;
    private final double margin;

    public FairValueService(FairValueClient client,
                            @Value("${ml.value-enabled:true}") boolean enabled,
                            @Value("${scouthub.value.margin:2.0}") double margin) {
        this.client = client;
        this.enabled = enabled;
        this.margin = Double.isFinite(margin) && margin >= 1 ? margin : DEFAULT_MARGIN;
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
        if (market < fairValue / margin) {
            return "UNDERVALUED";
        }
        if (market > fairValue * margin) {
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
