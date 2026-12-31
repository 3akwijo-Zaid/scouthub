package com.scouthub.talents;

import com.scouthub.talents.dto.TalentDtos.SeasonStat;
import com.scouthub.twins.TwinMetric;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class SeasonProfileTest {

    private static SeasonProfile.Line line(long id, String season, String role, int minutes, double goals) {
        Double[] totals = new Double[TwinMetric.values().length];
        totals[TwinMetric.GOALS.ordinal()] = goals;
        return new SeasonProfile.Line(id, season, "Attack", role, minutes, totals);
    }

    /** Ten wingers with 1 to 10 goals in ten matches. */
    private static List<SeasonProfile.Line> wingers(String season) {
        List<SeasonProfile.Line> lines = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            lines.add(line(100 + i, season, "Right Winger", 900, i));
        }
        return lines;
    }

    private static SeasonStat goals(SeasonProfile.Line line, List<SeasonProfile.Line> others) {
        List<SeasonStat> stats = SeasonProfile.of(line, others);
        assertEquals(1, stats.size(), "only the statistics he has");
        return stats.get(0);
    }

    @Test
    void ranksAPlayerAmongHisRoleInTheSameSeason() {
        List<SeasonProfile.Line> lines = wingers("2026-27");
        lines.add(line(200, "2025-26", "Right Winger", 900, 50));
        lines.add(line(201, "2026-27", "Right Winger", 90, 9));

        SeasonStat stat = goals(line(1, "2026-27", "Right Winger", 1800, 11), lines);

        assertEquals("goalsP90", stat.key());
        assertEquals(0.55, stat.value());
        assertEquals(50, stat.percentile());
    }

    @Test
    void comparesWithTheWholeLineWhenTheRoleIsTooRare() {
        assertEquals(95, goals(line(1, "2026-27", "Second Striker", 900, 20), wingers("2026-27")).percentile());
        assertEquals(95, goals(line(1, "2026-27", null, 900, 20), wingers("2026-27")).percentile());
    }

    @Test
    void saysNothingOfTheRankAfterTooFewMinutesOrAmongTooFewPlayers() {
        assertNull(goals(line(1, "2026-27", "Right Winger", 449, 5), wingers("2026-27")).percentile());
        assertNull(goals(line(1, "2026-27", "Right Winger", 900, 5), wingers("2026-27").subList(0, 7)).percentile());
    }
}
