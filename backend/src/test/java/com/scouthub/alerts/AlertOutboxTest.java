package com.scouthub.alerts;

import com.scouthub.alerts.AlertRepository.PendingAlert;
import com.scouthub.alerts.dto.AlertDtos.AlertItem;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AlertOutboxTest {

    private static PendingAlert pending(long id) {
        return new PendingAlert(UUID.randomUUID(), new AlertItem(id, 7, "Ayoub", "Club", AlertKind.VALUE_UP,
                "Valeur de Ayoub : 40 M€ → 48 M€ (+20 %)", 4e7, 4.8e7, 20.0, OffsetDateTime.now(), false));
    }

    @Test
    void marksOnlyWhatRedisAcceptedAndKeepsTheRestPending() {
        AlertRepository repository = mock(AlertRepository.class);
        AlertPublisher publisher = mock(AlertPublisher.class);
        when(repository.unpublished(AlertOutbox.BATCH)).thenReturn(List.of(pending(1), pending(2), pending(3)));
        List<Long> sent = new ArrayList<>();
        doAnswer(inv -> {
            PendingAlert a = inv.getArgument(0);
            if (a.alert().id() == 3) {
                throw new IllegalStateException("Redis down");
            }
            sent.add(a.alert().id());
            return null;
        }).when(publisher).publish(any());

        int published = new AlertOutbox(repository, publisher).publishPending();

        assertEquals(2, published);
        verify(repository).markPublished(List.of(1L, 2L));
    }

    @Test
    void nothingPendingSendsNothing() {
        AlertRepository repository = mock(AlertRepository.class);
        AlertPublisher publisher = mock(AlertPublisher.class);
        when(repository.unpublished(AlertOutbox.BATCH)).thenReturn(List.of());

        assertEquals(0, new AlertOutbox(repository, publisher).publishPending());
        verify(publisher, never()).publish(any());
    }
}
