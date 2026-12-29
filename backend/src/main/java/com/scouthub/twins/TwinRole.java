package com.scouthub.twins;

import java.util.Locale;

/**
 * What a player is on the pitch for. It decides who he is measured against, which players can be his
 * twin, and what counts: goals weigh twelve times more than tackles for a striker, and the opposite
 * holds for a centre-back. Weights are in {@link TwinMetric} order.
 */
public enum TwinRole {

    //                                goals assists xG  prog.passes carries tackles interceptions dribbles
    STRIKER("avants-centres",         3,    1,    2,    0.75, 1.25, 0.25, 0.25, 1.25),
    WINGER("ailiers",                 2.5,  2,    1.5,  1.25, 2,    0.5,  0.25, 2),
    PLAYMAKER("milieux offensifs",    2,    2.5,  1.5,  2.5,  1.5,  0.75, 0.5,  1.5),
    MIDFIELDER("milieux centraux",    1.25, 1.5,  0.75, 3,    1.5,  1.5,  1.25, 1),
    HOLDER("milieux défensifs",       0.5,  0.5,  0.5,  3,    1,    3,    3,    0.5),
    FULL_BACK("latéraux",             0.75, 1.75, 0.5,  2.5,  2,    2,    2,    1.25),
    CENTRE_BACK("défenseurs centraux", 0.75, 0.25, 0.5, 3,    0.75, 3,    3,    0.25);

    private final String label;
    private final double[] weights;

    TwinRole(String label, double... weights) {
        this.label = label;
        this.weights = weights;
    }

    /** Plural French name, as in "devant 97 % des avants-centres". */
    public String label() {
        return label;
    }

    public double weight(TwinMetric metric) {
        return weights[metric.ordinal()];
    }

    /** Role of a precise position ("Left-Back"); null for a broad one ("Defender") or an unknown one. */
    public static TwinRole of(String subPosition) {
        if (subPosition == null) {
            return null;
        }
        return switch (subPosition.trim().toLowerCase(Locale.ROOT)) {
            case "centre-forward", "second striker" -> STRIKER;
            case "left winger", "right winger", "left midfield", "right midfield" -> WINGER;
            case "attacking midfield" -> PLAYMAKER;
            case "central midfield" -> MIDFIELDER;
            case "defensive midfield" -> HOLDER;
            case "left-back", "right-back" -> FULL_BACK;
            case "centre-back" -> CENTRE_BACK;
            default -> null;
        };
    }

    /** Best guess when only the line is known; null when even that is unknown. */
    public static TwinRole ofLine(String position) {
        if (position == null) {
            return null;
        }
        return switch (position.trim().toLowerCase(Locale.ROOT)) {
            case "attack" -> WINGER;
            case "midfield" -> MIDFIELDER;
            case "defender" -> CENTRE_BACK;
            default -> null;
        };
    }

    /** Roles a player moves between during a career: a winger can lead the attack, a full-back cannot. */
    public boolean near(TwinRole other) {
        return switch (this) {
            case STRIKER -> other == WINGER;
            case WINGER -> other == STRIKER || other == PLAYMAKER;
            case PLAYMAKER -> other == WINGER || other == MIDFIELDER;
            case MIDFIELDER -> other == PLAYMAKER || other == HOLDER;
            case HOLDER -> other == MIDFIELDER;
            case FULL_BACK, CENTRE_BACK -> false;
        };
    }
}
