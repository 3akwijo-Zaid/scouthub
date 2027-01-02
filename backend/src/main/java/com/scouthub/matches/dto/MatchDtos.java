package com.scouthub.matches.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.scouthub.alerts.dto.AlertDtos.MatchInfo;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/** Response bodies of /matches, /clubs and /players/{id}/matches. Unknown values are omitted. */
public final class MatchDtos {

    private MatchDtos() {
    }

    /** One match of the calendar. {@code mine}: a team or a player the reader follows is in it. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Match(long id, String season, String league, Integer matchday, LocalDate day, OffsetDateTime kickoff,
                        long homeClubId, String home, long awayClubId, String away, Integer homeGoals, Integer awayGoals,
                        boolean mine, List<Event> events, Live live) {
    }

    /** Score and clock while the match is being played, from the provider. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Live(String state, String displayClock, Integer clock, int homeGoals, int awayGoals) {
    }

    /** GOAL, YELLOW or RED. {@code mine}: the reader follows this player. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Event(String kind, long playerId, String playerName, Integer age, long clubId, int minute, boolean mine) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FollowedClub(long id, String name, String league, MatchInfo lastMatch, MatchInfo nextMatch) {
    }

    /** What a player did in one match. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PlayerMatch(String season, MatchInfo match, int minutes, int goals, int assists, Double xg) {
    }

    /** The first time a young player came on (DEBUT), played a whole match (FULL) or scored (GOAL), in the matches we hold. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FirstTime(String kind, long playerId, String playerName, String position, Integer age, boolean followed,
                            int minutes, MatchInfo match) {
    }
}
