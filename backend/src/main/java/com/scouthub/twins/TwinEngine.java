package com.scouthub.twins;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * Ranks candidates by how close their statistical profile is to a target.
 * <p>
 * Each metric is turned into a percentile over the reference pool, so a goal and a tackle
 * weigh the same and outliers don't dominate. The twin score is
 * {@code 100 - mean |target percentile - candidate percentile|} over the chosen metrics:
 * 100 means the two players sit at exactly the same rank on every metric, 80 means they are
 * 20 percentile points apart on average. The score is easy to explain metric by metric,
 * which is what the web card shows.
 */
public final class TwinEngine {

    /** A candidate with his score and percentiles, before it is turned into a DTO. */
    public record Scored(TwinCandidate candidate, double score, Double[] percentiles) {
    }

    private TwinEngine() {
    }

    /**
     * @param targetPercentiles target percentiles in {@link TwinMetric} order; null = unknown
     * @param metrics           metrics to compare on (only those known for the target count)
     * @param candidates        players already filtered (position, age, budget...)
     * @param table             percentiles of the reference pool
     * @param limit             number of twins to return
     */
    public static List<Scored> rank(Double[] targetPercentiles, Set<TwinMetric> metrics,
                                    List<TwinCandidate> candidates, PercentileTable table, int limit) {
        List<TwinMetric> used = usable(targetPercentiles, metrics);
        if (used.isEmpty()) {
            throw new IllegalArgumentException("Aucune statistique à comparer.");
        }
        List<Scored> scored = new ArrayList<>(candidates.size());
        for (TwinCandidate candidate : candidates) {
            Double[] percentiles = new Double[TwinMetric.values().length];
            double gapSum = 0;
            for (TwinMetric metric : TwinMetric.values()) {
                percentiles[metric.ordinal()] = table.percentile(metric, candidate.stat(metric));
            }
            for (TwinMetric metric : used) {
                gapSum += Math.abs(targetPercentiles[metric.ordinal()] - percentiles[metric.ordinal()]);
            }
            double score = 100.0 - gapSum / used.size();
            scored.add(new Scored(candidate, score, percentiles));
        }
        scored.sort(Comparator.comparingDouble(Scored::score).reversed()
                .thenComparingLong(s -> s.candidate().id()));
        return scored.size() > limit ? List.copyOf(scored.subList(0, limit)) : List.copyOf(scored);
    }

    /** The chosen metrics that the target actually has a value for, in a stable order. */
    public static List<TwinMetric> usable(Double[] targetPercentiles, Set<TwinMetric> metrics) {
        List<TwinMetric> used = new ArrayList<>();
        for (TwinMetric metric : TwinMetric.values()) {
            if (metrics.contains(metric) && targetPercentiles[metric.ordinal()] != null) {
                used.add(metric);
            }
        }
        return used;
    }
}
