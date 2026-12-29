package com.scouthub.players.imports;

import com.scouthub.players.imports.PlayerCsvParser.AuditRow;
import com.scouthub.players.imports.PlayerCsvParser.ClubRow;
import com.scouthub.players.imports.PlayerCsvParser.ParsedExports;
import com.scouthub.players.imports.PlayerCsvParser.PlayerRow;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** Imports the canonical three-file preparation export in a single transaction. */
@Service
public class PlayerImportService {

    public record ImportReport(int players, int clubs, int fbrefMatches, boolean dryRun) {
    }

    private static final String UPSERT_CLUB = """
            INSERT INTO clubs (id, name, league, country)
            VALUES (?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                league = EXCLUDED.league,
                country = EXCLUDED.country""";

    private static final String UPSERT_PLAYER = """
            INSERT INTO players (
                id, fbref_id, name, birth_date, position, sub_position, foot, height_cm,
                nationality, country_of_birth, club_id, league, contract_expiration,
                market_value_eur, minutes, goals_p90, assists_p90, xg_p90,
                prog_passes_p90, prog_carries_p90, tackles_p90, interceptions_p90,
                dribbles_p90, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now())
            ON CONFLICT (id) DO UPDATE SET
                fbref_id = EXCLUDED.fbref_id,
                name = EXCLUDED.name,
                birth_date = EXCLUDED.birth_date,
                position = EXCLUDED.position,
                sub_position = EXCLUDED.sub_position,
                foot = EXCLUDED.foot,
                height_cm = EXCLUDED.height_cm,
                nationality = EXCLUDED.nationality,
                country_of_birth = EXCLUDED.country_of_birth,
                club_id = EXCLUDED.club_id,
                league = EXCLUDED.league,
                contract_expiration = EXCLUDED.contract_expiration,
                market_value_eur = EXCLUDED.market_value_eur,
                minutes = EXCLUDED.minutes,
                goals_p90 = EXCLUDED.goals_p90,
                assists_p90 = EXCLUDED.assists_p90,
                xg_p90 = EXCLUDED.xg_p90,
                prog_passes_p90 = EXCLUDED.prog_passes_p90,
                prog_carries_p90 = EXCLUDED.prog_carries_p90,
                tackles_p90 = EXCLUDED.tackles_p90,
                interceptions_p90 = EXCLUDED.interceptions_p90,
                dribbles_p90 = EXCLUDED.dribbles_p90,
                updated_at = now()""";

    private static final String UPSERT_FBREF_MATCH = """
            INSERT INTO player_fbref_matches (
                player_id, fbref_row_index, source_sha256, fbref_player, fbref_squad,
                fbref_birth_year, match_status, match_score, is_goalkeeper, minutes,
                goals_p90, assists_p90, xg_p90, prog_passes_p90, prog_carries_p90,
                tackles_p90, interceptions_p90, dribbles_p90)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (player_id) DO UPDATE SET
                fbref_row_index = EXCLUDED.fbref_row_index,
                source_sha256 = EXCLUDED.source_sha256,
                fbref_player = EXCLUDED.fbref_player,
                fbref_squad = EXCLUDED.fbref_squad,
                fbref_birth_year = EXCLUDED.fbref_birth_year,
                match_status = EXCLUDED.match_status,
                match_score = EXCLUDED.match_score,
                is_goalkeeper = EXCLUDED.is_goalkeeper,
                minutes = EXCLUDED.minutes,
                goals_p90 = EXCLUDED.goals_p90,
                assists_p90 = EXCLUDED.assists_p90,
                xg_p90 = EXCLUDED.xg_p90,
                prog_passes_p90 = EXCLUDED.prog_passes_p90,
                prog_carries_p90 = EXCLUDED.prog_carries_p90,
                tackles_p90 = EXCLUDED.tackles_p90,
                interceptions_p90 = EXCLUDED.interceptions_p90,
                dribbles_p90 = EXCLUDED.dribbles_p90,
                updated_at = now()""";

    private final JdbcTemplate jdbc;

    public PlayerImportService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public ImportReport importFiles(Path playersFile, Path clubsFile, Path fbrefMatchesFile, boolean dryRun) {
        if (playersFile == null || clubsFile == null || fbrefMatchesFile == null) {
            throw new PlayerImportException("Les trois fichiers players.csv, clubs.csv et player_fbref_matches.csv sont requis.");
        }
        try (Reader players = Files.newBufferedReader(playersFile, StandardCharsets.UTF_8);
             Reader clubs = Files.newBufferedReader(clubsFile, StandardCharsets.UTF_8);
             Reader matches = Files.newBufferedReader(fbrefMatchesFile, StandardCharsets.UTF_8)) {
            return importReaders(players, clubs, matches, dryRun);
        } catch (IOException e) {
            throw new PlayerImportException("Lecture impossible : " + e.getMessage(), e);
        }
    }

    ImportReport importReaders(Reader playersReader, Reader clubsReader, Reader matchesReader, boolean dryRun) {
        ParsedExports parsed = PlayerCsvParser.parseExports(playersReader, clubsReader, matchesReader);
        if (!dryRun) {
            upsertClubs(parsed.clubs());
            upsertPlayers(parsed.players());
            upsertFbrefMatches(parsed.matches());
        }
        return new ImportReport(
                parsed.players().size(), parsed.clubs().size(), parsed.matches().size(), dryRun);
    }

    private void upsertClubs(List<ClubRow> clubs) {
        if (clubs.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(clubs.size());
        for (ClubRow club : clubs) {
            args.add(new Object[]{club.id(), club.name(), club.league(), club.country()});
        }
        jdbc.batchUpdate(UPSERT_CLUB, args);
    }

    private void upsertPlayers(List<PlayerRow> players) {
        if (players.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(players.size());
        for (PlayerRow player : players) {
            args.add(new Object[]{
                    player.playerId(), player.fbrefId(), player.name(), player.birthDate(), player.position(),
                    player.subPosition(), player.foot(), player.heightCm(), player.nationality(),
                    player.countryOfBirth(), player.clubId(), player.league(), player.contractExpiration(),
                    player.marketValueEur(), player.minutes(), player.goalsP90(), player.assistsP90(),
                    player.xgP90(), player.progPassesP90(), player.progCarriesP90(), player.tacklesP90(),
                    player.interceptionsP90(), player.dribblesP90()});
        }
        jdbc.batchUpdate(UPSERT_PLAYER, args);
        jdbc.update("update players set birth_year = extract(year from birth_date) where birth_date is not null");
    }

    private void upsertFbrefMatches(List<AuditRow> matches) {
        if (matches.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(matches.size());
        for (AuditRow match : matches) {
            args.add(new Object[]{
                    match.playerId(), match.fbrefRowIndex(), match.sourceSha256(), match.fbrefPlayer(),
                    match.fbrefSquad(), match.fbrefBirthYear(), match.matchStatus(), match.matchScore(),
                    match.isGoalkeeper(), match.minutes(), match.goalsP90(), match.assistsP90(),
                    match.xgP90(), match.progPassesP90(), match.progCarriesP90(), match.tacklesP90(),
                    match.interceptionsP90(), match.dribblesP90()});
        }
        jdbc.batchUpdate(UPSERT_FBREF_MATCH, args);
    }
}
