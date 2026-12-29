package com.scouthub.talents;

/** The figures known for every player during the season, and what each is worth by line. */
public enum TalentMetric {
    GOALS("goals", "Buts", 0.35, 0.20, 0.10),
    ASSISTS("assists", "Passes décisives", 0.25, 0.25, 0.15),
    SHOTS("shots", "Tirs", 0.25, 0.15, 0.05),
    TACKLES_WON("tacklesWon", "Tacles gagnés", 0.075, 0.20, 0.35),
    INTERCEPTIONS("interceptions", "Interceptions", 0.075, 0.20, 0.35);

    private final String key;
    private final String label;
    private final double attack;
    private final double midfield;
    private final double defence;

    TalentMetric(String key, String label, double attack, double midfield, double defence) {
        this.key = key;
        this.label = label;
        this.attack = attack;
        this.midfield = midfield;
        this.defence = defence;
    }

    public String key() { return key; }
    public String label() { return label; }

    double weight(String position) {
        return switch (position) {
            case "Attack" -> attack;
            case "Defender" -> defence;
            default -> midfield;
        };
    }
}
