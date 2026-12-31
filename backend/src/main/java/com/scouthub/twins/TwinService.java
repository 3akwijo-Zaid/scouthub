package com.scouthub.twins;

import com.scouthub.common.metrics.ScoutHubMetrics;
import com.scouthub.players.PlayerNotFoundException;
import com.scouthub.twins.dto.TwinDtos.MetricGap;
import com.scouthub.twins.dto.TwinDtos.MetricValue;
import com.scouthub.twins.dto.TwinDtos.ScoutedProfile;
import com.scouthub.twins.dto.TwinDtos.TwinMatch;
import com.scouthub.twins.dto.TwinDtos.TwinPlayer;
import com.scouthub.twins.dto.TwinDtos.TwinResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Statistical twin search: "which players have the same statistical profile as this one?".
 * Two entry points:
 * <ul>
 *   <li>a player of the base, e.g. to find a replacement for a player who left
 *       ({@code excludeOwnClub}, budget and age caps);</li>
 *   <li>a scouted player who is not in the base, described by his per-90 values.</li>
 * </ul>
 * Scoring is done by {@link TwinEngine} on the scale of the target's role ({@link TwinScale}); this class
 * loads the pool and applies the filters.
 */
@Service
public class TwinService {

    static final int MIN_METRICS = 3;
    static final int DEFAULT_LIMIT = 10;
    static final int MAX_LIMIT = 50;
    static final String ANY_POSITION = "any";

    private final TwinRepository repository;

    public TwinService(TwinRepository repository) {
        this.repository = repository;
    }

    /**
     * Search filters, shared by both endpoints. Null = no filter. {@code unknownValue} keeps, under a budget cap,
     * the players whose market value is not in the base: most of the young ones who came up this season.
     */
    public record Filters(String position, Integer maxAge, Long maxValue, String league,
                          boolean excludeOwnClub, Integer limit, List<String> metrics, boolean unknownValue) {

        public Filters(String position, Integer maxAge, Long maxValue, String league,
                       boolean excludeOwnClub, Integer limit, List<String> metrics) {
            this(position, maxAge, maxValue, league, excludeOwnClub, limit, metrics, false);
        }

        public static Filters none() {
            return new Filters(null, null, null, null, false, null, null);
        }
    }

    @Transactional(readOnly = true)
    public TwinResponse forPlayer(long playerId, Filters filters) {
        return ScoutHubMetrics.twinSearch("player", () -> searchForPlayer(playerId, filters));
    }

    private TwinResponse searchForPlayer(long playerId, Filters filters) {
        TwinRepository.PlayerRow row = repository.findPlayer(playerId)
                .orElseThrow(() -> new PlayerNotFoundException(playerId));
        TwinCandidate target = row.identity();
        if (row.goalkeeper()) {
            throw new TwinUnavailableException(target.name()
                    + " est gardien : la base ne contient pas de statistiques de gardien, pas de Statistical Twin possible.");
        }
        long known = Arrays.stream(row.stats()).filter(Objects::nonNull).count();
        if (known < MIN_METRICS) {
            throw new TwinUnavailableException("Les statistiques FBref de " + target.name()
                    + " ne sont pas encore vérifiées : pas de Statistical Twin possible pour l'instant.");
        }
        Long excludedClub = filters.excludeOwnClub() ? target.clubId() : null;
        String excludedClubName = filters.excludeOwnClub() && target.clubId() == null ? target.club() : null;
        return search(toPlayer(target), row.stats(), filters, playerId, excludedClub, excludedClubName);
    }

    @Transactional(readOnly = true)
    public TwinResponse forProfile(ScoutedProfile profile, Filters filters) {
        return ScoutHubMetrics.twinSearch("scouted", () -> searchForProfile(profile, filters));
    }

