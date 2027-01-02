package com.scouthub.matches;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LiveSnapshotStoreTest {

    private static final String KEY = "scouthub:live:match:42";

    @Mock
    private StringRedisTemplate redis;
    @Mock
    private ValueOperations<String, String> values;

    private final ObjectMapper json = new ObjectMapper();
    private final ConcurrentHashMap<String, String> redisData = new ConcurrentHashMap<>();
    private LiveSnapshotStore store;

    @BeforeEach
    void setUp() {
        store = new LiveSnapshotStore(redis, json, true, Duration.ofMinutes(2));
    }

    @Test
    void storesLivePayloadInRedisAndReadsItBack() {
        when(redis.opsForValue()).thenReturn(values);
        doAnswer(inv -> {
            redisData.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(values).set(anyString(), anyString(), any(Duration.class));
        when(values.get(KEY)).thenAnswer(inv -> redisData.get(KEY));

        store.putLive(42, live("in", 2, 1));

        JsonNode back = store.getLivePayload(42);
        assertNotNull(back);
        assertEquals(2, back.path("live").path("homeGoals").asInt());
        assertEquals(1, back.path("live").path("awayGoals").asInt());
        assertEquals(2, store.getLive(42).path("homeGoals").asInt());
    }

    @Test
    void evictsTheKeyWhenTheMatchIsNoLongerLive() {
        when(redis.opsForValue()).thenReturn(values);
        when(redis.delete(KEY)).thenReturn(true);

        store.putLive(42, live("post", 2, 1));

        assertNull(store.getLivePayload(42));
    }

    @Test
    void fallsBackToMemoryWhenRedisIsDown() {
        when(redis.opsForValue()).thenThrow(new IllegalStateException("redis down"));

        store.putLive(42, live("in", 1, 0));

        JsonNode back = store.getLivePayload(42);
        assertNotNull(back);
        assertEquals(1, back.path("live").path("homeGoals").asInt());
    }

    private JsonNode live(String state, int home, int away) {
        return json.createObjectNode().set("live", json.createObjectNode()
                .put("state", state)
                .put("displayClock", "34'")
                .put("clock", 2040)
                .put("homeGoals", home)
                .put("awayGoals", away));
    }
}
