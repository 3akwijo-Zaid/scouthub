package com.scouthub.twins;

import java.time.LocalDate;

/**
 * An outfield player of the reference pool: identity fields for the result card and his
 * eight per-90 values, in {@link TwinMetric} order (never null inside the pool).
 */
public record TwinCandidate(
        long id,
        String name,
        String position,
        String subPosition,
        String club,
        Long clubId,
        String league,
        LocalDate birthDate,
        Long marketValue,
        Integer minutes,
        double[] stats) {

    public double stat(TwinMetric metric) {
        return stats[metric.ordinal()];
    }
}
