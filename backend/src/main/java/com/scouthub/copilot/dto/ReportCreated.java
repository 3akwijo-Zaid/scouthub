package com.scouthub.copilot.dto;

/** Response of {@code POST /reports}: the stored report and how many chunks were indexed. */
public record ReportCreated(long id, String title, Long playerId, int chunks) {
}
