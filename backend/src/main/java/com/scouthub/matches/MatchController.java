package com.scouthub.matches;

import com.scouthub.matches.dto.MatchDtos.FirstTime;
import com.scouthub.matches.dto.MatchDtos.FollowedClub;
import com.scouthub.matches.dto.MatchDtos.Match;
import com.scouthub.matches.dto.MatchDtos.PlayerMatch;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/** Results, matches to come and followed teams. Contract in docs/api/openapi.yaml. */
@RestController
@Tag(name = "Matches", description = "Calendrier, résultats, équipes suivies")
public class MatchController {

    private final MatchService service;
    private final LineupService lineups;

    public MatchController(MatchService service, LineupService lineups) {
        this.service = service;
        this.lineups = lineups;
    }

    @GetMapping("/matches")
    @Operation(summary = "Matchs d'une période, avec buts et cartons")
    public List<Match> matches(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                               @RequestParam(required = false) String league,
                               @RequestParam(required = false) Long clubId,
                               @RequestParam(defaultValue = "false") boolean mine,
                               Authentication auth) {
        return service.matches(auth.getName(), from, to, league, clubId, mine).stream().map(lineups::withLiveCached).toList();
    }

    @GetMapping("/matches/{id}")
    @Operation(summary = "Un match, avec ses buts et ses cartons")
    public Match match(@PathVariable long id, Authentication auth) {
        return lineups.withLive(service.match(auth.getName(), id));
    }

    @GetMapping("/matches/{id}/lineups")
    @Operation(summary = "Compositions du match (API-Football, mises en cache)")
    public JsonNode lineups(@PathVariable long id) {
        return lineups.lineups(id);
    }

    @GetMapping("/matches/clubs/{clubId}/latest-lineup")
    @Operation(summary = "Dernière composition connue pour un club")
    public JsonNode latestClubLineup(@PathVariable long clubId) {
        return lineups.latestForClub(clubId);
    }

    @GetMapping("/matches/first-times")
    @Operation(summary = "Jeunes joueurs : premiers matchs, premiers matchs complets et premiers buts")
    public List<FirstTime> firstTimes(@RequestParam(defaultValue = "30") int days,
                                      @RequestParam(defaultValue = "24") int limit, Authentication auth) {
        return service.firstTimes(auth.getName(), days, limit);
    }

    @GetMapping("/matches/players/{playerId}")
    @Operation(summary = "Match par match : minutes, buts et passes d'un joueur")
    public List<PlayerMatch> playerMatches(@PathVariable long playerId) {
        return service.playerMatches(playerId);
    }

    @GetMapping("/followed-clubs")
    @Operation(summary = "Équipes suivies, avec leur dernier et leur prochain match")
    public List<FollowedClub> followedClubs(Authentication auth) {
        return service.followedClubs(auth.getName());
    }

    @PutMapping("/followed-clubs/{clubId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Suivre une équipe")
    public void follow(@PathVariable long clubId, Authentication auth) {
        service.follow(auth.getName(), clubId);
    }

    @DeleteMapping("/followed-clubs/{clubId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Ne plus suivre une équipe")
    public void unfollow(@PathVariable long clubId, Authentication auth) {
        service.unfollow(auth.getName(), clubId);
    }
}
