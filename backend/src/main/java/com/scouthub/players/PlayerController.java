package com.scouthub.players;

import com.scouthub.players.dto.PagedPlayers;
import com.scouthub.players.dto.PlayerDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Player search and detail (CdC §5.4), for any logged-in user.
 * The contract lives in docs/api/openapi.yaml ({@code /players}, {@code /players/{id}}).
 */
@RestController
@RequestMapping("/players")
@Tag(name = "Players", description = "Recherche et fiche joueur")
public class PlayerController {

    private final PlayerService service;

    public PlayerController(PlayerService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Rechercher des joueurs (nom, poste, ligue, club) avec tri et pagination")
    public PagedPlayers search(@RequestParam(value = "q", required = false) String query,
                               @RequestParam(value = "position", required = false) String position,
                               @RequestParam(value = "league", required = false) String league,
                               @RequestParam(value = "clubId", required = false) Long clubId,
                               @RequestParam(value = "page", defaultValue = "0") int page,
                               @RequestParam(value = "size", defaultValue = "20") int size,
                               @RequestParam(value = "sort", defaultValue = "name") String sort,
                               @RequestParam(value = "direction", defaultValue = "asc") String direction) {
        return service.search(query, position, league, clubId, page, size, sort, direction);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Fiche d'un joueur (id Transfermarkt) avec statistiques par 90 minutes")
    public PlayerDto get(@PathVariable("id") long id) {
        return service.get(id);
    }
}
