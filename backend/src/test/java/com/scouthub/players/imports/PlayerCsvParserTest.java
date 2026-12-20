package com.scouthub.players.imports;

import com.scouthub.players.imports.PlayerCsvParser.AuditRow;
import com.scouthub.players.imports.PlayerCsvParser.ParsedPlayers;
import com.scouthub.players.imports.PlayerCsvParser.PlayerRow;
import org.junit.jupiter.api.Test;

import java.io.StringReader;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlayerCsvParserTest {

    private static final String HEADER = "player_id,name,birth_date,age,position,sub_position,foot,height,"
            + "nationality,country_of_birth,club_id,club,league,contract_expiration,market_value_eur,minutes,"
            + "goals_p90,assists_p90,xg_p90,prog_passes_p90,prog_carries_p90,tackles_p90,interceptions_p90,"
            + "dribbles_p90,fbref_id\n";

    /** Builds one aligned 25-column row; empty strings stand for missing cells. */
    private static String row(String playerId, String name, String birthDate, String clubId, String club,
                              String league, String marketValue, String minutes) {
        return String.join(",", playerId, name, birthDate,
                "", "", "", "", "", "", "",
                clubId, club, league, "", marketValue, minutes,
                "", "", "", "", "", "", "", "", "") + "\n";
    }

    @Test
    void parsesFixtureAndMapsColumnsToThePlayersTable() throws Exception {
        try (var reader = new java.io.InputStreamReader(
                getClass().getResourceAsStream("/players_clean_fixture.csv"), java.nio.charset.StandardCharsets.UTF_8)) {
            ParsedPlayers parsed = PlayerCsvParser.parsePlayers(reader);

            assertEquals(4, parsed.players().size());
            assertEquals(3, parsed.clubs().size(), "the clubless player is not counted as a club");

            PlayerRow hakimi = parsed.players().get(0);
            assertEquals(42L, hakimi.playerId());
            assertEquals("Achraf Hakimi", hakimi.name());
            assertEquals(LocalDate.of(1998, 11, 4), hakimi.birthDate());
            assertEquals("Defender", hakimi.position());
            assertEquals("Right-Back", hakimi.subPosition());
            assertEquals("right", hakimi.foot());
            assertEquals(181, hakimi.heightCm(), "height 181.0 is read as an integer");
            assertEquals("Morocco", hakimi.nationality());
            assertEquals("Morocco", hakimi.countryOfBirth());
            assertEquals(1L, hakimi.clubId());
            assertEquals("Paris Saint-Germain", hakimi.clubName());
            assertEquals("Ligue 1", hakimi.league());
            assertEquals(LocalDate.of(2026, 6, 30), hakimi.contractExpiration());
            assertEquals(60_000_000L, hakimi.marketValueEur());
            assertEquals(2740, hakimi.minutes());
            assertEquals(0.16, hakimi.goalsP90());
            assertEquals(0.20, hakimi.assistsP90());
            assertEquals(0.12, hakimi.xgP90());
            assertEquals(5.8, hakimi.progPassesP90());
            assertEquals(4.1, hakimi.progCarriesP90());
            assertEquals(2.3, hakimi.tacklesP90());
            assertEquals(1.7, hakimi.interceptionsP90());
            assertEquals(1.2, hakimi.dribblesP90());
            assertNull(hakimi.fbrefId(), "empty FBref id stays null");

            PlayerRow brahim = parsed.players().get(1);
            assertEquals(43L, brahim.playerId());
            assertEquals("Brahim Díaz", brahim.name());
            assertNull(brahim.contractExpiration(), "empty contract date stays null");
            assertEquals("Real Madrid", brahim.clubName());

            PlayerRow clubless = parsed.players().get(3);
            assertEquals("Sans Club, Test", clubless.name(), "quoted comma is preserved");
            assertNull(clubless.clubId());
            assertNull(clubless.clubName());
            assertEquals("Botola Pro", clubless.league());
            assertNull(clubless.goalsP90());
            assertNull(clubless.fbrefId(), "NA is a missing value");
        }
    }

    @Test
    void parsesAuditFile() throws Exception {
        try (var reader = new java.io.InputStreamReader(
                getClass().getResourceAsStream("/players_audit_fixture.csv"), java.nio.charset.StandardCharsets.UTF_8)) {
            List<AuditRow> rows = PlayerCsvParser.parseAudit(reader);

            assertEquals(4, rows.size());
            AuditRow hakimi = rows.get(0);
            assertEquals(42L, hakimi.playerId());
            assertEquals("exact", hakimi.matchStatus());
            assertEquals(100.0, hakimi.matchScore());
            assertEquals("Achraf Hakimi", hakimi.fbrefPlayer());
            assertEquals("Paris Saint-Germain", hakimi.fbrefSquad());
            assertFalse(hakimi.isGoalkeeper());
            assertEquals("nominal", rows.get(2).matchStatus());
            assertEquals(91.5, rows.get(2).matchScore());
            assertTrue(rows.get(3).isGoalkeeper());
        }
    }

    @Test
    void reportsAllRowErrorsWithLineNumbers() {
        String csv = HEADER
                + row("1", "Joueur A", "2020-01-01", "1", "Club A", "League", "1000", "not-a-number")
                + row("1", "Joueur B", "not-a-date", "1", "Club B", "League", "1000", "900");

        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader(csv)));

        assertTrue(error.getMessage().contains("2 erreur(s)"), error.getMessage());
        assertTrue(error.getMessage().contains("ligne 2"), error.getMessage());
        assertTrue(error.getMessage().contains("minutes"), error.getMessage());
        assertTrue(error.getMessage().contains("ligne 3"), error.getMessage());
        assertTrue(error.getMessage().contains("birth_date"), error.getMessage());
    }

    @Test
    void rejectsDuplicatePlayerIds() {
        String row = row("7", "Joueur A", "2000-01-01", "1", "Club A", "League", "1000", "900");
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader(HEADER + row + row)));
        assertTrue(error.getMessage().contains("player_id en double : 7"), error.getMessage());
    }

    @Test
    void rejectsConflictingClubNamesForTheSameId() {
        String csv = HEADER
                + row("1", "Joueur A", "2000-01-01", "1", "Club A", "League", "1000", "900")
                + row("2", "Joueur B", "2000-01-01", "1", "Club B", "League", "1000", "900");
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader(csv)));
        assertTrue(error.getMessage().contains("club_id 1 a deux noms"), error.getMessage());
    }

    @Test
    void requiresClubNameWhenClubIdIsPresentAndRejectsMissingColumns() {
        String missingClub = HEADER + row("1", "Joueur A", "2000-01-01", "1", "", "League", "1000", "900");
        PlayerImportException clubError = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader(missingClub)));
        assertTrue(clubError.getMessage().contains("club manquant"), clubError.getMessage());

        PlayerImportException headerError = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader("player_id,name\n1,A\n")));
        assertTrue(headerError.getMessage().contains("colonnes manquantes"), headerError.getMessage());
        assertTrue(headerError.getMessage().contains("minutes"), headerError.getMessage());
    }

    @Test
    void rejectsInvalidAuditRows() {
        String csv = "player_id,match_status,match_score,is_goalkeeper\n"
                + "1,,100,false\n"
                + "2,exact,not-a-number,false\n"
                + "3,exact,100,maybe\n";
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parseAudit(new StringReader(csv)));
        assertTrue(error.getMessage().contains("ligne 2"), error.getMessage());
        assertTrue(error.getMessage().contains("match_status"), error.getMessage());
        assertTrue(error.getMessage().contains("ligne 3"), error.getMessage());
        assertTrue(error.getMessage().contains("match_score"), error.getMessage());
        assertTrue(error.getMessage().contains("ligne 4"), error.getMessage());
        assertTrue(error.getMessage().contains("is_goalkeeper"), error.getMessage());
    }
}
