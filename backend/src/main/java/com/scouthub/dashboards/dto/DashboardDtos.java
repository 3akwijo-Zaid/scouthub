package com.scouthub.dashboards.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDate;
import java.util.List;

/** Response bodies of the club and league dashboards ({@code /dashboards}). Unknown values are omitted. */
public final class DashboardDtos {

    private DashboardDtos() {
    }

    /** A player in a dashboard list (top 5, squad). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PlayerRow(
            long id,
            String name,
            String position,
            String subPosition,
            Long clubId,
            String club,
            Integer age,
            Long marketValue,
            Integer minutes,
            Double goalsP90,
            Double assistsP90,
            LocalDate contractExpiration) {
    }

    /** Headline numbers of one league. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record LeagueKpi(
            String code,
            String name,
            String country,
            int clubs,
            int players,
            Double averageAge,
            Long totalMarketValue,
            Long medianMarketValue,
            int under23,
            int expiringContracts,
            PlayerRow mostValuable,
            PlayerRow topScorer) {
    }

    public record LeaguesOverview(List<LeagueKpi> leagues, LocalDate expiringBefore) {
    }

    /** One club in a league table. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ClubRow(
            long id,
            String name,
            int players,
            Double averageAge,
            Long squadValue,
            int valueRank,
            int under23,
            int expiringContracts) {
    }

    public record CountRow(String label, int players, Long marketValue) {
    }

    public record LeagueDashboard(
            LeagueKpi league,
            List<ClubRow> clubs,
            List<CountRow> positions,
            List<PlayerRow> mostValuable,
            List<PlayerRow> topScorers,
            List<PlayerRow> topCreators,
            LocalDate expiringBefore) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ClubKpi(
            long id,
            String name,
            String league,
            String leagueName,
            String country,
            int players,
            Double averageAge,
            Long squadValue,
            Integer valueRank,
            int leagueClubs,
            int under23,
            int expiringContracts) {
    }

    public record ClubDashboard(
            ClubKpi club,
            List<CountRow> positions,
            List<CountRow> ageBands,
            List<PlayerRow> squad,
            LocalDate expiringBefore) {
    }
}
