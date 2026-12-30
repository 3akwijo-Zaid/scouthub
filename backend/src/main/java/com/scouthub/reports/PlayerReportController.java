package com.scouthub.reports;

import com.scouthub.players.PlayerService;
import com.scouthub.players.dto.PlayerDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * The LaTeX player report. Any logged-in user can download it; observations are the reader's
 * own view of the ground notes, exactly like the web page.
 */
@RestController
@RequestMapping("/reports/players")
@Tag(name = "Reports", description = "Rapport joueur en PDF, composé puis compilé en LaTeX")
public class PlayerReportController {

    private final PlayerReportService service;
    private final PlayerService players;

    public PlayerReportController(PlayerReportService service, PlayerService players) {
        this.service = service;
        this.players = players;
    }

    @GetMapping(value = "/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    @Operation(summary = "Rapport joueur de trois pages en PDF (fiche, parcours, terrain), généré en LaTeX")
    public ResponseEntity<byte[]> pdf(@PathVariable("id") long id, Authentication authentication) {
        PlayerDto player = players.get(id); // also answers 404 with the usual problem detail
        String email = authentication == null ? null : authentication.getName();
        byte[] pdf = service.playerPdf(id, email);
        String file = service.fileName(player, LocalDate.now(ZoneOffset.UTC));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file + "\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
