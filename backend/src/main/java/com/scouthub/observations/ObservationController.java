package com.scouthub.observations;

import com.scouthub.observations.ObservationRepository.Photo;
import com.scouthub.observations.dto.ObservationDtos.CreateObservation;
import com.scouthub.observations.dto.ObservationDtos.Observation;
import com.scouthub.observations.dto.ObservationDtos.ObservationPage;
import com.scouthub.observations.dto.ObservationDtos.PlayerMarks;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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

import java.time.Duration;

/** Observations written at the ground with the mobile app. Contract in docs/api/openapi.yaml. */
@RestController
@RequestMapping("/observations")
@Tag(name = "Observations", description = "Ce que les scouts ont vu au stade")
public class ObservationController {

    private final ObservationService service;

    public ObservationController(ObservationService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Envoyer une observation (renvoyer la même ne crée pas de doublon)")
    public ResponseEntity<Observation> create(@Valid @RequestBody CreateObservation request, Authentication auth) {
        ObservationService.Saved saved = service.create(request, auth.getName());
        return ResponseEntity.status(saved.created() ? HttpStatus.CREATED : HttpStatus.OK).body(saved.observation());
    }

    @GetMapping
    @Operation(summary = "Observations, les plus récentes d'abord")
    public ObservationPage list(@RequestParam(value = "playerId", required = false) Long playerId,
                                @RequestParam(value = "mine", defaultValue = "false") boolean mine,
                                @RequestParam(value = "page", defaultValue = "0") int page,
                                @RequestParam(value = "size", defaultValue = "20") int size,
                                Authentication auth) {
        return service.list(auth.getName(), playerId, mine, page, size);
    }

    @GetMapping("/marks")
    @Operation(summary = "Les cinq notes d'un joueur : la moyenne des autres et les miennes")
    public PlayerMarks marks(@RequestParam("playerId") long playerId, Authentication auth) {
        return service.marks(auth.getName(), playerId);
    }

    @GetMapping("/{id}/photo")
    @Operation(summary = "Photo d'une observation")
    public ResponseEntity<byte[]> photo(@PathVariable("id") long id) {
        Photo photo = service.photo(id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(photo.type()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate()).body(photo.bytes());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer une de ses observations")
    public void delete(@PathVariable("id") long id, Authentication auth) {
        service.delete(id, auth.getName());
    }
}
