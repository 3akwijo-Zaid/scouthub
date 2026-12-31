package com.scouthub.copilot.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of {@code POST /copilot/ask}. */
public record CopilotQuestion(
        @NotBlank(message = "La question est obligatoire.")
        @Size(max = 2000, message = "La question ne doit pas dépasser 2 000 caractères.")
        String question,
        /** Optional: the player whose stats should be included in the LLM context. */
        Long playerId) {
    public CopilotQuestion(String question) {
        this(question, null);
    }
}
