package com.scouthub.copilot.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of {@code POST /copilot/provider}: "ollama" or "groq". */
public record ProviderChoice(
        @NotBlank(message = "Le fournisseur est obligatoire.")
        @Size(max = 20, message = "Le fournisseur ne doit pas dépasser 20 caractères.")
        String provider) {
}
