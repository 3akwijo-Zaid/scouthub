package com.scouthub.alerts.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.scouthub.alerts.AlertKind;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/** Request and response bodies of /watchlist and /alerts. Unknown values are omitted. */
public final class AlertDtos {

    private AlertDtos() {
    }

    /** Body of PUT /watchlist/{playerId}; empty body = default threshold (10 %). */
    public record WatchRequest(@Min(1) @Max(100) Integer valueThresholdPct) {
    }

    /** Body of PATCH /watchlist/{playerId}: only the fields present are changed. */
    public record WatchUpdateRequest(
            @Min(1) @Max(100) Integer valueThresholdPct,
            String status,
            String priority,
            @Size(max = 8, message = "8 tags au maximum.")
            List<@Size(max = 30, message = "Un tag ne doit pas dépasser 30 caractères.") String> tags,
            @Size(max = 2000, message = "La note ne doit pas dépasser 2 000 caractères.") String note) {
    }

    /** A followed player, with what changed since the user started following him. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record WatchItem(
            long playerId,
            String name,
            String position,
            String club,
            String league,
            Integer age,
            Long marketValue,
            Long followedValue,
            Double valueChangePct,
            Double form,
            Double followedForm,
            int valueThresholdPct,
            OffsetDateTime followedAt,
            LocalDate contractExpiration,
            String status,
            String priority,
            List<String> tags,
            String note,
            OffsetDateTime statusChangedAt) {

        /** Kept so older callers/tests can build an item without the pipeline fields. */
        public WatchItem(long playerId, String name, String position, String club, Integer age, Long marketValue,
                         Long followedValue, Double valueChangePct, Double form, Double followedForm,
                         int valueThresholdPct, OffsetDateTime followedAt) {
            this(playerId, name, position, club, null, age, marketValue, followedValue, valueChangePct, form,
                    followedForm, valueThresholdPct, followedAt, null, "TO_WATCH", "MEDIUM", List.of(), null,
                    followedAt);
        }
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
