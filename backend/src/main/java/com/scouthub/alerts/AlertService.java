package com.scouthub.alerts;

import com.scouthub.alerts.AlertDetector.Detected;
import com.scouthub.alerts.AlertDetector.Outcome;
import com.scouthub.alerts.AlertRepository.ChangedWatch;
import com.scouthub.alerts.dto.AlertDtos.AlertPage;
import com.scouthub.alerts.dto.AlertDtos.WatchItem;
import com.scouthub.alerts.dto.AlertDtos.WatchUpdateRequest;
import com.scouthub.players.PlayerNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Watchlist and alerts of the logged-in user, plus the scan that raises alerts. */
@Service
public class AlertService {

    static final int DEFAULT_THRESHOLD_PCT = 10;
    static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 100;
    /** Rows handled per scan transaction; the scheduler loops until none are left. */
    static final int SCAN_BATCH = 500;

    static final Set<String> STATUSES = Set.of("TO_WATCH", "CONTACTED", "NEGOTIATING", "SIGNED", "DISMISSED");
    static final Set<String> PRIORITIES = Set.of("LOW", "MEDIUM", "HIGH");
    static final int MAX_TAGS = 8;

    private final AlertRepository repository;

    public AlertService(AlertRepository repository) {
        this.repository = repository;
    }

    /** @return true if the player was not followed yet */
    @Transactional
    public boolean follow(String email, long playerId, Integer thresholdPct) {
        UUID user = user(email);
        if (!repository.playerExists(playerId)) {
            throw new PlayerNotFoundException(playerId);
        }
        return repository.follow(user, playerId, thresholdPct == null ? DEFAULT_THRESHOLD_PCT : thresholdPct);
    }

    /** Partial update of a followed player: threshold, pipeline status, priority, tags or note. */
    @Transactional
    public void updateWatch(String email, long playerId, WatchUpdateRequest request) {
        if (request == null || (request.valueThresholdPct() == null && request.status() == null
                && request.priority() == null && request.tags() == null && request.note() == null)) {
            throw new AlertQueryException("Aucun champ à modifier.");
        }
        String status = request.status() == null ? null : request.status().trim().toUpperCase(Locale.ROOT);
        if (status != null && !STATUSES.contains(status)) {
            throw new AlertQueryException("Statut inconnu : « " + request.status() + " » ("
                    + String.join(", ", List.of("TO_WATCH", "CONTACTED", "NEGOTIATING", "SIGNED", "DISMISSED")) + ").");
        }
        String priority = request.priority() == null ? null : request.priority().trim().toUpperCase(Locale.ROOT);
        if (priority != null && !PRIORITIES.contains(priority)) {
            throw new AlertQueryException("Priorité inconnue : « " + request.priority() + " » (LOW, MEDIUM ou HIGH).");
        }
        List<String> tags = null;
        if (request.tags() != null) {
            LinkedHashSet<String> unique = new LinkedHashSet<>();
            for (String raw : request.tags()) {
                if (raw == null) continue;
                String tag = raw.trim();
                if (tag.isEmpty()) continue;
                if (tag.chars().anyMatch(Character::isISOControl)) {
                    throw new AlertQueryException("Un tag contient un caractère interdit.");
                }
                if (tag.length() > 30) {
                    throw new AlertQueryException("Un tag ne doit pas dépasser 30 caractères.");
                }
                unique.add(tag);
            }
            if (unique.size() > MAX_TAGS) {
                throw new AlertQueryException(MAX_TAGS + " tags au maximum.");
            }
            tags = new ArrayList<>(unique);
        }
        String note = request.note();
        boolean hasNote = note != null;
        if (hasNote && note.trim().length() > 2000) {
            throw new AlertQueryException("La note ne doit pas dépasser 2 000 caractères.");
        }
        String storedNote = hasNote ? (note.isBlank() ? null : note.strip()) : null;
        UUID user = user(email);
        AlertRepository.WatchPatch patch = new AlertRepository.WatchPatch(
                request.valueThresholdPct(), status, priority, tags, storedNote, hasNote);
        if (!repository.updateWatch(user, playerId, patch)) {
            throw new AlertNotFoundException("Joueur " + playerId + " absent de votre shortlist.");
        }
    }

    /** Idempotent: unfollowing a player who is not followed is not an error. */
    @Transactional
    public void unfollow(String email, long playerId) {
        repository.unfollow(user(email), playerId);
    }

    @Transactional(readOnly = true)
    public List<WatchItem> watchlist(String email) {
        return repository.watchlist(user(email));
    }

    @Transactional(readOnly = true)
    public AlertPage alerts(String email, boolean unreadOnly, Integer page, Integer size) {
        int p = page == null ? 0 : page;
        int s = size == null ? DEFAULT_PAGE_SIZE : size;
        if (p < 0 || s < 1 || s > MAX_PAGE_SIZE) {
            throw new AlertQueryException("page doit être ≥ 0 et size entre 1 et " + MAX_PAGE_SIZE + ".");
        }
        UUID user = user(email);
        return new AlertPage(repository.alerts(user, unreadOnly, p, s), repository.countAlerts(user, unreadOnly),
                p, s, repository.countAlerts(user, true));
    }

    @Transactional(readOnly = true)
    public long unreadCount(String email) {
        return repository.countAlerts(user(email), true);
    }

    @Transactional
    public void markRead(String email, long alertId) {
        if (!repository.markRead(user(email), alertId)) {
            throw new AlertNotFoundException(alertId);
        }
    }

    @Transactional
    public int markAllRead(String email) {
        return repository.markAllRead(user(email));
    }

    /** One scan batch: compare changed rows with what was last seen, store alerts, move the snapshot. */
    public record Batch(int changed, int alertsCreated) {
    }

    @Transactional
    public Batch scanBatch() {
        List<ChangedWatch> rows = repository.lockChangedWatches(SCAN_BATCH);
        int created = 0;
        for (ChangedWatch row : rows) {
            Outcome outcome = AlertDetector.detect(row.seen(), row.now(), row.thresholdPct());
            for (Detected alert : outcome.alerts()) {
                repository.insertAlert(row.userId(), row.playerId(), alert);
                AlertMetrics.created(alert.kind());
                created++;
            }
            // The fingerprint marks the row as checked for these numbers even when nothing
            // passed a threshold, so it is not picked again until the player changes.
            repository.updateSeen(row.watchId(), outcome.nextSeen(), row.fingerprint());
        }
        return new Batch(rows.size(), created);
    }

    /** Alerts raised from the matches: goals and cards of the followed players, and the matches they play soon. */
    @Transactional
    public int scanMatches() {
        List<AlertKind> raised = new ArrayList<>(repository.raiseMatches());
        raised.addAll(repository.raiseTeams());
        raised.addAll(repository.raiseEvents());
        raised.forEach(AlertMetrics::created);
        return raised.size();
    }

    public int countWatches() {
        return repository.countWatches();
    }

    private UUID user(String email) {
        if (email == null) {
            throw new AlertNotFoundException("Utilisateur non authentifié.");
        }
        return repository.userId(email).orElseThrow(() -> new AlertNotFoundException("Utilisateur introuvable."));
    }
}