    private TwinResponse searchForProfile(ScoutedProfile profile, Filters filters) {
        String name = isBlank(profile.name()) ? "Joueur scouté" : profile.name().trim();
        // the form sends a precise position ("Left Winger"); a broad one ("Attack") works too
        boolean precise = TwinRole.of(profile.position()) != null;
        TwinPlayer target = new TwinPlayer(null, name, precise ? null : blankToNull(profile.position()),
                precise ? profile.position().trim() : null,
                blankToNull(profile.club()), null, null, null, null, null);
        String excludedClubName = filters.excludeOwnClub() ? blankToNull(profile.club()) : null;
        return search(target, profile.stats(), filters, null, null, excludedClubName);
    }

    private TwinResponse search(TwinPlayer target, Double[] targetStats, Filters filters,
                                Long excludedId, Long excludedClubId, String excludedClubName) {
        int limit = limit(filters.limit());
        Set<TwinMetric> metrics = metrics(filters.metrics());
        validateCaps(filters);

        List<TwinCandidate> pool = repository.loadPool();
        if (pool.isEmpty()) {
            throw new TwinUnavailableException("Aucun joueur avec des statistiques complètes : importez d'abord les joueurs.");
        }
        List<TwinMetric> used = TwinEngine.usable(targetStats, metrics);
        if (used.size() < MIN_METRICS) {
            throw new TwinUnavailableException("Il faut au moins " + MIN_METRICS
                    + " statistiques connues pour chercher un Statistical Twin (" + used.size() + " disponible(s)).");
        }
        TwinRole role = TwinRole.of(target.subPosition());
        TwinScale scale = TwinScale.of(role != null ? role : TwinRole.ofLine(target.position()), pool);
        List<TwinMetric> strengths = TwinEngine.strengths(targetStats, used, scale);

        List<TwinCandidate> candidates = new ArrayList<>();
        int setAside = 0;
        for (TwinCandidate c : pool) {
            if (keep(c, filters, target, excludedId, excludedClubId, excludedClubName)) {
                if (TwinEngine.shares(strengths, targetStats, c)) {
                    candidates.add(c);
                } else {
                    setAside++;
                }
            }
        }

        // a position the user asked for is not held against the players who have it
        TwinRole expected = isBlank(filters.position()) ? role : null;
        List<TwinMatch> twins = new ArrayList<>();
        for (TwinEngine.Scored s : TwinEngine.rank(targetStats, used, scale, expected, candidates, limit)) {
            List<MetricGap> breakdown = new ArrayList<>(used.size());
            for (TwinMetric m : used) {
                double mine = targetStats[m.ordinal()];
                double his = s.candidate().stat(m);
                breakdown.add(new MetricGap(m.key(), m.label(), round(mine, 3), round(his, 3),
                        round(scale.ranks().percentile(m, mine), 1), round(scale.ranks().percentile(m, his), 1),
                        round(s.lost()[m.ordinal()], 1)));
            }
            twins.add(new TwinMatch(toPlayer(s.candidate()), round(s.score(), 1), s.roleCost(),
                    valueRatio(target.marketValue(), s.candidate().marketValue()), breakdown));
        }

        List<MetricValue> profile = new ArrayList<>();
        for (TwinMetric m : TwinMetric.values()) {
            profile.add(value(m, targetStats[m.ordinal()], scale));
        }
        return new TwinResponse(target, profile, used.stream().map(TwinMetric::key).toList(),
                strengths.stream().map(TwinMetric::key).toList(), scale.peers(),
                pool.size(), candidates.size() + setAside, setAside, twins);
    }

    private static MetricValue value(TwinMetric m, Double value, TwinScale scale) {
        return new MetricValue(m.key(), m.label(), value == null ? null : round(value, 3),
                value == null ? null : round(scale.ranks().percentile(m, value), 1));
    }

