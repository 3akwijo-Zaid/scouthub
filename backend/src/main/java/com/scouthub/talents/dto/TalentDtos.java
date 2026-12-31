package com.scouthub.talents.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/** Response bodies of {@code /talents} and {@code /players/{id}/seasons}. */
public final class TalentDtos {

    private TalentDtos() {
    }

    /** {@code percentile}: rank among all the players of his line this season, whatever their age. */
    public record Figure(String key, String label, int total, double percentile) {
    }

    /** The established player whose season looks the most like his. */
    public record Model(long id, String name, String club, Long clubId, double similarity) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Talent(
            long id, String name, int age, String nationality, String position, String subPosition,
            String club, Long clubId, String league, Long marketValue,
            int matches, int starts, int minutes, int goals, int assists,
            double score, Double production, double playingShare,
            List<Figure> figures, List<String> strengths, Model playsLike) {
    }

    /** {@code season} is null, and the list empty, while no season is loaded. */
    public record TalentPage(String season, int maxAge, List<Talent> talents) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SeasonFigures(
            String season, String club, Long clubId, String league, Integer matches, Integer starts, int minutes,
            Integer goals, Integer assists, Integer shots, Integer tacklesWon, Integer interceptions,
            Double xg, String source, List<SeasonStat> stats) {
    }

    /**
     * One statistic of a season. {@code percentile}: rank among the players of his role that same season,
     * null when he played too little or when they are too few.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SeasonStat(String key, String label, double value, Integer percentile) {
    }

    /** {@code statsSeason}: the season described by the per-90 profile of the player. */
    public record PlayerSeasons(String statsSeason, String currentSeason, List<SeasonFigures> seasons) {
    }

    /**
     * {@code current}: the season being played, null while none is loaded. {@code stats}: the one described by the
     * per-90 profiles. {@code available}: all of them, the latest first.
     */
    public record SeasonList(String current, String stats, List<String> available) {
    }
}
