package com.scouthub.push;

import com.scouthub.alerts.AlertKind;
import com.scouthub.alerts.AlertRepository;
import com.scouthub.alerts.AlertRepository.PushAlert;
import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import com.scouthub.alerts.dto.AlertDtos.MatchInfo;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PushWorkerTest {

    private final AlertRepository alerts = mock(AlertRepository.class);
    private final PushDeviceRepository devices = mock(PushDeviceRepository.class);
    private final FcmClient fcm = mock(FcmClient.class);
    private final UUID user = UUID.randomUUID();

    private PushAlert goal(long id) {
        MatchInfo match = new MatchInfo(7, 10, "Club A", 20, "Club B", 1, 0, LocalDate.now(), null, true, 67);
        return new PushAlert(user,
                new AlertItem(id, 42L, "Buteur", "Club A", AlertKind.GOAL,
                        "Buteur a marqué à la 67e minute contre Club B", null, null, null,
                        OffsetDateTime.now(), false, match));
    }

    @Test
    void sendsEachPendingAlertOnceToEveryPhoneOfItsUser() {
        when(fcm.configured()).thenReturn(true);
        when(alerts.unsentPush(PushWorker.BATCH)).thenReturn(List.of(goal(1), goal(2)));
        when(devices.tokens(user)).thenReturn(List.of("tok-a", "tok-b"));
        when(fcm.send(anyString(), eq("Buteur"), anyString(), anyMap())).thenReturn(FcmClient.Result.SENT);

        new PushWorker(alerts, devices, fcm).pushPending();

        verify(alerts).skipOldPush(15);
        verify(devices, org.mockito.Mockito.times(2)).tokens(user);
        verify(fcm, org.mockito.Mockito.times(2))
                .send(eq("tok-a"), eq("Buteur"), eq("Buteur a marqué à la 67e minute contre Club B"), anyMap());
        verify(fcm, org.mockito.Mockito.times(2))
                .send(eq("tok-b"), eq("Buteur"), eq("Buteur a marqué à la 67e minute contre Club B"), anyMap());
        verify(alerts).markPushSent(List.of(1L, 2L));
        verify(devices, never()).deleteToken(anyString());
    }

    @Test
    void removesAnInvalidTokenAndStillMarksTheAlert() {
        when(fcm.configured()).thenReturn(true);
        when(alerts.unsentPush(PushWorker.BATCH)).thenReturn(List.of(goal(1)));
        when(devices.tokens(user)).thenReturn(List.of("gone"));
        when(fcm.send(anyString(), anyString(), anyString(), anyMap())).thenReturn(FcmClient.Result.INVALID_TOKEN);

        new PushWorker(alerts, devices, fcm).pushPending();

        verify(devices).deleteToken("gone");
        verify(alerts).markPushSent(List.of(1L));
    }

    @Test
    void keepsTheAlertAndStopsTheBatchWhenFcmFails() {
        when(fcm.configured()).thenReturn(true);
        when(alerts.unsentPush(PushWorker.BATCH)).thenReturn(List.of(goal(1), goal(2)));
        when(devices.tokens(user)).thenReturn(List.of("tok-a"));
        when(fcm.send(anyString(), anyString(), anyString(), anyMap()))
                .thenReturn(FcmClient.Result.SENT, FcmClient.Result.FAILED);

        new PushWorker(alerts, devices, fcm).pushPending();

        // The first alert was delivered, the second stays pending for the next run.
        verify(alerts).markPushSent(List.of(1L));
    }

    @Test
    void marksAlertsWithoutAPhoneAsHandled() {
        when(fcm.configured()).thenReturn(true);
        when(alerts.unsentPush(PushWorker.BATCH)).thenReturn(List.of(goal(1)));
        when(devices.tokens(user)).thenReturn(List.of());

        new PushWorker(alerts, devices, fcm).pushPending();

        verify(fcm, never()).send(anyString(), anyString(), anyString(), anyMap());
        verify(alerts).markPushSent(List.of(1L));
    }

    @Test
    void doesNothingWithoutFirebaseCredentials() {
        when(fcm.configured()).thenReturn(false);

        new PushWorker(alerts, devices, fcm).pushPending();

        verify(alerts, never()).unsentPush(org.mockito.ArgumentMatchers.anyInt());
        verify(alerts, never()).skipOldPush(org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void buildsTheNotificationFromTheAlert() {
        AlertItem alert = goal(9).alert();
        assertEquals("Buteur", PushWorker.title(alert));
        Map<String, String> data = PushWorker.data(alert);
        assertEquals("9", data.get("alertId"));
        assertEquals("GOAL", data.get("kind"));
        assertEquals("42", data.get("playerId"));
        assertEquals("7", data.get("matchId"));
        assertTrue(data.get("kind").length() > 0);
        assertFalse(data.containsKey("title"));

        AlertItem clubAlert = new AlertItem(10, null, null, "Club A", AlertKind.MATCH,
                "Club A joue bientôt", null, null, null, OffsetDateTime.now(), false, null);
        assertEquals("Club A", PushWorker.title(clubAlert));
        assertEquals("10", PushWorker.data(clubAlert).get("alertId"));
        assertFalse(PushWorker.data(clubAlert).containsKey("playerId"));
    }
}
