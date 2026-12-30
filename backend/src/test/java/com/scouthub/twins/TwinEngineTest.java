package com.scouthub.twins;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TwinEngineTest {

    static TwinCandidate player(long id, String subPosition, double... stats) {
        return new TwinCandidate(id, "P" + id, "Attack", subPosition, "Club " + id, id, "FR1",
                LocalDate.of(2000, 1, 1), 1_000_000L, 1500, stats);
    }

    static double[] same(double v) {
        return new double[]{v, v, v, v, v, v, v, v};
    }

    private static Double[] target(double... stats) {
        Double[] boxed = new Double[stats.length];
        for (int i = 0; i < stats.length; i++) {
            boxed[i] = Double.isNaN(stats[i]) ? null : stats[i];
        }
        return boxed;
    }

    private static List<TwinMetric> all(Double[] target) {
        return TwinEngine.usable(target, EnumSet.allOf(TwinMetric.class));
    }

    /** goals, assists, xG, passes, carries, tackles, interceptions, dribbles: ordinary strikers. */
    private static List<TwinCandidate> strikers() {
        List<TwinCandidate> pool = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            pool.add(player(i + 1, "Centre-Forward", 0.2 + i * 0.03, 0.1, 0.2 + i * 0.03, 1.5 + i * 0.1,
                    1 + i * 0.1, 0.5, 0.2, 0.4 + i * 0.05));
        }
        return pool;
    }

    @Test
    void percentileCountsTiesAsHalfAndClampsOutsideValues() {
        PercentileTable table = new PercentileTable(List.of(player(1, null, same(1)), player(2, null, same(2)),
                player(3, null, same(2)), player(4, null, same(4))));

        assertEquals(50.0, table.percentile(TwinMetric.GOALS, 2), 1e-9);   // 1 below + half of 2 ties
        assertEquals(12.5, table.percentile(TwinMetric.GOALS, 1), 1e-9);
        assertEquals(0.0, table.percentile(TwinMetric.GOALS, 0.5), 1e-9);
        assertEquals(100.0, table.percentile(TwinMetric.GOALS, 9), 1e-9);
        assertThrows(IllegalArgumentException.class, () -> new PercentileTable(List.of()));
    }

    @Test
    void aGoalscorerIsNeverTheTwinOfSomebodyWhoDoesNotScore() {
        List<TwinCandidate> pool = strikers();
        // scores 0.90 and dribbles; everything else is ordinary
        Double[] star = target(0.90, 0.1, 0.80, 2, 1.5, 0.5, 0.2, 1.5);
        TwinScale scale = TwinScale.of(TwinRole.STRIKER, pool);
        List<TwinMetric> strengths = TwinEngine.strengths(star, all(star), scale);

        assertTrue(strengths.contains(TwinMetric.GOALS));
        assertTrue(strengths.contains(TwinMetric.DRIBBLES));
        assertFalse(strengths.contains(TwinMetric.TACKLES));
        // identical everywhere else, but 0.30 goals
        assertFalse(TwinEngine.shares(strengths, star, player(50, "Centre-Forward", 0.30, 0.1, 0.80, 2, 1.5, 0.5, 0.2, 1.5)));
        // a little less of everything that makes him special
        assertTrue(TwinEngine.shares(strengths, star, player(51, "Centre-Forward", 0.65, 0.1, 0.60, 2, 1.5, 0.5, 0.2, 1.0)));
    }

    @Test
    void identicalProfileScoresHundredAndPointsAddUp() {
        List<TwinCandidate> pool = strikers();
        TwinScale scale = TwinScale.of(TwinRole.STRIKER, pool);
        TwinCandidate first = pool.get(4);
        Double[] target = target(first.stats());

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, all(target), scale, TwinRole.STRIKER, pool, 3);

        assertEquals(3, ranked.size());
        assertEquals(first.id(), ranked.get(0).candidate().id());
        assertEquals(100.0, ranked.get(0).score(), 1e-9);
        TwinEngine.Scored second = ranked.get(1);
        double lost = 0;
        for (double points : second.lost()) {
            lost += points;
        }
        assertTrue(lost > 0);
        assertEquals(100 - lost - second.roleCost(), second.score(), 1e-9);
    }

    @Test
    void goalsWeighMoreThanTacklesForAStriker() {
        List<TwinCandidate> pool = List.of(
                player(1, "Centre-Forward", same(1)), player(2, "Centre-Forward", same(2)), player(3, "Centre-Forward", same(3)),
                player(4, "Centre-Forward", same(4)), player(5, "Centre-Forward", same(5)));
        TwinScale scale = TwinScale.of(TwinRole.STRIKER, pool);
        Double[] target = target(same(3));
        TwinCandidate fewerGoals = player(10, "Centre-Forward", 2, 3, 3, 3, 3, 3, 3, 3);
        TwinCandidate fewerTackles = player(11, "Centre-Forward", 3, 3, 3, 3, 3, 2, 3, 3);

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, all(target), scale, TwinRole.STRIKER,
                List.of(fewerGoals, fewerTackles), 5);

        assertEquals(11L, ranked.get(0).candidate().id());
        // one tackle less = 1/1.414 spread, weight 0.25 of 9.75 (target at the average: no extra weight)
        assertEquals(100 - 0.25 / 9.75 * (1 / Math.sqrt(2)) * 25, ranked.get(0).score(), 1e-9);
        assertEquals(12, ranked.get(1).lost()[TwinMetric.GOALS.ordinal()]
                / ranked.get(0).lost()[TwinMetric.TACKLES.ordinal()], 1e-9);
    }

    @Test
    void aNeighbouringRoleCostsPoints() {
        List<TwinCandidate> pool = strikers();
        TwinScale scale = TwinScale.of(TwinRole.STRIKER, pool);
        double[] stats = pool.get(4).stats();
        Double[] target = target(stats);

        List<TwinEngine.Scored> ranked = TwinEngine.rank(target, all(target), scale, TwinRole.STRIKER,
                List.of(player(20, "Left Winger", stats)), 5);

        assertEquals(TwinEngine.NEAR_ROLE_COST, ranked.get(0).roleCost());
        assertEquals(95.0, ranked.get(0).score(), 1e-9);
        assertEquals(100.0, TwinEngine.rank(target, all(target), scale, null,
                List.of(player(20, "Left Winger", stats)), 5).get(0).score(), 1e-9);
    }

    @Test
    void onlyChosenAndKnownMetricsCount() {
        Double[] target = target(Double.NaN, Double.NaN, Double.NaN, 5, 5, 5, 5, 5);

        assertEquals(List.of(TwinMetric.TACKLES, TwinMetric.INTERCEPTIONS), TwinEngine.usable(target,
                EnumSet.of(TwinMetric.GOALS, TwinMetric.TACKLES, TwinMetric.INTERCEPTIONS)));
        TwinScale scale = TwinScale.of(null, strikers());
        assertThrows(IllegalArgumentException.class, () -> TwinEngine.rank(new Double[8], List.of(), scale, null, List.of(), 5));
    }

    @Test
    void theScaleIsTheOneOfTheRole() {
        List<TwinCandidate> pool = new ArrayList<>(strikers());
        pool.add(player(99, "Centre-Back", same(9)));
        TwinCandidate rested = new TwinCandidate(98, "Blessé", "Attack", "Centre-Forward", null, null, null, null, null, 300, same(9));
        pool.add(rested);

        assertEquals("avants-centres", TwinScale.of(TwinRole.STRIKER, pool).peers());
        // neither the defender nor the striker who hardly played changes what "a lot" means
        assertEquals(100.0, TwinScale.of(TwinRole.STRIKER, pool).ranks().percentile(TwinMetric.GOALS, 0.5), 1e-9);
        assertEquals("joueurs de champ", TwinScale.of(TwinRole.CENTRE_BACK, pool).peers()); // one is not enough
        assertFalse(TwinScale.enoughMinutes(rested));
    }

    @Test
    void rolesComeFromThePrecisePosition() {
        assertEquals(TwinRole.WINGER, TwinRole.of("Left Winger"));
        assertEquals(TwinRole.FULL_BACK, TwinRole.of(" right-back "));
        assertNull(TwinRole.of("Defender"));
        assertNull(TwinRole.of(null));
        assertTrue(TwinRole.STRIKER.near(TwinRole.WINGER));
        assertFalse(TwinRole.STRIKER.near(TwinRole.HOLDER));
        for (TwinRole a : TwinRole.values()) {
            for (TwinRole b : TwinRole.values()) {
                assertEquals(a.near(b), b.near(a));
            }
        }
    }
}
