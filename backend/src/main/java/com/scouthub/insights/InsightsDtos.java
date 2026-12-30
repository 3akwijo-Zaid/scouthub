package com.scouthub.insights;

import java.time.OffsetDateTime;
import java.util.List;

/** Payloads of /insights/freshness and /insights/quality (documented in docs/api/openapi.yaml). */
public final class InsightsDtos {

    private InsightsDtos() {
    }

    public record FreshnessItem(
            String key,
            String label,
            String description,
            long count,
            String detail,
            OffsetDateTime lastUpdated,
            String cadence) {
    }

    public record FreshnessReport(OffsetDateTime generatedAt, List<FreshnessItem> sources) {
    }

    public record QualityCheck(
            String key,
            String label,
            long covered,
            long total,
            double pct,
            String hint) {
    }

    public record QualityReport(
            OffsetDateTime generatedAt,
            int overallScore,
            long playerCount,
            long datasetCount,
            Double averageDatasetScore,
            List<QualityCheck> checks) {
    }
}
