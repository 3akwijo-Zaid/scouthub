package com.scouthub.alerts;

import com.scouthub.alerts.AlertRepository.PendingAlert;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Transactional outbox: alerts are committed in PostgreSQL by the scan, then sent here.
 * An alert is marked as published only after Redis accepted it; if Redis is down, the
 * remaining alerts stay pending and the next run retries them. Nothing is lost, at worst
 * an alert is sent twice (the push worker can de-duplicate on {@code alertId}).
 */
@Component
public class AlertOutbox {

    private static final Logger log = LoggerFactory.getLogger(AlertOutbox.class);
    static final int BATCH = 200;

    private final AlertRepository repository;
    private final AlertPublisher publisher;

    public AlertOutbox(AlertRepository repository, AlertPublisher publisher) {
        this.repository = repository;
        this.publisher = publisher;
    }

    /** @return number of alerts sent */
    public int publishPending() {
        int sent = 0;
        while (true) {
            List<PendingAlert> pending = repository.unpublished(BATCH);
            if (pending.isEmpty()) {
                return sent;
            }
            List<Long> done = new ArrayList<>(pending.size());
            try {
                for (PendingAlert alert : pending) {
                    publisher.publish(alert);
                    done.add(alert.alert().id());
                }
            } catch (RuntimeException e) {
                log.warn("Redis indisponible, {} alerte(s) en attente seront renvoyées : {}",
                        pending.size() - done.size(), e.getMessage());
                repository.markPublished(done);
                AlertMetrics.published(done.size());
                return sent + done.size();
            }
            repository.markPublished(done);
            AlertMetrics.published(done.size());
            sent += done.size();
            if (pending.size() < BATCH) {
                return sent;
            }
        }
    }
}
