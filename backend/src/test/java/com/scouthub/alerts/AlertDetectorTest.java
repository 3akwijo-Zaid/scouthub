package com.scouthub.alerts;

import com.scouthub.alerts.AlertDetector.Current;
import com.scouthub.alerts.AlertDetector.Outcome;
import com.scouthub.alerts.AlertDetector.Seen;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AlertDetectorTest {

    private static Seen seen(Long value, Double goals, Double assists) {
        return new Seen(value, goals, assists, 0.3, 2000);
    }

    private static Current now(Long value, Double goals, Double assists) {
        return new Current("Ayoub", value, goals, assists, 0.35, 2100);
    }

    @Test
    void valueRiseAboveThresholdRaisesAnAlertAndMovesTheReference() {
        Outcome o = AlertDetector.detect(seen(40_000_000L, 0.3, 0.1), now(48_000_000L, 0.3, 0.1), 10);

        assertEquals(1, o.alerts().size());
        assertEquals(AlertKind.VALUE_UP, o.alerts().get(0).kind());
        assertEquals(20.0, o.alerts().get(0).changePct());
        assertTrue(o.alerts().get(0).message().startsWith("Valeur de Ayoub : 40 M€ → 48 M€"));
        assertEquals(48_000_000L, o.nextSeen().value());
    }

    @Test
    void smallStepsAddUpBecauseTheReferenceOnlyMovesOnAlert() {
        Seen start = seen(40_000_000L, 0.3, 0.1);
        Outcome first = AlertDetector.detect(start, now(42_000_000L, 0.3, 0.1), 10);   // +5 %
        assertTrue(first.alerts().isEmpty());
        assertEquals(40_000_000L, first.nextSeen().value());

        Outcome second = AlertDetector.detect(first.nextSeen(), now(44_400_000L, 0.3, 0.1), 10); // +11 % overall
        assertEquals(AlertKind.VALUE_UP, second.alerts().get(0).kind());
        assertEquals(11.0, second.alerts().get(0).changePct());
    }

    @Test
    void valueDropUsesTheUsersOwnThreshold() {
        Outcome loose = AlertDetector.detect(seen(10_000_000L, 0.1, 0.1), now(8_500_000L, 0.1, 0.1), 20);
        assertTrue(loose.alerts().isEmpty());

        Outcome strict = AlertDetector.detect(seen(10_000_000L, 0.1, 0.1), now(8_500_000L, 0.1, 0.1), 15);
        assertEquals(AlertKind.VALUE_DOWN, strict.alerts().get(0).kind());
        assertEquals(-15.0, strict.alerts().get(0).changePct());
        assertTrue(strict.alerts().get(0).message().contains("−15 %"));
    }

    @Test
    void formNeedsBothAnAbsoluteAndARelativeChange() {
        // 0.40 → 0.55: +0.15 and +37.5 % → alert
        Outcome up = AlertDetector.detect(seen(1L, 0.30, 0.10), now(1L, 0.40, 0.15), 10);
        assertEquals(AlertKind.FORM_UP, up.alerts().get(0).kind());
        assertEquals(37.5, up.alerts().get(0).changePct());
        assertEquals(0.40, up.nextSeen().goalsP90());

        // 0.02 → 0.06: +200 % but only +0.04 → nothing
        Outcome tiny = AlertDetector.detect(seen(1L, 0.01, 0.01), now(1L, 0.03, 0.03), 10);
        assertTrue(tiny.alerts().isEmpty());
        assertEquals(0.01, tiny.nextSeen().goalsP90());

        // 1.00 → 0.85: −0.15 but only −15 % → nothing
        Outcome stable = AlertDetector.detect(seen(1L, 0.7, 0.3), now(1L, 0.6, 0.25), 10);
        assertTrue(stable.alerts().isEmpty());

        // from zero: no percentage, still an alert
        Outcome fromZero = AlertDetector.detect(seen(1L, 0.0, 0.0), now(1L, 0.12, 0.0), 10);
        assertEquals(AlertKind.FORM_UP, fromZero.alerts().get(0).kind());
        assertNull(fromZero.alerts().get(0).changePct());
    }

    @Test
    void firstKnownValuesBecomeTheReferenceWithoutAlert() {
        Seen empty = new Seen(null, null, null, null, null);
        Outcome o = AlertDetector.detect(empty, now(5_000_000L, 0.2, 0.1), 10);

        assertTrue(o.alerts().isEmpty());
        assertEquals(5_000_000L, o.nextSeen().value());
        assertEquals(0.2, o.nextSeen().goalsP90());
        assertTrue(o.snapshotChanged(empty));
    }

    @Test
    void valueAndFormCanChangeTogetherAndMissingNowValuesAreIgnored() {
        Outcome both = AlertDetector.detect(seen(10_000_000L, 0.2, 0.1), now(15_000_000L, 0.4, 0.1), 10);
        assertEquals(2, both.alerts().size());

        Seen s = seen(10_000_000L, 0.2, 0.1);
        Outcome gone = AlertDetector.detect(s, now(null, null, null), 10);
        assertTrue(gone.alerts().isEmpty());
        assertFalse(gone.snapshotChanged(s));
    }

    @Test
    void formatsMoney() {
        assertEquals("8,5 M€", AlertDetector.money(8_500_000));
        assertEquals("48 M€", AlertDetector.money(48_000_000));
        assertEquals("800 k€", AlertDetector.money(800_000));
    }
}
