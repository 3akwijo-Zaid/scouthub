package com.scouthub.twins;

import java.util.List;

/**
 * What "a lot" and "a little" mean for a role: the average of each statistic among the players of
 * that role, how much they differ from each other (standard deviation), and their ranks.
 * Ten full matches are needed to count: a few good minutes would look like a great season.
 */
public final class TwinScale {

    static final int MIN_MINUTES = 900;
    /** Under this number, the role says nothing: everyone is used instead. */
    static final int MIN_PEERS = 5;

    private final TwinRole role;
    private final PercentileTable ranks;
    private final double[] mean = new double[TwinMetric.values().length];
    private final double[] spread = new double[TwinMetric.values().length];

    private TwinScale(TwinRole role, List<TwinCandidate> players) {
        this.role = role;
        this.ranks = new PercentileTable(players);
        for (TwinMetric m : TwinMetric.values()) {
            double average = players.stream().mapToDouble(p -> p.stat(m)).average().orElse(0);
            double variance = players.stream().mapToDouble(p -> Math.pow(p.stat(m) - average, 2)).average().orElse(0);
            mean[m.ordinal()] = average;
            spread[m.ordinal()] = Math.sqrt(variance);
        }
    }

    /** @param role null when the target's position is unknown: he is then measured against everyone */
    public static TwinScale of(TwinRole role, List<TwinCandidate> pool) {
        List<TwinCandidate> peers = pool.stream()
                .filter(p -> role != null && enoughMinutes(p) && roleOf(p) == role).toList();
        return peers.size() >= MIN_PEERS ? new TwinScale(role, peers) : new TwinScale(null, pool);
    }

    static boolean enoughMinutes(TwinCandidate p) {
        return p.minutes() != null && p.minutes() >= MIN_MINUTES;
    }

    static TwinRole roleOf(TwinCandidate p) {
        TwinRole role = TwinRole.of(p.subPosition());
        return role != null ? role : TwinRole.ofLine(p.position());
    }

    /** Who the ranks refer to, e.g. "avants-centres". */
    public String peers() {
        return role == null ? "joueurs de champ" : role.label();
    }

    public double weight(TwinMetric metric) {
        return role == null ? 1 : role.weight(metric);
    }

    public PercentileTable ranks() {
        return ranks;
    }

    /** How far above (or below) the average of the role a value is, in standard deviations. */
    public double above(TwinMetric metric, double value) {
        double s = spread[metric.ordinal()];
        return s == 0 ? 0 : (value - mean[metric.ordinal()]) / s;
    }

    /** Distance between two values, in standard deviations of the role. */
    public double gap(TwinMetric metric, double a, double b) {
        double s = spread[metric.ordinal()];
        if (s == 0) {
            return a == b ? 0 : Double.MAX_VALUE;
        }
        return Math.abs(a - b) / s;
    }
}
