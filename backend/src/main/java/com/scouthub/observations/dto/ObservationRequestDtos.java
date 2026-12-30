package com.scouthub.observations.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.scouthub.observations.RequestStatus;
import com.scouthub.observations.Verdict;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Request and response bodies of {@code /observation-requests}. */
public final class ObservationRequestDtos {

    private ObservationRequestDtos() {
    }

    public record CreateObservationRequest(
            @NotNull(message = "Le joueur est obligatoire.") Long playerId,
            @NotNull(message = "Choisissez un scout.") UUID scoutId,
            @Size(max = 150, message = "Le nom du match est trop long.") String matchLabel,
            LocalDate dueOn,
            @Size(max = 1000, message = "La question ne doit pas dépasser 1 000 caractères.") String question) {
    }

    public record DeclineRequest(@Size(max = 300, message = "Le motif ne doit pas dépasser 300 caractères.") String reason) {
    }

    /** {@code received}: the reader is the scout. {@code verdict} and {@code note} come from his observation. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ObservationRequest(
            long id, long playerId, String playerName, String playerRole, String club, String matchLabel, LocalDate dueOn,
            String question, RequestStatus status, String reason, Long observationId, Verdict verdict, String note,
            String requester, String scout, boolean received, OffsetDateTime createdAt, OffsetDateTime closedAt) {
    }

    /** A scout who can be sent, and how many players he already has to see. */
    public record AvailableScout(UUID id, String name, int open) {
    }
}
