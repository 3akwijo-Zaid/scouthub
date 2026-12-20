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

    private static Reader resource(String name) throws Exception {
        return new InputStreamReader(PlayerImportServiceTest.class.getResourceAsStream(name), StandardCharsets.UTF_8);
    }

    @Test
    @SuppressWarnings("unchecked")
    void importsClubsThenPlayersThenAudit() throws Exception {
        PlayerImportService service = new PlayerImportService(jdbc);
        when(jdbc.batchUpdate(anyString(), anyList())).thenReturn(new int[0]);

        PlayerImportService.ImportReport report = service.importReaders(
                resource("/players_clean_fixture.csv"), resource("/players_audit_fixture.csv"), false);

        assertEquals(4, report.players());
        assertEquals(3, report.clubs());
        assertEquals(4, report.auditRows());
        assertEquals(false, report.dryRun());

        var order = org.mockito.Mockito.inOrder(jdbc);
        ArgumentCaptor<List<Object[]>> clubArgs = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<List<Object[]>> playerArgs = ArgumentCaptor.forClass(List.class);
        ArgumentCaptor<List<Object[]>> auditArgs = ArgumentCaptor.forClass(List.class);
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO clubs"), clubArgs.capture());
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO players"), playerArgs.capture());
        order.verify(jdbc).batchUpdate(startsWith("INSERT INTO player_audit"), auditArgs.capture());

        assertEquals(3, clubArgs.getValue().size());
        assertEquals(List.of(1L, "Paris Saint-Germain", "Ligue 1"),
                List.of(clubArgs.getValue().get(0)[0], clubArgs.getValue().get(0)[1], clubArgs.getValue().get(0)[2]));

        assertEquals(4, playerArgs.getValue().size());
        Object[] hakimi = playerArgs.getValue().get(0);
        assertEquals(23, hakimi.length, "all players columns except updated_at");
        assertEquals(42L, hakimi[0]);
        assertEquals(null, hakimi[1], "fbref_id stays null");
        assertEquals("Achraf Hakimi", hakimi[2]);
        assertEquals(LocalDate.of(1998, 11, 4), hakimi[3]);
        assertEquals(181, hakimi[7]);
        assertEquals(1L, hakimi[10]);
        assertEquals("Ligue 1", hakimi[11]);
        assertEquals(LocalDate.of(2026, 6, 30), hakimi[12]);
        assertEquals(60_000_000L, hakimi[13]);
        assertEquals(2740, hakimi[14]);
        assertEquals(0.16, hakimi[15]);
        assertEquals(1.2, hakimi[22]);

        assertEquals(4, auditArgs.getValue().size());
        Object[] audit = auditArgs.getValue().get(0);
        assertEquals(42L, audit[0]);
        assertEquals("exact", audit[1]);
        assertEquals(100.0, audit[2]);
        assertEquals("Achraf Hakimi", audit[3]);
        assertEquals("Paris Saint-Germain", audit[4]);
        assertEquals(false, audit[5]);
    }

    @Test
    void dryRunValidatesWithoutTouchingTheDatabase() throws Exception {
        PlayerImportService service = new PlayerImportService(jdbc);

        PlayerImportService.ImportReport report = service.importReaders(
                resource("/players_clean_fixture.csv"), resource("/players_audit_fixture.csv"), true);

        assertEquals(4, report.players());
        assertEquals(3, report.clubs());
        assertEquals(4, report.auditRows());
        assertTrue(report.dryRun());
        verifyNoInteractions(jdbc);
    }

    @Test
    void auditMustReferencePlayersFromTheSameExport() throws Exception {
        PlayerImportService service = new PlayerImportService(jdbc);
        String players = "player_id,name,club_id,club,league,minutes\n"
                + "1,Joueur A,1,Club A,Ligue 1,900\n";
        String audit = "player_id,match_status\n1,exact\n99,exact\n";

        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> service.importReaders(new java.io.StringReader(players), new java.io.StringReader(audit), false));

        assertTrue(error.getMessage().contains("99"), error.getMessage());
        verifyNoInteractions(jdbc);
    }

    @Test
    void missingFileIsReportedWithAClearMessage(@org.junit.jupiter.api.io.TempDir Path dir) {
        PlayerImportService service = new PlayerImportService(jdbc);
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> service.importFiles(dir.resolve("nope.csv"), null, true));
        assertTrue(error.getMessage().contains("Lecture impossible"), error.getMessage());
        verifyNoInteractions(jdbc);
    }

    @Test
    void runnerDoesNothingWhenNoFileIsConfigured() {
        PlayerImportService service = org.mockito.Mockito.mock(PlayerImportService.class);
        new PlayerImportRunner(service, "", "", false).run(null);
        verifyNoInteractions(service);
    }

    @Test
    void runnerImportsConfiguredFiles(@org.junit.jupiter.api.io.TempDir Path dir) throws Exception {
        PlayerImportService service = org.mockito.Mockito.mock(PlayerImportService.class);
        Path players = Files.createFile(dir.resolve("players.csv"));
        Path audit = Files.createFile(dir.resolve("audit.csv"));
        when(service.importFiles(players, audit, true))
                .thenReturn(new PlayerImportService.ImportReport(1, 1, 1, true));

        new PlayerImportRunner(service, players.toString(), audit.toString(), true).run(null);

        verify(service, times(1)).importFiles(players, audit, true);
    }
}
