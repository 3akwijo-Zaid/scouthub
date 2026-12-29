package com.scouthub.twins;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * Finds who plays like a target, in two steps a scout can follow.
 * <ol>
 *   <li><b>His strengths.</b> The statistics where the target stands out in his role. A candidate must
 *       reach at least half of each: nobody who scores little is the twin of a goalscorer.</li>
 *   <li><b>The score.</b> It starts at 100. Each statistic takes points away according to the gap between
 *       the two players: 25 points for one standard deviation of the role, all statistics averaged. What
 *       matters in the role weighs more, and what makes the target special weighs more still. Another,
 *       neighbouring role costs {@value #NEAR_ROLE_COST} points.</li>
 * </ol>
 * Raw values are compared, not ranks: among strikers, 0.60 and 0.96 goals have almost the same rank
 * but do not win the same matches.
 */
public final class TwinEngine {

    static final double POINTS_PER_SPREAD = 25;
    /** Beyond this, two values are simply "completely different". */
    static final double MAX_SPREADS = 4;
    static final int NEAR_ROLE_COST = 5;
    static final int MAX_STRENGTHS = 3;
    /** Share of the target's own value a candidate must reach on each strength. */
    static final double STRENGTH_SHARE = 0.5;

    /** A candidate, his score, the points each statistic cost him and what his role cost him. */
    public record Scored(TwinCandidate candidate, double score, double[] lost, int roleCost) {
    }

    private TwinEngine() {
    }

    /** The chosen metrics that the target actually has a value for, in a stable order. */
    public static List<TwinMetric> usable(Double[] targetStats, Set<TwinMetric> metrics) {
        List<TwinMetric> used = new ArrayList<>();
        for (TwinMetric metric : TwinMetric.values()) {
            if (metrics.contains(metric) && targetStats[metric.ordinal()] != null) {
                used.add(metric);
            }
        }
        return used;
    }

    /** Where the target stands out (one standard deviation above his role), the most telling first. */
    public static List<TwinMetric> strengths(Double[] targetStats, List<TwinMetric> used, TwinScale scale) {
        return used.stream()
                .filter(m -> scale.weight(m) >= 1 && scale.above(m, targetStats[m.ordinal()]) >= 1)
                .sorted(Comparator.comparingDouble(
                        (TwinMetric m) -> scale.above(m, targetStats[m.ordinal()]) * scale.weight(m)).reversed())
                .limit(MAX_STRENGTHS)
                .toList();
    }

    /** True when the candidate has at least half of everything that makes the target special. */
    public static boolean shares(List<TwinMetric> strengths, Double[] targetStats, TwinCandidate candidate) {
        return strengths.stream()
                .allMatch(m -> candidate.stat(m) >= STRENGTH_SHARE * targetStats[m.ordinal()]);
    }

    /**
     * @param targetRole role of the target when it is known precisely; null = roles cost nothing
     * @param candidates players already filtered (role, age, budget, strengths...)
     */
    public static List<Scored> rank(Double[] targetStats, List<TwinMetric> used, TwinScale scale, TwinRole targetRole,
                                    List<TwinCandidate> candidates, int limit) {
        if (used.isEmpty()) {
            throw new IllegalArgumentException("Aucune statistique à comparer.");
        }
        double[] weights = new double[TwinMetric.values().length];
        double total = 0;
        for (TwinMetric m : used) {
            // up to 2.5 times the weight of the role on what makes the target special
            double special = Math.min(3, Math.max(0, scale.above(m, targetStats[m.ordinal()])));
            weights[m.ordinal()] = scale.weight(m) * (1 + special / 2);
            total += weights[m.ordinal()];
        }
        List<Scored> scored = new ArrayList<>(candidates.size());
        for (TwinCandidate candidate : candidates) {
            double[] lost = new double[weights.length];
            int roleCost = targetRole == null || TwinScale.roleOf(candidate) == targetRole ? 0 : NEAR_ROLE_COST;
            double score = 100 - roleCost;
            for (TwinMetric m : used) {
                double gap = Math.min(MAX_SPREADS, scale.gap(m, targetStats[m.ordinal()], candidate.stat(m)));
                lost[m.ordinal()] = weights[m.ordinal()] / total * gap * POINTS_PER_SPREAD;
                score -= lost[m.ordinal()];
            }
            scored.add(new Scored(candidate, Math.max(0, score), lost, roleCost));
        }
        scored.sort(Comparator.comparingDouble(Scored::score).reversed()
                .thenComparingLong(s -> s.candidate().id()));
        return scored.size() > limit ? List.copyOf(scored.subList(0, limit)) : List.copyOf(scored);
    }
}
