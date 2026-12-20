package com.scouthub.players.imports;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PlayerImportServiceTest {

    @Mock
    private JdbcTemplate jdbc;

    private static Reader resource(String name) {
        return new InputStreamReader(
                PlayerImportServiceTest.class.getResourceAsStream(name), StandardCharsets.UTF_8);
    }

    @Test
    @SuppressWarnings("unchecked")
    void importsCanonicalExportsInForeignKeyOrder() {
        PlayerImportService service = new PlayerImportService(jdbc);
        when(jdbc.batchUpdate(anyString(), anyList())).thenReturn(new int[0]);

        PlayerImportService.ImportReport report = service.importReaders(
                resource("/players_fixture.csv"),
                resource("/clubs_fixture.csv"),
                resource("/player_fbref_matches_fixture.csv"),
                false);

        assertEquals(4, report.players());
        assertEquals(3, report.clubs());
        assertEquals(4, report.fbrefMatches());
        assertEquals(false, report.dryRun());

        var order = org.mockito.Mockito.inOrder(jdbc);
        ArgumentCaptor<List<Object[]>> clubArgs = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<List<Object[]>> playerArgs = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<List<Object[]>> matchArgs = ArgumentCaptor.forClass(List.class);
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO clubs"), clubArgs.capture());
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO players"), playerArgs.capture());
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO player_fbref_matches"), matchArgs.capture());

        assertEquals(3, clubArgs.getValue().size());
        assertEquals(
                List.of(1L, "Paris Saint-Germain", "FR1", "France"),
                List.of(clubArgs.getValue().get(0)[0], clubArgs.getValue().get(0)[1],
                        clubArgs.getValue().get(0)[2], clubArgs.getValue().get(0)[3]));

        assertEquals(4, playerArgs.getValue().size());
        Object[] hakimi = playerArgs.getValue().get(0);
        assertEquals(23, hakimi.length, "all players columns except updated_at");
        assertEquals(42L, hakimi[0]);
        assertEquals(null, hakimi[1], "fbref_id stays null");
        assertEquals("Achraf Hakimi", hakimi[2]);
        assertEquals(LocalDate.of(1998, 11, 4), hakimi[3]);
        assertEquals(181, hakimi[7]);
        assertEquals(1L, hakimi[10]);
        assertEquals("FR1", hakimi[11]);
        assertEquals(LocalDate.of(2026, 6, 30), hakimi[12]);
        assertEquals(60_000_000L, hakimi[13]);
        assertEquals(2740, hakimi[14]);
        assertEquals(0.16, hakimi[15]);
        assertEquals(1.2, hakimi[22]);
        assertEquals(null, playerArgs.getValue().get(2)[14], "unreviewed player metrics remain withheld");

        assertEquals(4, matchArgs.getValue().size());
        Object[] match = matchArgs.getValue().get(0);
        assertEquals(42L, match[0]);
        assertEquals(100, match[1]);
        assertEquals("a".repeat(64), match[2]);
        assertEquals("Achraf Hakimi", match[3]);
        assertEquals(1998, match[5]);
        assertEquals("exact", match[6]);
        assertEquals(false, match[8]);
        assertEquals(2740, match[9]);
        assertEquals(1.2, match[17]);
    }

    @Test
    void dryRunValidatesAllThreeFilesWithoutTouchingDatabase() {
        PlayerImportService service = new PlayerImportService(jdbc);

        PlayerImportService.ImportReport report = service.importReaders(
                resource("/players_fixture.csv"),
                resource("/clubs_fixture.csv"),
                resource("/player_fbref_matches_fixture.csv"),
                true);

        assertEquals(4, report.players());
        assertEquals(3, report.clubs());
        assertEquals(4, report.fbrefMatches());
        assertTrue(report.dryRun());
        verifyNoInteractions(jdbc);
    }

    @Test
    void everyPlayerMustHaveExactlyOneAuditRow() {
        PlayerImportService service = new PlayerImportService(jdbc);
        String players = "id,name,club_id,league,minutes\n1,Player,1,GB1,900\n";
        String clubs = "id,name,league,country\n1,Club,GB1,England\n";
        String matches = "player_id,fbref_row_index,source_sha256,fbref_player,fbref_squad,"
                + "fbref_birth_year,match_status,match_score,is_goalkeeper,minutes,goals_p90,"
                + "assists_p90,xg_p90,prog_passes_p90,prog_carries_p90,tackles_p90,"
                + "interceptions_p90,dribbles_p90\n";

        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> service.importReaders(
                        new java.io.StringReader(players),
                        new java.io.StringReader(clubs),
                        new java.io.StringReader(matches),
                        false));

        assertTrue(error.getMessage().contains("joueurs sans lien FBref"), error.getMessage());
        verifyNoInteractions(jdbc);
    }

    @Test
    void missingFileIsReportedClearly(@org.junit.jupiter.api.io.TempDir Path dir) {
        PlayerImportService service = new PlayerImportService(jdbc);
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> service.importFiles(
                        dir.resolve("nope-players.csv"),
                        dir.resolve("nope-clubs.csv"),
                        dir.resolve("nope-matches.csv"),
                        true));
        assertTrue(error.getMessage().contains("Lecture impossible"), error.getMessage());
        verifyNoInteractions(jdbc);
    }

    @Test
    void runnerDoesNothingWhenNoFilesAreConfigured() {
        PlayerImportService service = org.mockito.Mockito.mock(PlayerImportService.class);
        new PlayerImportRunner(service, "", "", "", false).run(null);
        verifyNoInteractions(service);
    }

    @Test
    void runnerImportsConfiguredFiles(@org.junit.jupiter.api.io.TempDir Path dir) throws Exception {
        PlayerImportService service = org.mockito.Mockito.mock(PlayerImportService.class);
        Path players = Files.createFile(dir.resolve("players.csv"));
        Path clubs = Files.createFile(dir.resolve("clubs.csv"));
        Path matches = Files.createFile(dir.resolve("matches.csv"));
        when(service.importFiles(players, clubs, matches, true))
                .thenReturn(new PlayerImportService.ImportReport(1, 1, 1, true));

        new PlayerImportRunner(
                service, players.toString(), clubs.toString(), matches.toString(), true).run(null);

        verify(service, times(1)).importFiles(players, clubs, matches, true);
    }

    @Test
    void runnerRejectsPartialConfiguration() {
        PlayerImportService service = org.mockito.Mockito.mock(PlayerImportService.class);

        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> new PlayerImportRunner(service, "players.csv", "", "", false).run(null));

        assertTrue(error.getMessage().contains("Configurez ensemble"));
        verifyNoInteractions(service);
    }
}
