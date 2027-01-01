package com.scouthub.matches;

import com.scouthub.dashboards.DashboardNotFoundException;
import com.scouthub.dashboards.DashboardQueryException;
import com.scouthub.matches.dto.MatchDtos.FirstTime;
import com.scouthub.matches.dto.MatchDtos.FollowedClub;
import com.scouthub.matches.dto.MatchDtos.Match;
import com.scouthub.matches.dto.MatchDtos.PlayerMatch;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/** The calendar, the teams a user follows, and the matches of a player. */
@Service
public class MatchService {

    static final int MAX_DAYS = 45;
    static final int YOUNG = 20;

    private final MatchRepository repository;

    public MatchService(MatchRepository repository) {
        this.repository = repository;
    }

    /** Without dates: from last week to next week. */
    @Transactional(readOnly = true)
    public List<Match> matches(String email, LocalDate from, LocalDate to, String league, Long clubId, boolean mine) {
        LocalDate start = from != null ? from : to != null ? to.minusDays(7) : LocalDate.now().minusDays(7);
        LocalDate end = to != null ? to : start.plusDays(14);
        long days = ChronoUnit.DAYS.between(start, end);
        // one team or one's own matches: a whole season is a short list
        if (days < 0 || days > (mine || clubId != null ? 400 : MAX_DAYS)) {
            throw new DashboardQueryException("Choisissez une période de " + MAX_DAYS + " jours au plus.");
        }
        return repository.matches(user(email), start, end, league, clubId, mine);
    }

    @Transactional
    public void follow(String email, long clubId) {
        if (!repository.follow(user(email), clubId)) {
            throw new DashboardNotFoundException("Club " + clubId + " introuvable.");
        }
    }

    @Transactional
    public void unfollow(String email, long clubId) {
        repository.unfollow(user(email), clubId);
    }

    @Transactional(readOnly = true)
    public List<FollowedClub> followedClubs(String email) {
        return repository.followedClubs(user(email));
    }

    @Transactional(readOnly = true)
    public List<PlayerMatch> playerMatches(long playerId) {
        return repository.playerMatches(playerId);
    }

    @Transactional(readOnly = true)
    public Match match(String email, long id) {
        return repository.match(user(email), id).orElseThrow(() -> new DashboardNotFoundException("Match " + id + " introuvable."));
    }

    @Transactional(readOnly = true)
    public List<FirstTime> firstTimes(String email, int days, int limit) {
        if (days < 1 || days > 120 || limit < 1 || limit > 100) {
            throw new DashboardQueryException("days doit être entre 1 et 120, limit entre 1 et 100.");
        }
        return repository.firstTimes(user(email), YOUNG, days, limit);
    }

    private UUID user(String email) {
        return repository.userId(email).orElseThrow(() -> new DashboardNotFoundException("Utilisateur introuvable."));
    }
}
