package com.scouthub.players.dto;

import java.util.List;

/** One page of players, as defined by the {@code PagedPlayers} schema in docs/api/openapi.yaml. */
public record PagedPlayers(
        List<PlayerDto> content,
        long totalItems,
        int page,
        int pageSize) {
}
