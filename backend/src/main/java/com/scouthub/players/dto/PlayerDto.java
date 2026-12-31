package com.scouthub.players.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDate;

/**
 * A player as returned by {@code GET /players} and {@code GET /players/{id}}.
 * Fields that are not known yet (fairValue / signal when the ML service is
 * disabled or has no prediction, or a missing club / birth date) are omitted
 * instead of being sent as null.
 * {@code statsSeason} says which season the per-90 stats and the minutes describe.
 * {@code estimatedValue} is FotMob's estimate, a different measure from {@code marketValue} (Transfermarkt).
 * Per-90 stats and physical fields are included for the radar / comparison UI.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PlayerDto(
        Long id,
        String name,
        String position,
        String club,
        String league,
        String nationality,
        Integer age,
        Long marketValue,
        Double fairValue,
        String signal,
        String subPosition,
        String foot,
        Integer heightCm,
        LocalDate birthDate,
        String countryOfBirth,
        Long clubId,
        LocalDate contractExpiration,
        Integer minutes,
        Double goalsP90,
        Double assistsP90,
        Double xgP90,
        Double progPassesP90,
        Double progCarriesP90,
        Double tacklesP90,
        Double interceptionsP90,
        Double dribblesP90,
        String statsSeason,
        Integer shirtNumber,
        Long estimatedValue) {

    /** Without the season of the figures. */
    public PlayerDto(Long id, String name, String position, String club, String league, String nationality, Integer age,
                     Long marketValue, Double fairValue, String signal, String subPosition, String foot, Integer heightCm,
                     LocalDate birthDate, String countryOfBirth, Long clubId, LocalDate contractExpiration, Integer minutes,
                     Double goalsP90, Double assistsP90, Double xgP90, Double progPassesP90, Double progCarriesP90,
                     Double tacklesP90, Double interceptionsP90, Double dribblesP90) {
        this(id, name, position, club, league, nationality, age, marketValue, fairValue, signal, subPosition, foot, heightCm,
                birthDate, countryOfBirth, clubId, contractExpiration, minutes, goalsP90, assistsP90, xgP90, progPassesP90,
                progCarriesP90, tacklesP90, interceptionsP90, dribblesP90, null, null, null);
    }
}
