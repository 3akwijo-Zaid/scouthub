package com.scouthub.alerts;

import com.scouthub.alerts.AlertDetector.Current;
import com.scouthub.alerts.AlertDetector.Detected;
import com.scouthub.alerts.AlertDetector.Seen;
import com.scouthub.alerts.AlertRepository.ChangedWatch;
import com.scouthub.alerts.dto.AlertDtos.AlertPage;
import com.scouthub.players.PlayerNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertServiceTest {

    @Mock
    private AlertRepository repository;

    @InjectMocks
    private AlertService service;

    private static final UUID USER = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final String EMAIL = "scout@esi.ac.ma";

    @Test
    void followUsesDefaultThresholdAndRefusesUnknownPlayers() {
        when(repository.userId(EMAIL)).thenReturn(Optional.of(USER));
        when(repository.playerExists(7L)).thenReturn(true);
        when(repository.follow(USER, 7L, 10)).thenReturn(true);
        assertTrue(service.follow(EMAIL, 7L, null));

        when(repository.playerExists(404L)).thenReturn(false);
        assertThrows(PlayerNotFoundException.class, () -> service.follow(EMAIL, 404L, 15));
        verify(repository, never()).follow(USER, 404L, 15);
    }

    @Test
    void unknownUserAndOtherUsersAlertsAre404() {
        when(repository.userId("ghost@x.ma")).thenReturn(Optional.empty());
        assertThrows(AlertNotFoundException.class, () -> service.watchlist("ghost@x.ma"));

        when(repository.userId(EMAIL)).thenReturn(Optional.of(USER));
        when(repository.markRead(USER, 99L)).thenReturn(false);
        assertThrows(AlertNotFoundException.class, () -> service.markRead(EMAIL, 99L));
    }

    @Test
    void alertsPageCountsAndValidatesPaging() {
        when(repository.userId(EMAIL)).thenReturn(Optional.of(USER));
        when(repository.alerts(USER, false, 0, 20)).thenReturn(List.of());
        when(repository.countAlerts(USER, false)).thenReturn(12L);
        when(repository.countAlerts(USER, true)).thenReturn(3L);

        AlertPage page = service.alerts(EMAIL, false, null, null);

        assertEquals(12, page.totalItems());
        assertEquals(3, page.unread());
        assertEquals(20, page.pageSize());
        assertThrows(AlertQueryException.class, () -> service.alerts(EMAIL, false, -1, 20));
        assertThrows(AlertQueryException.class, () -> service.alerts(EMAIL, false, 0, 101));
    }

    @Test
    void scanStoresAlertsAndAlwaysMarksRowsChecked() {
        ChangedWatch rising = new ChangedWatch(1, USER, 7, 10,
                new Seen(40_000_000L, 0.3, 0.1, 0.3, 2000),
                new Current("Ayoub", 48_000_000L, 0.3, 0.1, 0.3, 2000), "fp-1");
        ChangedWatch drifting = new ChangedWatch(2, USER, 8, 10,
                new Seen(40_000_000L, 0.3, 0.1, 0.3, 2000),
                new Current("Bilal", 41_000_000L, 0.3, 0.1, 0.3, 2000), "fp-2");
        when(repository.lockChangedWatches(AlertService.SCAN_BATCH)).thenReturn(List.of(rising, drifting));

        AlertService.Batch batch = service.scanBatch();

        assertEquals(2, batch.changed());
        assertEquals(1, batch.alertsCreated());
        ArgumentCaptor<Detected> alert = ArgumentCaptor.forClass(Detected.class);
        verify(repository, times(1)).insertAlert(eq(USER), eq(7L), alert.capture());
        assertEquals(AlertKind.VALUE_UP, alert.getValue().kind());
        verify(repository).updateSeen(eq(1L), eq(new Seen(48_000_000L, 0.3, 0.1, 0.3, 2000)), eq("fp-1"));
        // no alert for +2.5 %: reference kept, but the row is marked checked
        verify(repository).updateSeen(eq(2L), eq(new Seen(40_000_000L, 0.3, 0.1, 0.3, 2000)), eq("fp-2"));
        verify(repository, never()).insertAlert(eq(USER), eq(8L), any());
    }

    @Test
    void unfollowIsIdempotent() {
        when(repository.userId(EMAIL)).thenReturn(Optional.of(USER));
        when(repository.unfollow(eq(USER), anyLong())).thenReturn(false);
        service.unfollow(EMAIL, 7L);
        verify(repository).unfollow(USER, 7L);
    }
}
