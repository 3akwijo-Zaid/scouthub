package com.scouthub.twins;

import java.util.Locale;
import java.util.Optional;

/**
 * The per-90 statistics a statistical twin is computed on. They are the eight FBref
 * columns stored on {@code players}; the order here is the order of every stats array
 * in this package.
 */
public enum TwinMetric {

    GOALS("goalsP90", "goals_p90", "Buts"),
    ASSISTS("assistsP90", "assists_p90", "Passes décisives"),
    XG("xgP90", "xg_p90", "xG"),
    PROG_PASSES("progPassesP90", "prog_passes_p90", "Passes progressives"),
    PROG_CARRIES("progCarriesP90", "prog_carries_p90", "Conduites progressives"),
    TACKLES("tacklesP90", "tackles_p90", "Tacles"),
    INTERCEPTIONS("interceptionsP90", "interceptions_p90", "Interceptions"),
    DRIBBLES("dribblesP90", "dribbles_p90", "Dribbles réussis");

    private final String key;
    private final String column;
    private final String label;

    TwinMetric(String key, String column, String label) {
        this.key = key;
        this.column = column;
        this.label = label;
    }

    /** Name used in the API (same as the PlayerDto field). */
    public String key() {
        return key;
    }

    /** Column in the players table. */
    public String column() {
        return column;
    }

    /** French label shown in the web app. */
    public String label() {
        return label;
    }

    public static Optional<TwinMetric> fromKey(String key) {
        if (key == null) {
            return Optional.empty();
        }
        String wanted = key.trim().toLowerCase(Locale.ROOT);
        for (TwinMetric metric : values()) {
            if (metric.key.toLowerCase(Locale.ROOT).equals(wanted)) {
                return Optional.of(metric);
            }
        }
        return Optional.empty();
    }
}