    private static boolean keep(TwinCandidate c, Filters f, TwinPlayer target, Long excludedId,
                                Long excludedClubId, String excludedClubName) {
        if (excludedId != null && c.id() == excludedId) {
            return false;
        }
        if (!TwinScale.enoughMinutes(c) || !rightPosition(c, f.position(), target)) {
            return false;
        }
        if (!isBlank(f.league()) && (c.league() == null || !c.league().equalsIgnoreCase(f.league().trim()))) {
            return false;
        }
        if (excludedClubId != null && Objects.equals(c.clubId(), excludedClubId)) {
            return false;
        }
        if (excludedClubName != null && excludedClubName.equalsIgnoreCase(c.club())) {
            return false;
        }
        if (f.maxAge() != null) {
            Integer age = age(c.birthDate());
            if (age == null || age > f.maxAge()) {
                return false;
            }
        }
        if (f.maxValue() != null && (c.marketValue() == null ? !f.unknownValue() : c.marketValue() > f.maxValue())) {
            return false;
        }
        return true;
    }

    /**
     * Requested line ("Attack", "any"), else the target's own role or a neighbouring one. A full-back is
     * only replaced by a full-back of the same side.
     */
    static boolean rightPosition(TwinCandidate c, String requested, TwinPlayer target) {
        if (!isBlank(requested)) {
            return requested.trim().equalsIgnoreCase(ANY_POSITION) || requested.trim().equalsIgnoreCase(c.position());
        }
        TwinRole wanted = TwinRole.of(target.subPosition());
        if (wanted == null) {
            return isBlank(target.position()) || target.position().equalsIgnoreCase(c.position());
        }
        TwinRole his = TwinScale.roleOf(c);
        if (wanted == TwinRole.FULL_BACK) {
            return target.subPosition().equalsIgnoreCase(c.subPosition());
        }
        return his == wanted || (his != null && wanted.near(his));
    }

    static int limit(Integer requested) {
        if (requested == null) {
            return DEFAULT_LIMIT;
        }
        if (requested < 1 || requested > MAX_LIMIT) {
            throw new TwinQueryException("limit doit être entre 1 et " + MAX_LIMIT + ".");
        }
        return requested;
    }

    static Set<TwinMetric> metrics(List<String> keys) {
        if (keys == null || keys.stream().allMatch(TwinService::isBlank)) {
            return EnumSet.allOf(TwinMetric.class);
        }
        Set<TwinMetric> metrics = EnumSet.noneOf(TwinMetric.class);
        for (String key : keys) {
            if (isBlank(key)) {
                continue;
            }
            metrics.add(TwinMetric.fromKey(key).orElseThrow(() -> new TwinQueryException(
                    "Statistique inconnue : « " + key.trim() + " ».")));
        }
        if (metrics.size() < MIN_METRICS) {
            throw new TwinQueryException("Choisissez au moins " + MIN_METRICS + " statistiques.");
        }
        return metrics;
    }

    private static void validateCaps(Filters f) {
        if (f.maxAge() != null && (f.maxAge() < 15 || f.maxAge() > 45)) {
            throw new TwinQueryException("maxAge doit être entre 15 et 45.");
        }
        if (f.maxValue() != null && f.maxValue() < 0) {
            throw new TwinQueryException("maxValue doit être positif.");
        }
    }

    private static TwinPlayer toPlayer(TwinCandidate c) {
        return new TwinPlayer(c.id(), c.name(), c.position(), c.subPosition(), c.club(), c.clubId(),
                c.league(), age(c.birthDate()), c.marketValue(), c.minutes());
    }

    static Double valueRatio(Long targetValue, Long twinValue) {
        if (targetValue == null || twinValue == null || targetValue <= 0) {
            return null;
        }
        return round((double) twinValue / targetValue, 3);
    }

    static Integer age(LocalDate birthDate) {
        return birthDate == null ? null : Period.between(birthDate, LocalDate.now(ZoneOffset.UTC)).getYears();
    }

    private static double round(double value, int decimals) {
        double factor = Math.pow(10, decimals);
        return Math.round(value * factor) / factor;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String blankToNull(String s) {
        return isBlank(s) ? null : s.trim();
    }
}
