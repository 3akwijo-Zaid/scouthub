package com.scouthub.players.imports;

import com.scouthub.players.imports.PlayerCsvParser.AuditRow;
import com.scouthub.players.imports.PlayerCsvParser.ClubRow;
import com.scouthub.players.imports.PlayerCsvParser.ParsedPlayers;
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
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Loads Saad's preparation exports into PostgreSQL.
 * <p>
 * Clubs are upserted before players (FK), both by their Transfermarkt ids, so the import is
 * idempotent: running it again updates existing rows instead of duplicating them. The optional
 * audit file fills {@code player_audit} with the matching status/score and the FBref labels,
 * which keeps the FBref join available in the database even though {@code fbref_id} is empty.
 * Embeddings/vectors are untouched. Dry-run parses and validates both files without writing.
 */
@Service
public class PlayerImportService {

    public record ImportReport(int players, int clubs, int auditRows, boolean dryRun) {
    }

    private static final String UPSERT_CLUB = """
            INSERT INTO clubs (id, name, league)
            VALUES (?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
                name = EXCLUDED.name,
                league = COALESCE(EXCLUDED.league, clubs.league)""";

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

    private static final String UPSERT_AUDIT = """
            INSERT INTO player_audit (
                player_id, match_status, match_score, fbref_player, fbref_squad, is_goalkeeper)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (player_id) DO UPDATE SET
                match_status = EXCLUDED.match_status,
                match_score = EXCLUDED.match_score,
                fbref_player = EXCLUDED.fbref_player,
                fbref_squad = EXCLUDED.fbref_squad,
                is_goalkeeper = EXCLUDED.is_goalkeeper""";

    private final JdbcTemplate jdbc;

    public PlayerImportService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public ImportReport importFiles(Path playersFile, Path auditFile, boolean dryRun) {
        if (playersFile == null) {
            throw new PlayerImportException("Aucun fichier joueurs fourni.");
        }
        try (Reader players = Files.newBufferedReader(playersFile, StandardCharsets.UTF_8);
             Reader audit = auditFile == null ? null : Files.newBufferedReader(auditFile, StandardCharsets.UTF_8)) {
            return importReaders(players, audit, dryRun);
        } catch (IOException e) {
            throw new PlayerImportException("Lecture impossible : " + e.getMessage(), e);
        }
    }

    /** Package-private entry point for tests; callers pass readers opened on the CSV files. */
    ImportReport importReaders(Reader playersReader, Reader auditReader, boolean dryRun) {
        ParsedPlayers parsed = PlayerCsvParser.parsePlayers(playersReader);
        List<AuditRow> auditRows = auditReader == null ? List.of() : PlayerCsvParser.parseAudit(auditReader);
        checkAuditReferences(parsed.players(), auditRows);

        if (!dryRun) {
            upsertClubs(parsed.clubs());
            upsertPlayers(parsed.players());
            upsertAudit(auditRows);
        }
        return new ImportReport(parsed.players().size(), parsed.clubs().size(), auditRows.size(), dryRun);
    }

    private static void checkAuditReferences(List<PlayerRow> players, List<AuditRow> auditRows) {
        if (auditRows.isEmpty()) {
            return;
        }
        Set<Long> ids = new HashSet<>();
        for (PlayerRow player : players) {
            ids.add(player.playerId());
        }
        List<Long> missing = auditRows.stream()
                .map(AuditRow::playerId)
                .filter(id -> !ids.contains(id))
                .distinct()
                .limit(10)
                .toList();
        if (!missing.isEmpty()) {
            throw new PlayerImportException("Fichier audit invalide : player_id absent(s) du fichier joueurs : "
                    + missing + ".");
        }
    }

    private void upsertClubs(List<ClubRow> clubs) {
        if (clubs.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(clubs.size());
        for (ClubRow club : clubs) {
            args.add(new Object[]{club.id(), club.name(), club.league()});
        }
        jdbc.batchUpdate(UPSERT_CLUB, args);
    }

    private void upsertPlayers(List<PlayerRow> players) {
        if (players.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(players.size());
        for (PlayerRow p : players) {
            args.add(new Object[]{
                    p.playerId(), p.fbrefId(), p.name(), p.birthDate(), p.position(), p.subPosition(),
                    p.foot(), p.heightCm(), p.nationality(), p.countryOfBirth(), p.clubId(), p.league(),
                    p.contractExpiration(), p.marketValueEur(), p.minutes(), p.goalsP90(), p.assistsP90(),
                    p.xgP90(), p.progPassesP90(), p.progCarriesP90(), p.tacklesP90(), p.interceptionsP90(),
                    p.dribblesP90()});
        }
        jdbc.batchUpdate(UPSERT_PLAYER, args);
    }

    private void upsertAudit(List<AuditRow> rows) {
        if (rows.isEmpty()) {
            return;
        }
        List<Object[]> args = new ArrayList<>(rows.size());
        for (AuditRow row : rows) {
            args.add(new Object[]{
                    row.playerId(), row.matchStatus(), row.matchScore(), row.fbrefPlayer(),
                    row.fbrefSquad(), row.isGoalkeeper()});
        }
        jdbc.batchUpdate(UPSERT_AUDIT, args);
    }
}
