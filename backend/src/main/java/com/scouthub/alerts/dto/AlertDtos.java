package com.scouthub.alerts.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.scouthub.alerts.AlertKind;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.time.OffsetDateTime;
import java.util.List;

/** Request and response bodies of /watchlist and /alerts. Unknown values are omitted. */
public final class AlertDtos {

    private AlertDtos() {
    }

    /** Body of PUT /watchlist/{playerId}; empty body = default threshold (10 %). */
    public record WatchRequest(@Min(1) @Max(100) Integer valueThresholdPct) {
    }

    /** A followed player, with what changed since the user started following him. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record WatchItem(
            long playerId,
            String name,
            String position,
            String club,
            Integer age,
            Long marketValue,
            Long followedValue,
            Double valueChangePct,
            Double form,
            Double followedForm,
            int valueThresholdPct,
            OffsetDateTime followedAt) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AlertItem(
            long id,
            long playerId,
            String playerName,
            String club,
            AlertKind kind,
            String message,
            Double oldValue,
            Double newValue,
            Double changePct,
            OffsetDateTime createdAt,
            boolean read) {
    }

    public record AlertPage(List<AlertItem> content, long totalItems, int page, int pageSize, long unread) {
    }

    public record UnreadCount(long unread) {
    }

    /** Result of one scan: followed rows checked, rows whose numbers changed, alerts created, alerts sent to Redis. */
    public record ScanResult(int checked, int changed, int alertsCreated, int published) {
    }
}
