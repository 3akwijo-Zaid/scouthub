package com.scouthub.talents;

import com.scouthub.talents.dto.TalentDtos.SeasonStat;
import com.scouthub.twins.TwinMetric;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * What a player did in one season, per 90 minutes, and where it placed him among the players of his role
 * <em>that</em> season. Ranks can then be compared from one season to the next, whatever the number of matches.
 */
final class SeasonProfile {

    /** Fewer minutes say more about luck than about the player. Same threshold as the import. */
    static final int MIN_MINUTES = 450;
    static final int MIN_PEERS = 8;

    /** Totals of one player in one season, in the order of {@link TwinMetric}; a missing one is null. */
    record Line(long playerId, String season, String position, String subPosition, int minutes, Double[] totals) {

        Double per90(TwinMetric metric) {
            Double total = totals[metric.ordinal()];
            return total == null || minutes <= 0 ? null : total * 90 / minutes;
        }
    }

    private SeasonProfile() {
    }

    /** @param others lines of the same season; those with too few minutes and the player himself are ignored */
    static List<SeasonStat> of(Line line, List<Line> others) {
        List<Line> enough = others.stream()
                .filter(o -> o.playerId() != line.playerId() && o.season().equals(line.season()) && o.minutes() >= MIN_MINUTES)
                .toList();
        List<Line> role = line.subPosition() == null ? List.of() : enough.stream()
                .filter(o -> line.subPosition().equals(o.subPosition())).toList();
        List<Line> peers = role.size() >= MIN_PEERS ? role : enough.stream()
                .filter(o -> Objects.equals(line.position(), o.position())).toList();

        List<SeasonStat> stats = new ArrayList<>();
        for (TwinMetric metric : TwinMetric.values()) {
            Double value = line.per90(metric);
            if (value != null) {
                stats.add(new SeasonStat(metric.key(), metric.label(), Math.round(value * 100) / 100.0,
                        line.minutes() < MIN_MINUTES ? null : percentile(value, metric, peers)));
            }
        }
        return stats;
    }

    /** Mid-rank percentile, from 1 to 99: nobody is ahead of the whole of a group he belongs to. */
    private static Integer percentile(double value, TwinMetric metric, List<Line> peers) {
        List<Double> values = peers.stream().map(p -> p.per90(metric)).filter(Objects::nonNull).toList();
        if (values.size() < MIN_PEERS) {
            return null;
        }
        long below = values.stream().filter(v -> v < value).count();
        long tied = values.stream().filter(v -> v == value).count();
        long rank = Math.round((below + (tied + 1) / 2.0) / (values.size() + 1) * 100);
        return (int) Math.min(99, Math.max(1, rank));
    }
}
