package com.scouthub.copilot.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.OffsetDateTime;

/** Full report returned by {@code GET /reports/{id}}. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReportDetail(
        long id,
        String title,
        String body,
        Long playerId,
        int chunks,
        OffsetDateTime createdAt,
        String authorEmail,
        OffsetDateTime updatedAt) {

    public ReportDetail(long id, String title, String body, Long playerId, int chunks, OffsetDateTime createdAt) {
        this(id, title, body, playerId, chunks, createdAt, null, null);
    }
}
