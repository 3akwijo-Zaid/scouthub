package com.scouthub.observations.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.scouthub.observations.Verdict;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Request and response bodies of {@code /observations}. */
public final class ObservationDtos {

    private ObservationDtos() {
    }

    /** {@code playerId} is left out when the player is not in the base. {@code photo} is base64. */
    public record CreateObservation(
            @NotNull(message = "L'identifiant de l'observation est obligatoire.") UUID clientId,
            Long playerId,
            @NotBlank(message = "Le nom du joueur est obligatoire.") @Size(max = 150, message = "Le nom est trop long.") String playerName,
            @Size(max = 150, message = "Le nom du match est trop long.") String matchLabel,
            @NotNull(message = "La date est obligatoire.") OffsetDateTime seenAt,
            @Min(1) @Max(5) Integer technique,
            @Min(1) @Max(5) Integer vision,
            @Min(1) @Max(5) Integer physique,
            @Min(1) @Max(5) Integer mental,
            @Min(1) @Max(5) Integer speed,
            @NotNull(message = "Votre avis est obligatoire.") Verdict verdict,
            @Size(max = 5000, message = "La note ne doit pas dépasser 5 000 caractères.") String note,
            @Size(max = 600, message = "Trop de zones.") @Pattern(regexp = "(\\d{1,3},\\d{1,3}(;|$))*", message = "Zones illisibles.") String zones,
            @Size(max = 150, message = "Le lieu est trop long.") String place,
            @DecimalMin("-90") @DecimalMax("90") Double latitude,
            @DecimalMin("-180") @DecimalMax("180") Double longitude,
            @Size(max = 4_200_000, message = "La photo est trop lourde.") String photo) {
    }

    /** {@code average} is the mean of the marks given, null without any. {@code mine}: written by the reader. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Observation(
            long id, UUID clientId, Long playerId, String playerName, String matchLabel, OffsetDateTime seenAt,
            Integer technique, Integer vision, Integer physique, Integer mental, Integer speed, Double average,
            Verdict verdict, String note, String zones, String place, Double latitude, Double longitude,
            boolean hasPhoto, String author, boolean mine, OffsetDateTime createdAt) {
    }

    /**
     * The five marks of a player as everybody sees him. One vote per person: his latest mark on each point.
     * {@code others} leaves the reader out, so that he compares himself with the rest. Points nobody marked are absent.
     */
    public record PlayerMarks(long voters, Map<String, Double> others, Map<String, Double> mine) {
    }

    public record ObservationPage(List<Observation> content, long totalItems, int page, int pageSize) {
    }
}
