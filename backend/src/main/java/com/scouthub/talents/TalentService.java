package com.scouthub.talents;

import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.players.PlayerQueryException;
import com.scouthub.talents.TalentEngine.Ranked;
import com.scouthub.talents.dto.TalentDtos.Figure;
import com.scouthub.talents.dto.TalentDtos.Model;
import com.scouthub.talents.dto.TalentDtos.PlayerSeasons;
import com.scouthub.talents.dto.TalentDtos.SeasonFigures;
import com.scouthub.talents.dto.TalentDtos.SeasonList;
import com.scouthub.talents.dto.TalentDtos.Talent;
import com.scouthub.talents.dto.TalentDtos.TalentPage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/** "One to watch": the young players of the current season, ranked by {@link TalentEngine}. */
@Service
public class TalentService {

    static final int MIN_AGE = 15;
    static final int MAX_AGE = 23;
    static final int MAX_LIMIT = 100;

    private final TalentRepository repository;

    public TalentService(TalentRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public TalentPage talents(int minAge, int maxAge, int minMinutes, String position, String league, int limit) {
        if (maxAge < MIN_AGE || maxAge > MAX_AGE) {
            throw new PlayerQueryException("maxAge doit être entre " + MIN_AGE + " et " + MAX_AGE + ".");
        }
        if (minAge > maxAge) {
            throw new PlayerQueryException("minAge ne peut pas dépasser maxAge.");
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new PlayerQueryException("limit doit être entre 1 et " + MAX_LIMIT + ".");
        }
        String season = repository.currentSeason().orElse(null);
        if (season == null) {
            return new TalentPage(null, maxAge, List.of());
        }
        List<Talent> talents = new TalentEngine(repository.season(season))
                .rank(minAge, maxAge, minMinutes, trim(position), trim(league), limit).stream()
                .map(TalentService::toDto)
                .toList();
        return new TalentPage(season, maxAge, talents);
    }

    @Transactional(readOnly = true)
    public PlayerSeasons seasons(long playerId) {
        String statsSeason = repository.statsSeason(playerId).orElseThrow(() -> new PlayerNotFoundException(playerId));
        List<SeasonProfile.Line> lines = repository.profileLines(playerId);
        List<SeasonFigures> seasons = repository.playerSeasons(playerId).stream()
                .map(s -> withStats(s, playerId, lines))
                .toList();
        return new PlayerSeasons(statsSeason, repository.currentSeason().orElse(null), seasons);
    }

    /** Which seasons the base holds, so that no page has to write one down. */
    @Transactional(readOnly = true)
    public SeasonList seasonList() {
        return new SeasonList(repository.currentSeason().orElse(null), repository.profileSeason().orElse(null), repository.seasons());
    }

    private static SeasonFigures withStats(SeasonFigures s, long playerId, List<SeasonProfile.Line> lines) {
        return lines.stream()
                .filter(l -> l.playerId() == playerId && l.season().equals(s.season()) && !"Goalkeeper".equals(l.position()))
                .findFirst()
                .map(line -> new SeasonFigures(s.season(), s.club(), s.clubId(), s.league(), s.matches(), s.starts(), s.minutes(),
                        s.goals(), s.assists(), s.shots(), s.tacklesWon(), s.interceptions(), s.xg(), s.source(),
                        SeasonProfile.of(line, lines)))
                .orElse(s);
    }

    static Talent toDto(Ranked r) {
        SeasonLine p = r.player();
        List<Figure> figures = new ArrayList<>();
        r.percentiles().forEach((m, percentile) ->
                figures.add(new Figure(m.key(), m.label(), (int) p.count(m), round(percentile))));
        Model model = r.model() == null ? null : new Model(r.model().id(), r.model().name(), r.model().club(),
                r.model().clubId(), round(r.similarity()));
        return new Talent(p.id(), p.name(), p.age(), p.nationality(), p.position(), p.subPosition(), p.club(), p.clubId(),
                p.league(), p.marketValue(), p.matches(), p.starts(), p.minutes(), p.goals(), p.assists(),
                round(r.score()), r.production() == null ? null : round(r.production()), round(100 * r.playingShare()),
                figures, r.strengths().stream().map(TalentMetric::key).toList(), model);
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }

    private static String trim(String value) {
        return value == null ? "" : value.trim();
    }
}
