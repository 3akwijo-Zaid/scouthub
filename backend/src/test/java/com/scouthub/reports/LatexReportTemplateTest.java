package com.scouthub.reports;

import com.scouthub.players.dto.PlayerDto;
import com.scouthub.talents.dto.TalentDtos.PlayerSeasons;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** The report source itself: structure present, French formatting, LaTeX specials escaped. */
class LatexReportTemplateTest {

    @Test
    void escapesLatexSpecials() {
        String escaped = LatexReportTemplate.esc("A & B #1 100% $x _y ~z ^w");
        assertThat(escaped).contains("A \\& B").contains("\\#1").contains("100\\%")
                .contains("\\$x").contains("\\_y").contains("\\textasciitilde{}z").contains("\\textasciicircum{}w");
    }

    @Test
    void documentKeepsTheThreePageStructure() {
        PlayerDto player = new PlayerDto(9L, "A & B", "Attack", "FC Test", "FR1", "France", 21,
                2_000_000L, null, null, "Left Winger", "left", 180, null, null, null, null, 1_800, 0.3, 0.2, 0.31, 5.0, 5.7, 1.3, 0.5, 5.1);
        PlayerSeasons seasons = new PlayerSeasons("2024-25", null, List.of());
        String tex = LatexReportTemplate.document(new LatexReportTemplate.Input(
                player, "Left Winger · FC Test (FR1)", "2024–25", LocalDate.of(2026, 12, 30),
                List.of(), 0, seasons, List.of(),
                new LatexReportTemplate.Career(0, 0, 0, 0, 0), List.of(), List.of(), null,
                List.of(), List.of(), Set.of()));
        assertThat(tex).startsWith("\\documentclass").endsWith("\\end{document}\n");
        assertThat(tex).contains("A \\& B");
        assertThat(tex).contains("\\pagecolor{paper}");
        assertThat(tex).contains("\\shhead{PERFORMANCE}{Par 90 minutes}");
        assertThat(tex).contains("\\shhead{PARCOURS}{Saison par saison}");
        assertThat(tex).contains("\\shhead{TERRAIN}{Vu au stade — observations des scouts}");
        assertThat(tex).contains("\\shhead{ÉCRITS}{Rapports}");
        assertThat(tex).contains("photo\\\\indisponible");       // placeholder when no picture is known
        assertThat(tex).contains("2,0~M€");                      // French decimal comma, unbreakable unit space
        assertThat(tex).doesNotContain("A & B ");                // the raw ampersand never reaches LaTeX

        LatexReportTemplate.Duel duel = new LatexReportTemplate.Duel(
                "A & B", "Left Winger · FC Test (FR1)", "Twin Player", "Right Winger · Twin FC", 88.5, 2.0,
                List.of(), List.of());
        String withImages = LatexReportTemplate.document(new LatexReportTemplate.Input(
                player, "Left Winger · FC Test (FR1)", "2024–25", LocalDate.of(2026, 12, 30),
                List.of(), 0, seasons, List.of(),
                new LatexReportTemplate.Career(0, 0, 0, 0, 0), List.of(), List.of(), duel,
                List.of(), List.of(), java.util.Set.of("photo-target", "crest-target", "photo-twin", "crest-twin")));
        assertThat(withImages).contains("\\includegraphics[height=30mm]{#2}")   // macro resolves each file
                .contains("\\shphoto{accent}{photo-target.png}")
                .contains("\\shcrest{crest-target.png}")
                .contains("{photo-twin.png}")
                .contains("\\shcrest{crest-twin.png}");
        assertThat(tex).doesNotContain("fiche de trois pages");
        assertThat(LatexReportTemplate.leagueName("ES1")).isEqualTo("LaLiga");
        assertThat(LatexReportTemplate.leagueName("GB1")).isEqualTo("Premier League");
        assertThat(LatexReportTemplate.leagueName("FR1")).isEqualTo("Ligue 1");
        assertThat(LatexReportTemplate.leagueName("L1")).isEqualTo("Bundesliga");
        assertThat(LatexReportTemplate.leagueName("IT1")).isEqualTo("Serie A");
        assertThat(LatexReportTemplate.leagueName("XX9")).isEqualTo("XX9");
    }
}
