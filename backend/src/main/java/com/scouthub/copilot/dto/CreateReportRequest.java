package com.scouthub.copilot.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of {@code POST /reports}: a scouting report, optionally attached to a player. */
public record CreateReportRequest(
        Long playerId,
        @NotBlank(message = "Le titre est obligatoire.")
        @Size(max = 200, message = "Le titre ne doit pas dépasser 200 caractères.")
        String title,
        @NotBlank(message = "Le contenu du rapport est obligatoire.")
        @Size(max = 50_000, message = "Le rapport ne doit pas dépasser 50 000 caractères.")
        String body) {
}
