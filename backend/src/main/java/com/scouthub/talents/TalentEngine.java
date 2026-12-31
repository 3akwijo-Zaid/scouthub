package com.scouthub.talents;

import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Ranks the young players of a season. A mark out of 100 made of three things a scout can check:
 * <ul>
 *   <li><b>production</b> (50 points): his figures per 90 minutes, ranked among all the players of his line,
 *       whatever their age;</li>
 *   <li><b>playing time</b> (35 points): his share of the minutes his club has played. A coach who starts a
 *       seventeen-year-old is already an opinion;</li>
 *   <li><b>precocity</b> (15 points): the younger, the more there is to come.</li>
 * </ul>
 * Someone who has played 100 minutes and scored is not the best striker in Europe: figures are pulled towards
 * the average of the line as if everybody had also played {@value #AVERAGE_MATCHES} average matches.
 */
public final class TalentEngine {

    static final double AVERAGE_MATCHES = 6;
    /** Players who set the scale of their line. */
    static final int REFERENCE_MINUTES = 450;
    /** An "older brother" is established: at least this age, and a regular. */
    static final int ESTABLISHED_AGE = 23;
    static final int ESTABLISHED_MINUTES = 900;
    static final double STRENGTH_PERCENTILE = 70;
    static final String GOALKEEPER = "Goalkeeper";

    /** {@code production} and {@code model} are null for goalkeepers: the source has no figures for them. */
    public record Ranked(SeasonLine player, double score, Double production, double playingShare,
                         Map<TalentMetric, Double> percentiles, List<TalentMetric> strengths,
                         SeasonLine model, Double similarity) {
    }

    private final List<SeasonLine> season;
    private final Map<Long, Integer> clubMinutes = new HashMap<>();
    private final Map<String, Scale> scales = new HashMap<>();

    public TalentEngine(List<SeasonLine> season) {
        this.season = season;
        for (SeasonLine p : season) {
            if (p.clubId() != null) {
                clubMinutes.merge(p.clubId(), p.minutes(), Math::max);
            }
        }
    }

    /** Players of the season aged {@code maxAge} or less who pass the filters, best first. */
    public List<Ranked> rank(int maxAge, int minMinutes, String position, String league, int limit) {
        return rank(0, maxAge, minMinutes, position, league, limit);
    }

    public List<Ranked> rank(int minAge, int maxAge, int minMinutes, String position, String league, int limit) {
        return season.stream()
                .filter(p -> p.age() != null && p.age() >= minAge && p.age() <= maxAge && p.minutes() >= Math.max(1, minMinutes))
                .filter(p -> p.position() != null && (position.isEmpty() || position.equalsIgnoreCase(p.position())))
                .filter(p -> league.isEmpty() || league.equalsIgnoreCase(p.league()))
                .map(this::evaluate)
                .sorted(Comparator.comparingDouble(Ranked::score).reversed().thenComparing(r -> r.player().id()))
                .limit(limit)
                .map(r -> r.production() == null ? r : withModel(r))
                .toList();
    }

    private Ranked evaluate(SeasonLine p) {
        double share = Math.min(1, (double) p.minutes() / clubMinutes.getOrDefault(p.clubId(), p.minutes()));
        double precocity = Math.max(0, Math.min(1, (22 - p.age()) / 6.0));
        if (GOALKEEPER.equals(p.position())) {
            return new Ranked(p, 100 * (0.7 * share + 0.3 * precocity), null, share, Map.of(), List.of(), null, null);
        }
        Map<TalentMetric, Double> percentiles = scale(p.position()).percentiles(p);
        double production = 0;
        for (TalentMetric m : TalentMetric.values()) {
            production += m.weight(p.position()) * percentiles.get(m);
        }
        List<TalentMetric> strengths = Arrays.stream(TalentMetric.values())
                .filter(m -> p.count(m) > 0 && percentiles.get(m) >= STRENGTH_PERCENTILE)
                .sorted(Comparator.comparingDouble((TalentMetric m) -> percentiles.get(m) * Math.sqrt(m.weight(p.position()))).reversed())
                .limit(2)
                .toList();
        return new Ranked(p, 0.5 * production + 35 * share + 15 * precocity, production, share, percentiles, strengths, null, null);
    }

    /** The established player of the same line, and of the same role when we know it, whose figures are the closest. */
    private Ranked withModel(Ranked r) {
        SeasonLine young = r.player();
        SeasonLine best = null;
        double bestGap = Double.MAX_VALUE;
        for (SeasonLine p : season) {
            if (p.age() == null || p.age() < ESTABLISHED_AGE || p.minutes() < ESTABLISHED_MINUTES
                    || !young.position().equals(p.position())
                    || (young.subPosition() != null && !Objects.equals(young.subPosition(), p.subPosition()))) {
                continue;
            }
            Map<TalentMetric, Double> his = scale(p.position()).percentiles(p);
            double gap = 0;
            for (TalentMetric m : TalentMetric.values()) {
                gap += m.weight(p.position()) * Math.abs(his.get(m) - r.percentiles().get(m));
            }
            if (gap < bestGap) {
                bestGap = gap;
                best = p;
            }
        }
        return best == null ? r : new Ranked(young, r.score(), r.production(), r.playingShare(), r.percentiles(),
                r.strengths(), best, 100 - bestGap);
    }

    private Scale scale(String position) {
        return scales.computeIfAbsent(position, line -> new Scale(season.stream()
                .filter(p -> line.equals(p.position()) && p.minutes() >= REFERENCE_MINUTES).toList()));
    }

    /** Average and sorted figures of the regulars of one line. */
    private static final class Scale {
        private final Map<TalentMetric, Double> average = new EnumMap<>(TalentMetric.class);
        private final Map<TalentMetric, double[]> sorted = new EnumMap<>(TalentMetric.class);
        private final Map<Long, Map<TalentMetric, Double>> known = new HashMap<>();

        Scale(List<SeasonLine> regulars) {
            double matches = regulars.stream().mapToInt(SeasonLine::minutes).sum() / 90.0;
            for (TalentMetric m : TalentMetric.values()) {
                double total = regulars.stream().mapToDouble(p -> p.count(m)).sum();
                average.put(m, matches == 0 ? 0 : total / matches);
                sorted.put(m, regulars.stream().mapToDouble(p -> steady(p, m)).sorted().toArray());
            }
        }

        /** Per 90 minutes, as if he had also played a few average matches. */
        private double steady(SeasonLine p, TalentMetric m) {
            return (p.count(m) + average.get(m) * AVERAGE_MATCHES) / (p.minutes() / 90.0 + AVERAGE_MATCHES);
        }

        Map<TalentMetric, Double> percentiles(SeasonLine p) {
            return known.computeIfAbsent(p.id(), id -> {
                Map<TalentMetric, Double> result = new EnumMap<>(TalentMetric.class);
                for (TalentMetric m : TalentMetric.values()) {
                    result.put(m, percentile(sorted.get(m), steady(p, m)));
                }
                return result;
            });
        }

        /** Share of the values below, equal ones counting for half. */
        private static double percentile(double[] values, double value) {
            if (values.length == 0) {
                return 50;
            }
            int below = 0;
            int equal = 0;
            for (double v : values) {
                if (Math.abs(v - value) < 1e-9) {
                    equal++;
                } else if (v < value) {
                    below++;
                }
            }
            return 100 * (below + equal / 2.0) / values.length;
        }
    }

}
