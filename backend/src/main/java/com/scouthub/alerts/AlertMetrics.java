package com.scouthub.alerts;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Metrics;
import io.micrometer.core.instrument.Timer;
import org.springframework.stereotype.Component;

import java.util.function.Supplier;

/**
 * Metrics of the alerts pipeline, on /api/actuator/prometheus:
 * {@code scouthub_alerts_created_total{kind}}, {@code scouthub_alerts_published_total},
 * {@code scouthub_alerts_scan_seconds}, {@code scouthub_alerts_scan_failures_total} and the gauge
 * {@code scouthub_alerts_pending} (alerts stored but not sent to Redis yet; it should go back to
 * 0 after each scan, the alert rule ScoutHubAlertsNotDelivered fires when it stays above).
 * <p>
 * Counters use Micrometer's global registry, linked to Prometheus by Spring Boot; in unit tests
 * nothing is linked and recording does nothing.
 */
@Component
public class AlertMetrics {

    public AlertMetrics(MeterRegistry registry, AlertRepository repository) {
        Gauge.builder("scouthub.alerts.pending", repository, AlertRepository::countUnpublished)
                .description("Alerts stored in PostgreSQL and not yet sent to the Redis stream")
                .register(registry);
    }

    static void created(AlertKind kind) {
        Counter.builder("scouthub.alerts.created")
                .description("Alerts raised by the watchlist scan, by kind")
                .tag("kind", kind.name())
                .register(Metrics.globalRegistry).increment();
    }

    static void published(int count) {
        if (count > 0) {
            Counter.builder("scouthub.alerts.published")
                    .description("Alerts sent to the Redis stream")
                    .register(Metrics.globalRegistry).increment(count);
        }
    }

    static void scanFailed() {
        Counter.builder("scouthub.alerts.scan.failures")
                .description("Watchlist scans that ended with an error")
                .register(Metrics.globalRegistry).increment();
    }

    static <T> T timeScan(Supplier<T> scan) {
        return Timer.builder("scouthub.alerts.scan")
                .description("Watchlist scan duration (all batches + outbox)")
                .register(Metrics.globalRegistry)
                .record(scan);
    }
}
