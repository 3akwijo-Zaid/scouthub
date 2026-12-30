package com.scouthub.copilot;

import com.scouthub.copilot.dto.CreateReportRequest;
import com.scouthub.copilot.dto.PagedReports;
import com.scouthub.copilot.dto.ReportCreated;
import com.scouthub.copilot.dto.ReportDetail;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;

/**
 * Scouting reports, indexed for the Scout Copilot. Any logged-in user can add, list and read
 * reports; the author is taken from the JWT (never from the request body).
 */
@RestController
@RequestMapping("/reports")
@Tag(name = "Reports", description = "Rapports de scouting indexés pour le Scout Copilot")
public class ReportController {

    private final RagService service;

    public ReportController(RagService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Lister les rapports de scouting (du plus récent au plus ancien, filtres playerId et q)")
    public PagedReports list(@RequestParam(value = "playerId", required = false) Long playerId,
                             @RequestParam(value = "q", required = false) String q,
                             @RequestParam(value = "page", defaultValue = "0") int page,
                             @RequestParam(value = "size", defaultValue = "20") int size) {
        return service.listReports(playerId, q, page, size);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Lire un rapport de scouting complet")
    public ReportDetail get(@PathVariable("id") long id) {
        return service.getReport(id);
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

    @PutMapping("/{id}")
    @Operation(summary = "Modifier un rapport de son auteur (admin autorisé) et le ré-indexer")
    public ReportCreated update(@PathVariable("id") long id, @Valid @RequestBody CreateReportRequest request,
                                Authentication authentication) {
        return service.updateReport(id, request, authentication == null ? null : authentication.getName(),
                isAdmin(authentication));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer un rapport de son auteur (admin autorisé)")
    public void delete(@PathVariable("id") long id, Authentication authentication) {
        service.deleteReport(id, authentication == null ? null : authentication.getName(),
                isAdmin(authentication));
    }

    private static boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
