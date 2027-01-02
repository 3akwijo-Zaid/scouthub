package com.scouthub.push;

import com.scouthub.alerts.AlertRepository;
import com.scouthub.alerts.AlertRepository.PushAlert;
import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Sends the alerts that have not been pushed yet to the phones registered for each user.
 * Alerts stay in PostgreSQL; {@code push_sent_at} is only set once FCM accepted them (or once
 * every token they targeted was invalid and removed).
 */
@Component
@ConditionalOnProperty(name = "scouthub.push.enabled", havingValue = "true", matchIfMissing = true)
public class PushWorker {

    private static final Logger log = LoggerFactory.getLogger(PushWorker.class);
    static final int BATCH = 100;
    /** Alerts older than this are never pushed (for example after enabling push days later). */
    static final Duration STALE = Duration.ofMinutes(15);

    private final AlertRepository alerts;
    private final PushDeviceRepository devices;
    private final FcmClient fcm;

    public PushWorker(AlertRepository alerts, PushDeviceRepository devices, FcmClient fcm) {
        this.alerts = alerts;
        this.devices = devices;
        this.fcm = fcm;
    }

    @Scheduled(initialDelayString = "${scouthub.push.initial-delay:PT15S}",
            fixedDelayString = "${scouthub.push.interval:PT10S}")
    public void pushPending() {
        if (!fcm.configured()) return;
        try {
            alerts.skipOldPush(STALE.toMinutes());
            List<PushAlert> pending = alerts.unsentPush(BATCH);
            if (pending.isEmpty()) return;
            List<Long> done = new ArrayList<>();
            int sent = 0;
            for (PushAlert pendingAlert : pending) {
                AlertItem alert = pendingAlert.alert();
                List<String> tokens = devices.tokens(pendingAlert.userId());
                if (tokens.isEmpty()) {
                    done.add(alert.id());
                    continue;
                }
                boolean handled = true;
                for (String token : tokens) {
                    FcmClient.Result result = fcm.send(token, title(alert), alert.message(), data(alert));
                    if (result == FcmClient.Result.INVALID_TOKEN) {
                        devices.deleteToken(token);
                    } else if (result == FcmClient.Result.FAILED) {
                        handled = false;
                        break;
                    } else {
                        sent++;
                    }
                }
                if (handled) {
                    done.add(alert.id());
                } else {
                    // Keep this one and the next ones for the next run; earlier ones are already delivered.
                    break;
                }
            }
            alerts.markPushSent(done);
            if (sent > 0) log.debug("{} notification(s) push envoyée(s).", sent);
        } catch (RuntimeException e) {
            log.warn("Envoi push interrompu : {}", e.getMessage());
        }
    }

    static String title(AlertItem alert) {
        if (alert.playerName() != null && !alert.playerName().isBlank()) return alert.playerName();
        if (alert.club() != null && !alert.club().isBlank()) return alert.club();
        return "ScoutHub";
    }

    static Map<String, String> data(AlertItem alert) {
        Map<String, String> data = new LinkedHashMap<>();
        data.put("alertId", String.valueOf(alert.id()));
        data.put("kind", alert.kind().name());
        if (alert.playerId() != null) data.put("playerId", String.valueOf(alert.playerId()));
        if (alert.match() != null) data.put("matchId", String.valueOf(alert.match().id()));
        return data;
    }
}
