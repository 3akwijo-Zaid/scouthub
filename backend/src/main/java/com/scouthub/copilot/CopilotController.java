package com.scouthub.copilot;

import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotQuestion;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Scout Copilot: answers questions from the indexed scouting reports (RAG). */
@RestController
@RequestMapping("/copilot")
@Tag(name = "Copilot", description = "Scout Copilot — réponses citées depuis les rapports de scouting")
public class CopilotController {

    private final RagService service;

    public CopilotController(RagService service) {
        this.service = service;
    }

    @PostMapping("/ask")
    @Operation(summary = "Poser une question au Copilot (contexte = rapports les plus proches)")
    public CopilotAnswer ask(@Valid @RequestBody CopilotQuestion question) {
        return service.ask(question.question());
    }
}
