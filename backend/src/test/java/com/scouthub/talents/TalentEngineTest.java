package com.scouthub.talents;

import com.scouthub.talents.TalentEngine.Ranked;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TalentEngineTest {

    private static SeasonLine line(long id, int age, String position, int minutes, int goals, int assists) {
        return new SeasonLine(id, "J" + id, age, "France", position, null, 1L, "Club", "FR1", null,
                minutes / 90, minutes / 90, minutes, goals, assists, goals * 4, minutes / 100, minutes / 150);
    }

    /** Twenty established forwards, from 1 to 20 goals, and the given youngsters. */
    private static TalentEngine engine(SeasonLine... young) {
        List<SeasonLine> season = new ArrayList<>(List.of(young));
        for (int i = 1; i <= 20; i++) {
            season.add(line(100 + i, 27, "Attack", 1500, i, i / 2));
        }
        return new TalentEngine(season);
    }

    @Test
    void keepsOnlyTheAgeTheMinutesAndThePositionAskedFor() {
        TalentEngine engine = engine(line(1, 17, "Attack", 600, 3, 1), line(2, 19, "Attack", 600, 3, 1),
                line(3, 17, "Attack", 60, 1, 0), line(4, 18, "Defender", 900, 0, 0));

        assertEquals(List.of(4L, 1L), ids(engine.rank(18, 180, "", "", 10))); // twice the minutes
        assertEquals(List.of(4L), ids(engine.rank(18, 180, "defender", "FR1", 10)));
        assertEquals(List.of(1L), ids(engine.rank(17, 17, 180, "", "", 10))); // one exact age
        assertEquals(List.of(), ids(engine.rank(18, 180, "", "GB1", 10)));
    }

    @Test
    void oneGoalInAnHourIsNotWorthASeasonOfGoals() {
        List<Ranked> ranked = engine(line(1, 18, "Attack", 1500, 14, 6), line(2, 18, "Attack", 60, 1, 0)).rank(18, 1, "", "", 10);

        assertEquals(List.of(1L, 2L), ids(ranked));
        assertTrue(ranked.get(0).production() > ranked.get(1).production());
    }

    @Test
    void playsLikeTheEstablishedPlayerWithTheClosestFigures() {
        Ranked young = engine(line(1, 18, "Attack", 1500, 18, 9)).rank(18, 180, "", "", 1).get(0);

        assertEquals(118, young.model().id());
        assertTrue(young.similarity() > 95);
        assertTrue(young.strengths().contains(TalentMetric.GOALS));
    }

    @Test
    void aGoalkeeperIsJudgedOnPlayingTimeOnly() {
        Ranked keeper = engine(line(1, 18, "Goalkeeper", 1500, 0, 0)).rank(18, 180, "", "", 1).get(0);

        assertNull(keeper.production());
        assertNull(keeper.model());
        assertEquals(90, keeper.score(), 0.1);
    }

    private static List<Long> ids(List<Ranked> ranked) {
        return ranked.stream().map(r -> r.player().id()).toList();
    }
}
