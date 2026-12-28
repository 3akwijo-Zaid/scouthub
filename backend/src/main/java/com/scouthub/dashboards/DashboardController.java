package com.scouthub.dashboards;

import com.scouthub.dashboards.dto.DashboardDtos.ClubDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.LeagueDashboard;
import com.scouthub.dashboards.dto.DashboardDtos.LeaguesOverview;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * KPI endpoints of the club and league dashboards, for any logged-in user.
 * Contract in docs/api/openapi.yaml ({@code /dashboards/...}).
 */
@RestController
@RequestMapping("/dashboards")
@Tag(name = "Dashboards", description = "Indicateurs clubs et ligues")
public class DashboardController {

    private final DashboardService service;

    public DashboardController(DashboardService service) {
        this.service = service;
    }

    @GetMapping("/leagues")
    @Operation(summary = "Indicateurs des cinq ligues (effectifs, âge, valeur, contrats qui expirent)")
    public LeaguesOverview leagues(@RequestParam(value = "position", required = false) String position) {
        return service.leagues(position);
    }

    @GetMapping("/leagues/{code}")
    @Operation(summary = "Tableau de bord d'une ligue : clubs, répartition par poste et tops joueurs")
    public LeagueDashboard league(@PathVariable("code") String code,
                                  @RequestParam(value = "position", required = false) String position) {
        return service.league(code, position);
    }

    @GetMapping("/clubs/{id}")
    @Operation(summary = "Tableau de bord d'un club : indicateurs, postes, tranches d'âge et effectif")
    public ClubDashboard club(@PathVariable("id") long id) {
        return service.club(id);
    }
}
