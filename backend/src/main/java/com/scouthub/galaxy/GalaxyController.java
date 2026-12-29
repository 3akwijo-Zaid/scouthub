package com.scouthub.galaxy;

import com.scouthub.galaxy.dto.GalaxyDtos.GalaxyResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Player Galaxy: the interactive similarity map computed by UMAP + HDBSCAN, for any logged-in user.
 * Contract in docs/api/openapi.yaml ({@code GET /galaxy}).
 */
@RestController
@RequestMapping("/galaxy")
@Tag(name = "Galaxy", description = "Carte interactive des profils de jeu (UMAP + HDBSCAN)")
public class GalaxyController {

    private final GalaxyService service;

    public GalaxyController(GalaxyService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Projection 2D et groupes de densité des joueurs de champ (similarité, pas un classement)")
    public GalaxyResponse projection() {
        return service.projection();
    }
}
