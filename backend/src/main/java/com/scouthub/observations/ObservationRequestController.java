package com.scouthub.observations;

import com.scouthub.observations.dto.ObservationRequestDtos.AvailableScout;
import com.scouthub.observations.dto.ObservationRequestDtos.CreateObservationRequest;
import com.scouthub.observations.dto.ObservationRequestDtos.DeclineRequest;
import com.scouthub.observations.dto.ObservationRequestDtos.ObservationRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** A recruiter sends a scout to see a player. Contract in docs/api/openapi.yaml; the web mirrors the roles in features/requests. */
@RestController
@RequestMapping("/observation-requests")
@Tag(name = "Observation requests", description = "Demandes d'observation d'un recruteur à un scout")
public class ObservationRequestController {

    private final ObservationRequestService service;

    public ObservationRequestController(ObservationRequestService service) {
        this.service = service;
    }

    @GetMapping("/scouts")
    @PreAuthorize("hasAnyRole('RECRUITER', 'ADMIN')")
    @Operation(summary = "Scouts que l'on peut envoyer, les moins occupés d'abord")
    public List<AvailableScout> scouts() {
        return service.scouts();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('RECRUITER', 'ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Demander à un scout d'aller voir un joueur")
    public ObservationRequest create(@Valid @RequestBody CreateObservationRequest request, Authentication auth) {
        return service.create(request, auth.getName());
    }

    @GetMapping
    @Operation(summary = "Demandes reçues et envoyées par l'utilisateur, celles à faire d'abord")
    public List<ObservationRequest> list(@RequestParam(value = "playerId", required = false) Long playerId, Authentication auth) {
        return service.list(auth.getName(), playerId);
    }

    @PostMapping("/{id}/decline")
    @Operation(summary = "Refuser une demande reçue")
    public ObservationRequest decline(@PathVariable("id") long id, @Valid @RequestBody DeclineRequest request, Authentication auth) {
        return service.decline(id, request.reason(), auth.getName());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Annuler une demande envoyée, tant qu'elle n'a pas de réponse")
    public void delete(@PathVariable("id") long id, Authentication auth) {
        service.delete(id, auth.getName());
    }
}
