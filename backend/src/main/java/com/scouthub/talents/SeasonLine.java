package com.scouthub.talents;

/** What a player did this season in one of the five leagues (totals), and who he is. */
public record SeasonLine(
        long id, String name, Integer age, String nationality,
        String position, String subPosition,
        Long clubId, String club, String league, Long marketValue,
        int matches, int starts, int minutes,
        int goals, int assists, int shots, int tacklesWon, int interceptions) {

    double count(TalentMetric metric) {
        return switch (metric) {
            case GOALS -> goals;
            case ASSISTS -> assists;
            case SHOTS -> shots;
            case TACKLES_WON -> tacklesWon;
            case INTERCEPTIONS -> interceptions;
        };
    }
}
