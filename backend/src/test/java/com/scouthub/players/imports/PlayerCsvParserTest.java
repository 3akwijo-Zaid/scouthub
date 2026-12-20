package com.scouthub.players.imports;

import com.scouthub.players.imports.PlayerCsvParser.AuditRow;
import com.scouthub.players.imports.PlayerCsvParser.ClubRow;
import com.scouthub.players.imports.PlayerCsvParser.PlayerRow;
import org.junit.jupiter.api.Test;

import java.io.InputStreamReader;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PlayerCsvParserTest {

    private static InputStreamReader resource(String name) {
        return new InputStreamReader(
                PlayerCsvParserTest.class.getResourceAsStream(name), StandardCharsets.UTF_8);
    }

    @Test
    void parsesCanonicalPlayerAndClubSchemas() {
        List<PlayerRow> players = PlayerCsvParser.parsePlayers(resource("/players_fixture.csv"));
        List<ClubRow> clubs = PlayerCsvParser.parseClubs(resource("/clubs_fixture.csv"));

        assertEquals(4, players.size());
        assertEquals(3, clubs.size());
        PlayerRow hakimi = players.get(0);
        assertEquals(42L, hakimi.playerId());
        assertEquals("Achraf Hakimi", hakimi.name());
        assertEquals(LocalDate.of(1998, 11, 4), hakimi.birthDate());
        assertEquals(181, hakimi.heightCm());
        assertEquals(1L, hakimi.clubId());
        assertEquals("FR1", hakimi.league());
        assertEquals(2740, hakimi.minutes());
        assertEquals(0.16, hakimi.goalsP90());
        assertNull(hakimi.fbrefId());

        PlayerRow unreviewed = players.get(2);
        assertNull(unreviewed.minutes());
        assertNull(unreviewed.goalsP90());
        assertEquals("France", clubs.get(0).country());
    }

    @Test
    void parsesHashedFbrefAuditLinkAndStatistics() {
        List<AuditRow> matches = PlayerCsvParser.parseMatches(resource("/player_fbref_matches_fixture.csv"));

        assertEquals(4, matches.size());
        AuditRow hakimi = matches.get(0);
        assertEquals(42L, hakimi.playerId());
        assertEquals(100, hakimi.fbrefRowIndex());
        assertEquals("a".repeat(64), hakimi.sourceSha256());
        assertEquals("Achraf Hakimi", hakimi.fbrefPlayer());
        assertEquals(1998, hakimi.fbrefBirthYear());
        assertEquals("exact", hakimi.matchStatus());
        assertEquals(100.0, hakimi.matchScore());
        assertFalse(hakimi.isGoalkeeper());
        assertEquals(2740, hakimi.minutes());
        assertEquals(1.2, hakimi.dribblesP90());
        assertTrue(matches.get(3).isGoalkeeper());
        assertNull(matches.get(3).minutes());
    }

    @Test
    void rejectsDuplicateSourceRowAndInvalidDigest() {
        String header = "player_id,fbref_row_index,source_sha256,fbref_player,fbref_squad,"
                + "fbref_birth_year,match_status,match_score,is_goalkeeper,minutes,goals_p90,"
                + "assists_p90,xg_p90,prog_passes_p90,prog_carries_p90,tackles_p90,"
                + "interceptions_p90,dribbles_p90\n";
        String row = "1,3," + "a".repeat(64)
                + ",A,Club,2000,exact,100,true,900,0,0,0,0,0,0,0,0\n";
        String duplicateSourceRow = row.replaceFirst("^1,", "2,");
        PlayerImportException duplicate = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parseMatches(new StringReader(header + row + duplicateSourceRow)));
        assertTrue(duplicate.getMessage().contains("ligne source FBref déjà utilisée"));

        PlayerImportException invalidHash = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parseMatches(new StringReader(header + row.replace("a".repeat(64), "bad"))));
        assertTrue(invalidHash.getMessage().contains("SHA-256"));
    }

    @Test
    void reportsMissingCanonicalColumns() {
        PlayerImportException error = assertThrows(PlayerImportException.class,
                () -> PlayerCsvParser.parsePlayers(new StringReader("player_id,name\n1,A\n")));
        assertTrue(error.getMessage().contains("colonnes manquantes"));
        assertTrue(error.getMessage().contains("club_id"));
        assertTrue(error.getMessage().contains("id"));
    }
}
