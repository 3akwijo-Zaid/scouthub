package com.scouthub.twins.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Request and response bodies of the statistical twin endpoints ({@code /twins}). */
public final class TwinDtos {

    private TwinDtos() {
    }

    /** Identity shown on a twin card. Unknown fields are omitted. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record TwinPlayer(
            Long id,
            String name,
            String position,
            String subPosition,
            String club,
            Long clubId,
            String league,
            Integer age,
            Long marketValue,
            Integer minutes) {
    }

    /** One metric of the target: raw per-90 value and its percentile among the players of his role. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record MetricValue(String key, String label, Double value, Double percentile) {
    }

    /**
     * One metric of a twin compared with the target. Percentiles are among the players of the target's
     * role; {@code lost} is what the gap costs, in points of the score.
     */
    public record MetricGap(
            String key,
            String label,
            double targetValue,
            double twinValue,
            double targetPercentile,
            double twinPercentile,
            double lost) {
    }

    /**
     * A twin. {@code score} is 0 to 100: 100 minus the points lost on each metric and {@code roleCost},
     * the points lost because he plays in a neighbouring role.
     * {@code valueRatio} is the twin's market value divided by the target's, when both are known.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record TwinMatch(TwinPlayer player, double score, int roleCost, Double valueRatio,
                            List<MetricGap> breakdown) {
    }

    /**
     * {@code strengths} are the metrics (keys) where the target stands out in his role; a player who does
     * not reach half of each is {@code setAside}. {@code candidates} counts everyone who passes the filters,
     * those set aside included. {@code peers} names the role the percentiles refer to.
     */
    public record TwinResponse(
            TwinPlayer target,
            List<MetricValue> targetProfile,
            List<String> comparedOn,
            List<String> strengths,
            String peers,
            int poolSize,
            int candidates,
            int setAside,
            List<TwinMatch> twins) {
    }

    /**
     * A scouted player who is not in the base (lower league, academy...): per-90 values typed
     * by the scout. At least three values are needed; missing ones are simply not compared.
     */
    public record ScoutedProfile(
            @Size(max = 150) String name,
            @Size(max = 30) String position,
            @Size(max = 150) String club,
            @DecimalMin("0") @DecimalMax("30") Double goalsP90,
            @DecimalMin("0") @DecimalMax("30") Double assistsP90,
            @DecimalMin("0") @DecimalMax("30") Double xgP90,
            @DecimalMin("0") @DecimalMax("30") Double progPassesP90,
            @DecimalMin("0") @DecimalMax("30") Double progCarriesP90,
            @DecimalMin("0") @DecimalMax("30") Double tacklesP90,
            @DecimalMin("0") @DecimalMax("30") Double interceptionsP90,
            @DecimalMin("0") @DecimalMax("30") Double dribblesP90) {

        /** Values in {@code TwinMetric} order. */
        public Double[] stats() {
            return new Double[]{goalsP90, assistsP90, xgP90, progPassesP90, progCarriesP90,
                    tacklesP90, interceptionsP90, dribblesP90};
        }
    }
}
