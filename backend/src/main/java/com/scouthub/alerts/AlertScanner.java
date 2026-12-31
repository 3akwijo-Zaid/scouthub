package com.scouthub.alerts;

import com.scouthub.alerts.dto.AlertDtos.ScanResult;
import org.springframework.stereotype.Component;

/** Scan batches until no changed row is left, then flush the outbox. Used by the job and the admin endpoint. */
@Component
public class AlertScanner {

    private final AlertService service;
    private final AlertOutbox outbox;

    public AlertScanner(AlertService service, AlertOutbox outbox) {
        this.service = service;
        this.outbox = outbox;
    }

    public synchronized ScanResult scanAndPublish() {
        return AlertMetrics.timeScan(this::doScan);
    }

    private ScanResult doScan() {
        int changed = 0;
        int created = 0;
        AlertService.Batch batch;
        do {
            batch = service.scanBatch();
            changed += batch.changed();
            created += batch.alertsCreated();
        } while (batch.changed() == AlertService.SCAN_BATCH);
        created += service.scanMatches();
        int published = outbox.publishPending();
        return new ScanResult(service.countWatches(), changed, created, published);
    }
}
