package com.scouthub.matches;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.util.List;
import java.util.Map;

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

    private final NamedParameterJdbcTemplate jdbc;
    private final LineupService lineups;

    public LiveMatchScheduler(NamedParameterJdbcTemplate jdbc, LineupService lineups) {
        this.jdbc = jdbc;
        this.lineups = lineups;
    }

    @Scheduled(initialDelayString = "${scouthub.live.initial-delay:PT20S}",
            fixedDelayString = "${scouthub.live.scan-interval:PT30S}")
    public void refreshLiveMatches() {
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
                lineups.lineups(id);
            } catch (RuntimeException e) {
                log.debug("Direct indisponible pour le match {} : {}", id, e.getMessage());
            }
        }
    }
}
