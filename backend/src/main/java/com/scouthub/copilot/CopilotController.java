package com.scouthub.copilot;

import com.scouthub.copilot.dto.CopilotAnswer;
import com.scouthub.copilot.dto.CopilotQuestion;
import com.scouthub.copilot.dto.ProviderChoice;
import com.scouthub.copilot.dto.ProviderStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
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
    private final SwitchableChatClient chat;

    public CopilotController(RagService service, SwitchableChatClient chat) {
        this.service = service;
        this.chat = chat;
    }

    @PostMapping("/ask")
    @Operation(summary = "Poser une question au Copilot (contexte = rapports les plus proches)")
    public CopilotAnswer ask(@Valid @RequestBody CopilotQuestion question) {
        return service.ask(question.question());
    }

    @GetMapping("/provider")
    @Operation(summary = "Fournisseur de chat actuel et disponibilité de Groq")
    public ProviderStatus provider() {
        return new ProviderStatus(chat.provider(), chat.groqAvailable());
    }

    @PostMapping("/provider")
    @Operation(summary = "Basculer le fournisseur de chat (ollama ou groq) jusqu'au prochain redémarrage")
    public ProviderStatus chooseProvider(@Valid @RequestBody ProviderChoice choice) {
        chat.setProvider(choice.provider());
        return provider();
    }
}
