package com.scouthub.matches;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Keeps matches in play up to date with the provider every {@code scouthub.live.scan-interval}:
 * refreshes the cached payload, stores live goals/cards in match_events for the alerts, and writes
 * the final score once the provider marks the match finished.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "scouthub.live.enabled", havingValue = "true", matchIfMissing = true)
public class LiveMatchScheduler {

    private static final Logger log = LoggerFactory.getLogger(LiveMatchScheduler.class);

    private static final String SCAN_LOCK = "scouthub:live:scan:lock";

    private final NamedParameterJdbcTemplate jdbc;
    private final LineupService lineups;
    private final StringRedisTemplate redis;
    private final Duration lockTtl;

    public LiveMatchScheduler(NamedParameterJdbcTemplate jdbc, LineupService lineups,
                              StringRedisTemplate redis,
                              @Value("${scouthub.live.scan-lock-ttl:PT25S}") Duration lockTtl) {
        this.jdbc = jdbc;
        this.lineups = lineups;
        this.redis = redis;
        this.lockTtl = lockTtl;
    }

    @Scheduled(initialDelayString = "${scouthub.live.initial-delay:PT20S}",
            fixedDelayString = "${scouthub.live.scan-interval:PT30S}")
    public void refreshLiveMatches() {
        if (!acquireLock()) return;
        List<Long> ids = jdbc.queryForList("""
                select m.id from matches m
                where m.home_goals is null
                  and m.league in ('GB1', 'ES1', 'IT1', 'L1', 'FR1')
                  and (
                      (m.kickoff is not null and m.kickoff between now() - interval '15 minutes' and now() + interval '4 hours')
                      or (m.kickoff is null and m.day between current_date - 1 and current_date + 1)
                  )
                """, Map.of(), Long.class);
        for (Long id : ids) {
            try {
                lineups.refreshLiveMatch(id);
            } catch (RuntimeException e) {
                log.debug("Direct indisponible pour le match {} : {}", id, e.getMessage());
            }
        }
    }

    /** One backend instance scans at a time (Redis lock with a short TTL). If Redis is down, scan anyway. */
    private boolean acquireLock() {
        try {
            Boolean acquired = redis.opsForValue().setIfAbsent(SCAN_LOCK, UUID.randomUUID().toString(), lockTtl);
            return acquired == null || acquired;
        } catch (RuntimeException unavailable) {
            return true;
        }
    }
}
