package com.scouthub.talents;

import com.scouthub.talents.dto.TalentDtos.PlayerSeasons;
import com.scouthub.talents.dto.TalentDtos.SeasonList;
import com.scouthub.talents.dto.TalentDtos.TalentPage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Young players to watch and season figures. Contract in docs/api/openapi.yaml ({@code /talents}). */
@RestController
@Tag(name = "One to watch", description = "Jeunes joueurs à suivre et chiffres de la saison")
public class TalentController {

    private final TalentService service;

    public TalentController(TalentService service) {
        this.service = service;
    }

    @GetMapping("/talents")
    @Operation(summary = "Jeunes joueurs de la saison, du plus au moins prometteur")
    public TalentPage talents(@RequestParam(value = "minAge", defaultValue = "0") int minAge,
                              @RequestParam(value = "maxAge", defaultValue = "18") int maxAge,
                              @RequestParam(value = "minMinutes", defaultValue = "180") int minMinutes,
                              @RequestParam(value = "position", required = false) String position,
                              @RequestParam(value = "league", required = false) String league,
                              @RequestParam(value = "limit", defaultValue = "30") int limit) {
        return service.talents(minAge, maxAge, minMinutes, position, league, limit);
    }

    @GetMapping("/seasons")
    @Operation(summary = "Saisons présentes dans la base")
    public SeasonList seasons() {
        return service.seasonList();
    }

    @GetMapping("/players/{id}/seasons")
    @Operation(summary = "Chiffres d'un joueur, saison par saison")
    public PlayerSeasons seasons(@PathVariable("id") long id) {
        return service.seasons(id);
    }
}
