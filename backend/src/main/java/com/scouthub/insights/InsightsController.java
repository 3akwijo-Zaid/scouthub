package com.scouthub.insights;

import com.scouthub.insights.InsightsDtos.FreshnessReport;
import com.scouthub.insights.InsightsDtos.QualityReport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Data provenance: how fresh and how complete is what the app shows. */
@RestController
@RequestMapping("/insights")
@Tag(name = "Insights", description = "Fraîcheur et qualité des données")
public class InsightsController {

    private final InsightsService service;

    public InsightsController(InsightsService service) {
        this.service = service;
    }

    @GetMapping("/freshness")
    @Operation(summary = "Date de dernière mise à jour de chaque source de données")
    public FreshnessReport freshness() {
        return service.freshness();
    }

    @GetMapping("/quality")
    @Operation(summary = "Taux de couverture des champs clés et score global")
    public QualityReport quality() {
        return service.quality();
    }
}
