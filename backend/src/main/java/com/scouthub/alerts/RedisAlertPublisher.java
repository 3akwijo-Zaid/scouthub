package com.scouthub.alerts;

import com.scouthub.alerts.AlertRepository.PendingAlert;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.connection.stream.StreamRecords;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Appends each alert to a Redis stream ({@code scouthub:alerts} by default). The push worker
 * (mobile notifications) reads it with a consumer group, so a message is delivered even if the
 * worker was down when the alert was created. The stream is capped at about 10 000 entries.
 */
@Component
public class RedisAlertPublisher implements AlertPublisher {

    static final long MAX_LENGTH = 10_000;

    private final StringRedisTemplate redis;
    private final String stream;

    public RedisAlertPublisher(StringRedisTemplate redis,
                               @Value("${scouthub.alerts.stream:scouthub:alerts}") String stream) {
        this.redis = redis;
        this.stream = stream;
    }

    @Override
    public void publish(PendingAlert pending) {
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("alertId", String.valueOf(pending.alert().id()));
        fields.put("userId", pending.userId().toString());
        if (pending.alert().playerId() != null) {
            fields.put("playerId", String.valueOf(pending.alert().playerId()));
        }
        fields.put("kind", pending.alert().kind().name());
        fields.put("message", pending.alert().message());
        fields.put("createdAt", String.valueOf(pending.alert().createdAt()));
        redis.opsForStream().add(StreamRecords.mapBacked(fields).withStreamKey(stream));
        redis.opsForStream().trim(stream, MAX_LENGTH, true);
    }
}
