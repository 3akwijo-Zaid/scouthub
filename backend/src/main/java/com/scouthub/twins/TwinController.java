package com.scouthub.twins;

import com.scouthub.twins.dto.TwinDtos.ScoutedProfile;
import com.scouthub.twins.dto.TwinDtos.TwinResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Statistical twins: players whose per-90 profile matches a target, for any logged-in user.
 * Contract in docs/api/openapi.yaml ({@code /twins/players/{id}}, {@code /twins/search}).
 */
@RestController
@RequestMapping("/twins")
@Tag(name = "Twins", description = "Statistical Twin d'un joueur")
public class TwinController {

    private final TwinService service;

    public TwinController(TwinService service) {
        this.service = service;
    }

    @GetMapping("/players/{id}")
    @Operation(summary = "Statistical Twins d'un joueur de la base (ou remplaçants s'il quitte le club)")
    public TwinResponse forPlayer(@PathVariable("id") long id,
                                  @RequestParam(value = "position", required = false) String position,
                                  @RequestParam(value = "maxAge", required = false) Integer maxAge,
                                  @RequestParam(value = "maxValue", required = false) Long maxValue,
                                  @RequestParam(value = "league", required = false) String league,
                                  @RequestParam(value = "excludeOwnClub", defaultValue = "false") boolean excludeOwnClub,
                                  @RequestParam(value = "limit", required = false) Integer limit,
                                  @RequestParam(value = "metrics", required = false) List<String> metrics,
                                  @RequestParam(value = "unknownValue", defaultValue = "false") boolean unknownValue) {
        return service.forPlayer(id, new TwinService.Filters(position, maxAge, maxValue, league,
                excludeOwnClub, limit, metrics, unknownValue));
    }

    @PostMapping("/search")
    @Operation(summary = "Statistical Twins d'un joueur scouté absent de la base (statistiques saisies)")
    public TwinResponse forProfile(@Valid @RequestBody ScoutedProfile profile,
                                   @RequestParam(value = "position", required = false) String position,
                                   @RequestParam(value = "maxAge", required = false) Integer maxAge,
                                   @RequestParam(value = "maxValue", required = false) Long maxValue,
                                   @RequestParam(value = "league", required = false) String league,
                                   @RequestParam(value = "excludeOwnClub", defaultValue = "false") boolean excludeOwnClub,
                                   @RequestParam(value = "limit", required = false) Integer limit,
                                   @RequestParam(value = "metrics", required = false) List<String> metrics) {
        return service.forProfile(profile, new TwinService.Filters(position, maxAge, maxValue, league,
                excludeOwnClub, limit, metrics));
    }
}
