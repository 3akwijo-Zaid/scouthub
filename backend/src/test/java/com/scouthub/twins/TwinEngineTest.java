package com.scouthub.twins;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TwinEngineTest {

    static TwinCandidate player(long id, double... stats) {
        return new TwinCandidate(id, "P" + id, "Midfield", null, "Club " + id, id, "FR1",
                LocalDate.of(2000, 1, 1), 1_000_000L, 1500, stats);
    }

    static double[] same(double v) {
        return new double[]{v, v, v, v, v, v, v, v};
    }

    @Test
    void percentileCountsTiesAsHalfAndClampsOutsideValues() {
        PercentileTable table = new PercentileTable(List.of(
                player(1, same(1)), player(2, same(2)), player(3, same(2)), player(4, same(4))));

        assertEquals(50.0, table.percentile(TwinMetric.GOALS, 2), 1e-9);   // 1 below + half of 2 ties
        assertEquals(12.5, table.percentile(TwinMetric.GOALS, 1), 1e-9);
        assertEquals(0.0, table.percentile(TwinMetric.GOALS, 0.5), 1e-9);
        assertEquals(100.0, table.percentile(TwinMetric.GOALS, 9), 1e-9);
        assertEquals(75.0, table.percentile(TwinMetric.GOALS, 3), 1e-9);
    }

    @Test
    void identicalProfileScoresHundredAndComesFirst() {
        List<TwinCandidate> pool = List.of(player(1, same(1)), player(2, same(2)), player(3, same(3)),
                player(4, same(4)), player(5, same(2)));
        PercentileTable table = new PercentileTable(pool);
        Double[] target = table.percentiles(new Double[]{2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0, 2.0});

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, EnumSet.allOf(TwinMetric.class),
                pool, table, 3);

        assertEquals(3, ranked.size());
        assertEquals(2L, ranked.get(0).candidate().id());   // tie on 100: lower id first
        assertEquals(100.0, ranked.get(0).score(), 1e-9);
        assertEquals(5L, ranked.get(1).candidate().id());
        assertEquals(100.0, ranked.get(1).score(), 1e-9);
        assertTrue(ranked.get(2).score() < 100.0);
    }

    @Test
    void scoreIsHundredMinusMeanPercentileGap() {
        // 4 players: percentiles of value 1,2,3,4 are 12.5, 37.5, 62.5, 87.5
        List<TwinCandidate> pool = List.of(player(1, same(1)), player(2, same(2)), player(3, same(3)),
                player(4, same(4)));
        PercentileTable table = new PercentileTable(pool);
        Double[] target = table.percentiles(new Double[]{1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0});

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, EnumSet.allOf(TwinMetric.class),
                List.of(pool.get(2)), table, 5);

        assertEquals(50.0, ranked.get(0).score(), 1e-9);   // 62.5 - 12.5 = 50 points on every metric
    }

    @Test
    void onlyChosenAndKnownMetricsCount() {
        List<TwinCandidate> pool = List.of(
                player(1, 0, 0, 0, 5, 5, 5, 5, 5),
                player(2, 9, 9, 9, 5, 5, 5, 5, 5),
                player(3, 0, 0, 0, 0, 0, 0, 0, 0));
        PercentileTable table = new PercentileTable(pool);
        // target known only on the five "build-up / defence" metrics, all equal to player 1 and 2
        Double[] target = table.percentiles(new Double[]{null, null, null, 5.0, 5.0, 5.0, 5.0, 5.0});

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, EnumSet.allOf(TwinMetric.class),
                pool, table, 3);

        assertEquals(100.0, ranked.get(0).score(), 1e-9);
        assertEquals(100.0, ranked.get(1).score(), 1e-9);   // attacking gap ignored: unknown for target
        assertEquals(3L, ranked.get(2).candidate().id());

        List<TwinMetric> used = TwinEngine.usable(target,
                EnumSet.of(TwinMetric.GOALS, TwinMetric.TACKLES, TwinMetric.INTERCEPTIONS));
        assertEquals(List.of(TwinMetric.TACKLES, TwinMetric.INTERCEPTIONS), used);
    }

    @Test
    void refusesEmptyPoolAndNothingToCompare() {
        assertThrows(IllegalArgumentException.class, () -> new PercentileTable(List.of()));
        PercentileTable table = new PercentileTable(List.of(player(1, same(1))));
        assertThrows(IllegalArgumentException.class, () -> TwinEngine.rank(new Double[8],
                EnumSet.allOf(TwinMetric.class), List.of(), table, 5));
    }
}
