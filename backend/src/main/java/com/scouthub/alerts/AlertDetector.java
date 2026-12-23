package com.scouthub.alerts;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Decides which alerts a followed player deserves. Pure logic, no database.
 * <p>
 * Comparisons are made against the numbers <em>last seen</em> for the watch row, which only
 * move when an alert is raised (or when a value appears for the first time). A slow drift
 * therefore still triggers once it adds up to the threshold, instead of being swallowed by
 * small steps between two imports.
 * <ul>
 *   <li><b>Value</b>: market value moved by at least the user's threshold (default 10 %).</li>
 *   <li><b>Form</b>: goals + assists per 90 moved by at least {@value #FORM_MIN_ABSOLUTE}
 *       and by at least {@value #FORM_MIN_PCT} % (or from zero), so 0.02 to 0.04 is not
 *       reported as "+100 %".</li>
 * </ul>
 */
public final class AlertDetector {

    static final double FORM_MIN_ABSOLUTE = 0.10;
    static final double FORM_MIN_PCT = 25.0;

    private AlertDetector() {
    }

    /** Numbers last seen for one watch row (null = never seen). */
    public record Seen(Long value, Double goalsP90, Double assistsP90, Double xgP90, Integer minutes) {

        Double form() {
            return goalsP90 == null || assistsP90 == null ? null : goalsP90 + assistsP90;
        }
    }

    /** Current numbers of the player. */
    public record Current(String playerName, Long value, Double goalsP90, Double assistsP90, Double xgP90,
                          Integer minutes) {

        Double form() {
            return goalsP90 == null || assistsP90 == null ? null : goalsP90 + assistsP90;
        }
    }

    public record Detected(AlertKind kind, double oldValue, double newValue, Double changePct, String message) {
    }

    /** Alerts to raise and the numbers to store as "last seen" afterwards. */
    public record Outcome(List<Detected> alerts, Seen nextSeen) {

        public boolean snapshotChanged(Seen before) {
            return !nextSeen.equals(before);
        }
    }

    public static Outcome detect(Seen seen, Current now, int valueThresholdPct) {
        List<Detected> alerts = new ArrayList<>(2);
        Long nextValue = seen.value();
        Double nextGoals = seen.goalsP90();
        Double nextAssists = seen.assistsP90();
        Double nextXg = seen.xgP90();
        Integer nextMinutes = seen.minutes();

        // value
        if (now.value() != null) {
            if (seen.value() == null || seen.value() <= 0) {
                nextValue = now.value();
            } else if (!now.value().equals(seen.value())) {
                double pct = 100.0 * (now.value() - seen.value()) / seen.value();
                if (Math.abs(pct) >= valueThresholdPct) {
                    AlertKind kind = pct > 0 ? AlertKind.VALUE_UP : AlertKind.VALUE_DOWN;
                    alerts.add(new Detected(kind, seen.value(), now.value(), round(pct, 1),
                            "Valeur de " + now.playerName() + " : " + money(seen.value()) + " → "
                                    + money(now.value()) + " (" + signedPct(pct) + ")"));
                    nextValue = now.value();
                }
            }
        }

        // form (goals + assists per 90)
        Double before = seen.form();
        Double after = now.form();
        if (after != null) {
            boolean firstTime = before == null;
            boolean alert = false;
            if (!firstTime) {
                double diff = after - before;
                Double pct = before > 0 ? 100.0 * diff / before : null;
                if (Math.abs(diff) >= FORM_MIN_ABSOLUTE && (pct == null || Math.abs(pct) >= FORM_MIN_PCT)) {
                    AlertKind kind = diff > 0 ? AlertKind.FORM_UP : AlertKind.FORM_DOWN;
                    alerts.add(new Detected(kind, round(before, 3), round(after, 3),
                            pct == null ? null : round(pct, 1),
                            "Forme de " + now.playerName() + (diff > 0 ? " en hausse" : " en baisse")
                                    + " : " + decimal(before) + " → " + decimal(after)
                                    + " buts + passes décisives par 90"
                                    + (pct == null ? "" : " (" + signedPct(pct) + ")")));
                    alert = true;
                }
            }
            if (firstTime || alert) {
                nextGoals = now.goalsP90();
                nextAssists = now.assistsP90();
                nextXg = now.xgP90();
                nextMinutes = now.minutes();
            }
        }

        return new Outcome(List.copyOf(alerts), new Seen(nextValue, nextGoals, nextAssists, nextXg, nextMinutes));
    }

    static String money(long value) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE);
        if (value >= 1_000_000) {
            double m = value / 1_000_000.0;
            f.setMaximumFractionDigits(m < 10 ? 1 : 0);
            return f.format(m) + " M€";
        }
        f.setMaximumFractionDigits(0);
        return f.format(value / 1000.0) + " k€";
    }

    private static String decimal(double v) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return f.format(v);
    }

    private static String signedPct(double pct) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.FRANCE);
        f.setMaximumFractionDigits(0);
        return (pct > 0 ? "+" : "−") + f.format(Math.abs(pct)) + " %";
    }

    private static double round(double v, int decimals) {
        double factor = Math.pow(10, decimals);
        return Math.round(v * factor) / factor;
    }
}
