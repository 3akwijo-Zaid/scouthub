package com.scouthub.copilot.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.OffsetDateTime;

/** One report in the paginated {@code GET /reports} list (without its full body). */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReportSummary(
        long id,
        String title,
        Long playerId,
        int chunks,
        OffsetDateTime createdAt,
        String authorEmail,
        OffsetDateTime updatedAt) {

    public ReportSummary(long id, String title, Long playerId, int chunks, OffsetDateTime createdAt) {
        this(id, title, playerId, chunks, createdAt, null, null);
    }
}
