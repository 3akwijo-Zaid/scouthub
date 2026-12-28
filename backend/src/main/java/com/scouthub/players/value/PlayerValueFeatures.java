package com.scouthub.players.value;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;

/**
 * Features sent to the ML service's {@code POST /value/predict} endpoint.
 * Field names follow the internal contract in {@code docs/api/ml-service.yaml}
 * (snake_case, aligned with the ML notebook columns and the database schema).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PlayerValueFeatures(
        @JsonProperty("player_id") long playerId,
        @JsonProperty("age") Integer age,
        @JsonProperty("position") String position,
        @JsonProperty("sub_position") String subPosition,
        @JsonProperty("foot") String foot,
        @JsonProperty("height_cm") Integer heightCm,
        @JsonProperty("league") String league,
        @JsonProperty("club_id") Long clubId,
        @JsonProperty("contract_expiration") @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        LocalDate contractExpiration,
        @JsonProperty("minutes") Integer minutes,
        @JsonProperty("goals_p90") Double goalsP90,
        @JsonProperty("assists_p90") Double assistsP90,
        @JsonProperty("xg_p90") Double xgP90,
        @JsonProperty("prog_passes_p90") Double progPassesP90,
        @JsonProperty("prog_carries_p90") Double progCarriesP90,
        @JsonProperty("tackles_p90") Double tacklesP90,
        @JsonProperty("interceptions_p90") Double interceptionsP90,
        @JsonProperty("dribbles_p90") Double dribblesP90) {
}
