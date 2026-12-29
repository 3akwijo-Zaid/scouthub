package com.scouthub.alerts;

import com.scouthub.alerts.dto.AlertDtos.ScanResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Runs the scan and then the outbox, every {@code scouthub.alerts.scan-interval} (5 minutes by
 * default). Set {@code scouthub.alerts.enabled=false} to turn the job off (the API keeps working
 * and an admin can still run a scan by hand).
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "scouthub.alerts.enabled", havingValue = "true", matchIfMissing = true)
public class AlertScheduler {

    private static final Logger log = LoggerFactory.getLogger(AlertScheduler.class);

    private final AlertScanner scanner;

    public AlertScheduler(AlertScanner scanner) {
        this.scanner = scanner;
    }

    @Scheduled(initialDelayString = "${scouthub.alerts.initial-delay:PT1M}",
            fixedDelayString = "${scouthub.alerts.scan-interval:PT5M}")
    public void run() {
        try {
            ScanResult result = scanner.scanAndPublish();
            if (result.alertsCreated() > 0 || result.published() > 0) {
                log.info("Scan watchlist : {} ligne(s) modifiée(s), {} alerte(s) créée(s), {} envoyée(s) à Redis",
                        result.changed(), result.alertsCreated(), result.published());
            }
        } catch (RuntimeException e) {
            AlertMetrics.scanFailed();
            log.error("Scan watchlist en échec", e);
        }
    }
}
