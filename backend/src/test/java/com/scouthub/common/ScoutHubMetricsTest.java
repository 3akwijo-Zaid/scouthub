package com.scouthub.common;

import com.scouthub.common.metrics.ScoutHubMetrics;
import io.micrometer.core.instrument.Metrics;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ScoutHubMetricsTest {

    private final SimpleMeterRegistry registry = new SimpleMeterRegistry();

    @BeforeEach
    void link() {
        Metrics.addRegistry(registry);
    }

    @AfterEach
    void unlink() {
        Metrics.removeRegistry(registry);
        registry.close();
    }

    @Test
    void countsImportsByResultAndGrade() {
        ScoutHubMetrics.datasetImported(1200, "A");
        ScoutHubMetrics.datasetImported(300, "C");
        ScoutHubMetrics.datasetRejected();

        assertEquals(2.0, registry.get("scouthub.datasets.imports").tag("result", "success").counter().count());
        assertEquals(1.0, registry.get("scouthub.datasets.imports").tag("result", "rejected").counter().count());
        assertEquals(1.0, registry.get("scouthub.datasets.quality").tag("grade", "A").counter().count());
        assertEquals(1500.0, registry.get("scouthub.datasets.import.rows").summary().totalAmount());
    }

    @Test
    void timesTwinSearchesAndRecordsTheirOutcome() {
        assertEquals("done", ScoutHubMetrics.twinSearch("player", () -> "done"));
        assertThrows(IllegalStateException.class, () -> ScoutHubMetrics.twinSearch("scouted", () -> {
            throw new IllegalStateException("boom");
        }));

        assertEquals(1.0, registry.get("scouthub.twins.searches").tags("mode", "player", "outcome", "ok").counter().count());
        assertEquals(1.0, registry.get("scouthub.twins.searches").tags("mode", "scouted", "outcome", "error").counter().count());
        assertEquals(1L, registry.get("scouthub.twins.search").tag("mode", "player").timer().count());
    }
}
