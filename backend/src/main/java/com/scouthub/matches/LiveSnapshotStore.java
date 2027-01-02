package com.scouthub.matches;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Short-lived live snapshots in Redis (key {@code scouthub:live:match:<id>}) for fast reads.
 * PostgreSQL stays the source of truth: goals/cards go to {@code match_events}, the full timeline
 * and stats are persisted in {@code match_lineups}, and the final score in {@code matches}.
 * If Redis is unavailable, a small in-memory cache takes over so reads keep working.
 */
@Component
public class LiveSnapshotStore {

    private static final Logger log = LoggerFactory.getLogger(LiveSnapshotStore.class);

    private final StringRedisTemplate redis;
    private final ObjectMapper json;
    private final boolean redisEnabled;
    private final Duration ttl;
    private final ConcurrentHashMap<Long, Entry> fallback = new ConcurrentHashMap<>();
    /** After a Redis failure, skip Redis for a few seconds so requests do not wait on timeouts. */
    private volatile long redisRetryAt;

    public LiveSnapshotStore(StringRedisTemplate redis, ObjectMapper json,
                             @Value("${scouthub.live.redis-enabled:true}") boolean redisEnabled,
                             @Value("${scouthub.live.snapshot-ttl:PT2M}") Duration ttl) {
        this.redis = redis;
        this.json = json;
        this.redisEnabled = redisEnabled;
        this.ttl = ttl;
    }

    /** Stores a live payload. Anything that is not in play (pre/post) clears the key instead. */
    public void putLive(long matchId, JsonNode payload) {
        String state = payload.path("live").path("state").asText("");
        if (!"in".equals(state)) {
            evict(matchId);
            return;
        }
        long now = System.currentTimeMillis();
        ObjectNode wrapper = json.createObjectNode();
        wrapper.put("at", now);
        wrapper.set("payload", payload);
        fallback.put(matchId, new Entry(payload, now + ttl.toMillis()));
        if (!redisAvailable()) return;
        try {
            redis.opsForValue().set(key(matchId), wrapper.toString(), ttl);
        } catch (RuntimeException e) {
            redisFailed(e);
        }
    }

    /** Full cached payload (lineups, stats, events, live) for a match in play, or null. */
    public JsonNode getLivePayload(long matchId) {
        if (redisAvailable()) {
            try {
                String raw = redis.opsForValue().get(key(matchId));
                if (raw == null || raw.isBlank()) {
                    fallback.remove(matchId);
                    return null;
                }
                JsonNode wrapper = json.readTree(raw);
                long at = wrapper.path("at").asLong(0);
                JsonNode payload = wrapper.path("payload");
                if (at <= 0 || System.currentTimeMillis() - at > ttl.toMillis() || !"in".equals(payload.path("live").path("state").asText(""))) {
                    fallback.remove(matchId);
                    return null;
                }
                fallback.put(matchId, new Entry(payload, at + ttl.toMillis()));
                return payload;
            } catch (RuntimeException e) {
                redisFailed(e);
                // Redis down: use the local fallback below.
            } catch (Exception e) {
                log.debug("Lecture Redis impossible pour le direct du match {} : {}", matchId, e.getMessage());
            }
        }
        Entry entry = fallback.get(matchId);
        if (entry != null && entry.expiresAt() > System.currentTimeMillis()
                && "in".equals(entry.payload().path("live").path("state").asText(""))) {
            return entry.payload();
        }
        fallback.remove(matchId);
        return null;
    }

    public JsonNode getLive(long matchId) {
        JsonNode payload = getLivePayload(matchId);
        return payload == null ? null : payload.path("live");
    }

    public void evict(long matchId) {
        fallback.remove(matchId);
        if (!redisAvailable()) return;
        try {
            redis.delete(key(matchId));
        } catch (RuntimeException e) {
            redisFailed(e);
        }
    }

    private boolean redisAvailable() {
        return redisEnabled && System.currentTimeMillis() >= redisRetryAt;
    }

    private void redisFailed(RuntimeException e) {
        redisRetryAt = System.currentTimeMillis() + 10_000;
        log.debug("Redis indisponible pour le direct : {}", e.getMessage());
    }

    private String key(long matchId) {
        return "scouthub:live:match:" + matchId;
    }

    private record Entry(JsonNode payload, long expiresAt) {
    }
}
