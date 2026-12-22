package com.scouthub.twins;

import java.util.Arrays;
import java.util.List;

/**
 * Percentile ranks of each per-90 metric over the reference pool (every outfield player
 * with complete stats). A value's percentile is the share of the pool below it, counting
 * ties as half ("mid-rank"), so 50 means typical and the same value always gets the same
 * percentile. Values outside the pool's range get 0 or 100.
 */
public final class PercentileTable {

    private final double[][] sorted = new double[TwinMetric.values().length][];

    public PercentileTable(List<TwinCandidate> pool) {
        if (pool.isEmpty()) {
            throw new IllegalArgumentException("Le pool de référence est vide.");
        }
        for (TwinMetric metric : TwinMetric.values()) {
            double[] values = new double[pool.size()];
            for (int i = 0; i < pool.size(); i++) {
                values[i] = pool.get(i).stat(metric);
            }
            Arrays.sort(values);
            sorted[metric.ordinal()] = values;
        }
    }

    public int size() {
        return sorted[0].length;
    }

    /** Percentile (0 to 100) of {@code value} for {@code metric}. */
    public double percentile(TwinMetric metric, double value) {
        double[] values = sorted[metric.ordinal()];
        int below = lowerBound(values, value);
        int upTo = upperBound(values, value);
        double rank = below + (upTo - below) / 2.0;
        return 100.0 * rank / values.length;
    }

    /** Percentiles of a full stats array (null entries stay null). */
    public Double[] percentiles(Double[] stats) {
        Double[] result = new Double[stats.length];
        for (TwinMetric metric : TwinMetric.values()) {
            Double value = stats[metric.ordinal()];
            result[metric.ordinal()] = value == null ? null : percentile(metric, value);
        }
        return result;
    }

    private static int lowerBound(double[] values, double value) {
        int lo = 0;
        int hi = values.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (values[mid] < value) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    }

    private static int upperBound(double[] values, double value) {
        int lo = 0;
        int hi = values.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (values[mid] <= value) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    }
}
