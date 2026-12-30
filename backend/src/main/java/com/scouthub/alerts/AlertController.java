package com.scouthub.alerts;

import com.scouthub.alerts.dto.AlertDtos.AlertPage;
import com.scouthub.alerts.dto.AlertDtos.ScanResult;
import com.scouthub.alerts.dto.AlertDtos.UnreadCount;
import com.scouthub.alerts.dto.AlertDtos.WatchItem;
import com.scouthub.alerts.dto.AlertDtos.WatchRequest;
import com.scouthub.alerts.dto.AlertDtos.WatchUpdateRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Watchlist and alerts of the logged-in user (any role). Each user only sees and changes his
 * own rows. Contract in docs/api/openapi.yaml ({@code /watchlist}, {@code /alerts}).
 */
@RestController
@Tag(name = "Watchlist & alertes", description = "Joueurs suivis et alertes de valeur ou de forme")
public class AlertController {

    private final AlertService service;
    private final AlertScanner scanner;

    public AlertController(AlertService service, AlertScanner scanner) {
        this.service = service;
        this.scanner = scanner;
    }

    @GetMapping("/watchlist")
    @Operation(summary = "Joueurs suivis, avec l'évolution depuis le début du suivi")
    public List<WatchItem> watchlist(Authentication auth) {
        return service.watchlist(auth.getName());
    }

    @PutMapping("/watchlist/{playerId}")
    @Operation(summary = "Suivre un joueur (ou changer le seuil d'alerte s'il est déjà suivi)")
    public ResponseEntity<Void> follow(@PathVariable("playerId") long playerId,
                                       @Valid @RequestBody(required = false) WatchRequest body,
                                       Authentication auth) {
        boolean created = service.follow(auth.getName(), playerId, body == null ? null : body.valueThresholdPct());
        return ResponseEntity.status(created ? HttpStatus.CREATED : HttpStatus.OK).build();
    }

    @PatchMapping("/watchlist/{playerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mettre à jour le suivi d'un joueur (statut, priorité, tags, note, seuil)")
    public void updateWatch(@PathVariable("playerId") long playerId,
                            @Valid @RequestBody WatchUpdateRequest body,
                            Authentication auth) {
        service.updateWatch(auth.getName(), playerId, body);
    }

    @DeleteMapping("/watchlist/{playerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Ne plus suivre un joueur")
    public void unfollow(@PathVariable("playerId") long playerId, Authentication auth) {
        service.unfollow(auth.getName(), playerId);
    }

    @GetMapping("/alerts")
    @Operation(summary = "Alertes de l'utilisateur, les plus récentes d'abord")
    public AlertPage alerts(@RequestParam(value = "unreadOnly", defaultValue = "false") boolean unreadOnly,
                            @RequestParam(value = "page", required = false) Integer page,
                            @RequestParam(value = "size", required = false) Integer size,
                            Authentication auth) {
        return service.alerts(auth.getName(), unreadOnly, page, size);
    }

    @GetMapping("/alerts/unread-count")
    @Operation(summary = "Nombre d'alertes non lues (badge)")
    public UnreadCount unreadCount(Authentication auth) {
        return new UnreadCount(service.unreadCount(auth.getName()));
    }

    @PostMapping("/alerts/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Marquer une alerte comme lue")
    public void markRead(@PathVariable("id") long id, Authentication auth) {
        service.markRead(auth.getName(), id);
    }

    @PostMapping("/alerts/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Marquer toutes les alertes comme lues")
    public void markAllRead(Authentication auth) {
        service.markAllRead(auth.getName());
    }

    @PostMapping("/alerts/scan")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Lancer le scan tout de suite (admin, par exemple après un import de joueurs)")
    public ScanResult scan() {
        return scanner.scanAndPublish();
    }
}
