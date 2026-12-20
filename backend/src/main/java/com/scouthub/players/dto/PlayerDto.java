package com.scouthub.players.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * A player as returned by {@code GET /players} and {@code GET /players/{id}}.
 * Fields that are not known yet (fairValue, signal before the model is trained,
 * or a missing club / birth date) are omitted instead of being sent as null.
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
        String signal) {
}
