package com.scouthub.copilot;

import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.ReportCreated;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;

/**
 * Scouting reports, indexed for the Scout Copilot. Any logged-in user can add one;
 * the author is taken from the JWT (never from the request body).
 */
@RestController
@RequestMapping("/reports")
@Tag(name = "Reports", description = "Rapports de scouting indexés pour le Scout Copilot")
public class ReportController {

    private final RagService service;

    public ReportController(RagService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Créer un rapport de scouting et l'indexer (chunks + embeddings Ollama)")
    public ResponseEntity<ReportCreated> create(@Valid @RequestBody CreateReportRequest request,
                                                Authentication authentication) {
        ReportCreated created = service.createReport(request, authentication == null ? null : authentication.getName());
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }
}
