package com.scouthub.common.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.DistributionSummary;
import io.micrometer.core.instrument.Metrics;
import io.micrometer.core.instrument.Timer;

import java.util.function.Supplier;

/**
 * Business metrics exposed on /api/actuator/prometheus, next to the JVM and HTTP metrics.
 * <p>
 * Meters are registered on Micrometer's global registry, which Spring Boot links to its
 * Prometheus registry ({@code management.metrics.use-global-registry}, true by default). In unit
 * tests nothing is linked, so recording is a no-op and services keep their constructors.
 * <p>
 * Names below become, in Prometheus: {@code scouthub_datasets_imports_total{result}},
 * {@code scouthub_datasets_import_rows}, {@code scouthub_datasets_quality_total{grade}},
 * {@code scouthub_twins_searches_total{mode,outcome}}, {@code scouthub_twins_search_seconds}.
 * The alert rules in infra/prometheus/rules use them.
 */
public final class ScoutHubMetrics {

    private ScoutHubMetrics() {
    }

    // ── datasets ─────────────────────────────────────────────────────────

    public static void datasetImported(int rows, String grade) {
        Counter.builder("scouthub.datasets.imports")
                .description("CSV imports, by result")
                .tag("result", "success")
                .register(Metrics.globalRegistry).increment();
        DistributionSummary.builder("scouthub.datasets.import.rows")
                .description("Rows per imported dataset")
                .baseUnit("rows")
                .register(Metrics.globalRegistry).record(rows);
        Counter.builder("scouthub.datasets.quality")
                .description("Imported datasets, by quality grade")
                .tag("grade", grade == null ? "unknown" : grade)
                .register(Metrics.globalRegistry).increment();
    }

    public static void datasetRejected() {
        Counter.builder("scouthub.datasets.imports")
                .description("CSV imports, by result")
                .tag("result", "rejected")
                .register(Metrics.globalRegistry).increment();
    }

    // ── statistical twins ────────────────────────────────────────────────

    /**
     * Times a twin search and counts it by mode ({@code player} or {@code scouted}) and outcome
     * ({@code ok}, {@code unavailable} for goalkeepers or missing stats, {@code invalid}, {@code error}).
     */
    public static <T> T twinSearch(String mode, Supplier<T> search) {
        Timer.Sample sample = Timer.start(Metrics.globalRegistry);
        String outcome = "error";
        try {
            T result = search.get();
            outcome = "ok";
            return result;
        } catch (RuntimeException e) {
            outcome = outcomeOf(e);
            throw e;
        } finally {
            sample.stop(Timer.builder("scouthub.twins.search")
                    .description("Statistical twin search duration")
                    .tag("mode", mode)
                    .register(Metrics.globalRegistry));
            Counter.builder("scouthub.twins.searches")
                    .description("Statistical twin searches, by mode and outcome")
                    .tag("mode", mode)
                    .tag("outcome", outcome)
                    .register(Metrics.globalRegistry).increment();
        }
    }

    private static String outcomeOf(RuntimeException e) {
        String name = e.getClass().getSimpleName();
        if (name.equals("TwinUnavailableException")) {
            return "unavailable";
        }
        if (name.equals("TwinQueryException") || name.equals("PlayerNotFoundException")) {
            return "invalid";
        }
        return "error";
    }
}
