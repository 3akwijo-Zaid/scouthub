package com.scouthub.push;

import com.scouthub.alerts.AlertRepository;
import com.scouthub.alerts.AlertRepository.PushAlert;
import com.scouthub.support.PostgresRepositoryTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.util.List;
import java.util.UUID;

import static com.scouthub.support.Fixtures.club;
import static com.scouthub.support.Fixtures.player;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@PostgresRepositoryTest
class PushRepositoryIT {

    @Autowired
    private JdbcTemplate jdbc;

    private PushDeviceRepository devices;
    private AlertRepository alerts;
    private UUID fan;

    @BeforeEach
    void seed() {
        NamedParameterJdbcTemplate named = new NamedParameterJdbcTemplate(jdbc);
        devices = new PushDeviceRepository(named);
        alerts = new AlertRepository(named);
        jdbc.update("insert into users (email, password_hash) values ('fan@club.ma', 'x')");
        fan = alerts.userId("fan@club.ma").orElseThrow();
        club(jdbc, 10, "Club A", "FR1", "France");
        player(jdbc, 1, "Buteur", "Attack", 10, "FR1", 18, 1_000_000L, 500, 1.0, null);
    }

    @Test
    void aDeviceTokenBelongsToTheLastUserWhoSignedIn() {
        jdbc.update("insert into users (email, password_hash) values ('other@club.ma', 'x')");
        UUID other = alerts.userId("other@club.ma").orElseThrow();

        devices.upsert(fan, "tok", "android");
        assertEquals(List.of("tok"), devices.tokens(fan));

        devices.upsert(other, "tok", "ios");
        assertTrue(devices.tokens(fan).isEmpty());
        assertEquals(List.of("tok"), devices.tokens(other));

        assertFalse(devices.delete(fan, "tok"));
        assertTrue(devices.delete(other, "tok"));
        assertTrue(devices.tokens(other).isEmpty());
    }

    @Test
    void invalidTokensAreRemovedByTokenAlone() {
        devices.upsert(fan, "dead", "android");
        devices.deleteToken("dead");
        assertTrue(devices.tokens(fan).isEmpty());
    }

    @Test
    void onlyRecentUnmarkedAlertsArePushedOnce() {
        jdbc.update("""
                insert into alerts (user_id, player_id, kind, message, created_at)
                values (?, 1, 'GOAL', 'But ancien', now() - interval '1 hour')
                """, fan);
        long recent = jdbc.queryForObject("""
                insert into alerts (user_id, player_id, kind, message, created_at)
                values (?, 1, 'GOAL', 'Buteur a marqué à la 67e minute contre Club B', now())
                returning id
                """, Long.class, fan);

        assertEquals(1, alerts.skipOldPush(15));
        List<PushAlert> pending = alerts.unsentPush(100);
        assertEquals(1, pending.size());
        assertEquals(fan, pending.get(0).userId());
        assertEquals(recent, pending.get(0).alert().id());
        assertEquals("Buteur", pending.get(0).alert().playerName());
        assertEquals("GOAL", pending.get(0).alert().kind().name());

        alerts.markPushSent(List.of(recent));
        assertTrue(alerts.unsentPush(100).isEmpty());
        assertEquals(0, alerts.skipOldPush(15));
    }
}
