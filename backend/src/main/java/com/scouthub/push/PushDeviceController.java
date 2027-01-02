package com.scouthub.push;

import com.scouthub.alerts.AlertRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Registers the phone that should receive the alerts of the logged-in user. */
@RestController
@Tag(name = "Notifications push", description = "Jetons FCM des téléphones de l'utilisateur")
public class PushDeviceController {

    private final PushDeviceRepository devices;
    private final AlertRepository alerts;

    public PushDeviceController(PushDeviceRepository devices, AlertRepository alerts) {
        this.devices = devices;
        this.alerts = alerts;
    }

    @PutMapping("/push/devices")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Enregistrer le téléphone courant pour recevoir les alertes en push")
    public void register(@Valid @RequestBody DeviceRequest body, Authentication auth) {
        UUID user = user(auth);
        devices.upsert(user, body.token().trim(), body.platform());
    }

    @DeleteMapping("/push/devices/{token}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Ne plus envoyer d'alertes push à ce téléphone")
    public void unregister(@PathVariable("token") String token, Authentication auth) {
        alerts.userId(auth.getName()).ifPresent(user -> devices.delete(user, token));
    }

    private UUID user(Authentication auth) {
        return alerts.userId(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Utilisateur introuvable."));
    }

    public record DeviceRequest(
            @NotBlank(message = "Le jeton push est obligatoire.")
            @Size(max = 4096, message = "Le jeton push est trop long.")
            String token,
            @NotBlank(message = "La plateforme est obligatoire.")
            @Pattern(regexp = "android|ios", message = "Plateforme attendue : android ou ios.")
            String platform) {
    }
}
