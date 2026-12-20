package com.scouthub.copilot.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/** One cited chunk: {@code rank} matches the {@code [n]} marker in the answer. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CopilotSource(
        int rank,
        long reportId,
        String title,
        Long playerId,
        double score,
        String excerpt) {
}
