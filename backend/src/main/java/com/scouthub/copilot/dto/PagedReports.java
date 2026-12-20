package com.scouthub.copilot.dto;

import java.util.List;

/** Page of reports returned by {@code GET /reports}; ship the same shape as {@code PagedPlayers}. */
public record PagedReports(
        List<ReportSummary> content,
        long totalItems,
        int page,
        int pageSize) {
}
