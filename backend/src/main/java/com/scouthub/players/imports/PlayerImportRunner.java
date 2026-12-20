package com.scouthub.players.imports;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.nio.file.Path;

/**
 * Runs the player import at startup when all three {@code scouthub.import.*-file} settings are set:
 * <pre>
 * PLAYERS_IMPORT_PLAYERS_FILE=ml/data/processed/players.csv \
 * PLAYERS_IMPORT_CLUBS_FILE=ml/data/processed/clubs.csv \
 * PLAYERS_IMPORT_FBREF_MATCHES_FILE=ml/data/processed/player_fbref_matches.csv \
 * java -jar scouthub-backend.jar
 * </pre>
 * Set {@code PLAYERS_IMPORT_DRY_RUN=true} to validate the files without writing.
 */
@Component
public class PlayerImportRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PlayerImportRunner.class);

    private final PlayerImportService service;
    private final String playersFile;
    private final String clubsFile;
    private final String fbrefMatchesFile;
    private final boolean dryRun;

    public PlayerImportRunner(PlayerImportService service,
                              @Value("${scouthub.import.players-file:}") String playersFile,
                              @Value("${scouthub.import.clubs-file:}") String clubsFile,
                              @Value("${scouthub.import.fbref-matches-file:}") String fbrefMatchesFile,
                              @Value("${scouthub.import.dry-run:false}") boolean dryRun) {
        this.service = service;
        this.playersFile = playersFile;
        this.clubsFile = clubsFile;
        this.fbrefMatchesFile = fbrefMatchesFile;
        this.dryRun = dryRun;
    }

    @Override
    public void run(ApplicationArguments args) {
        boolean anyConfigured = isConfigured(playersFile) || isConfigured(clubsFile) || isConfigured(fbrefMatchesFile);
        if (!anyConfigured) {
            return;
        }
        if (!isConfigured(playersFile) || !isConfigured(clubsFile) || !isConfigured(fbrefMatchesFile)) {
            throw new PlayerImportException(
                    "Configurez ensemble PLAYERS_IMPORT_PLAYERS_FILE, PLAYERS_IMPORT_CLUBS_FILE "
                            + "et PLAYERS_IMPORT_FBREF_MATCHES_FILE.");
        }
        PlayerImportService.ImportReport report = service.importFiles(
                Path.of(playersFile.trim()), Path.of(clubsFile.trim()), Path.of(fbrefMatchesFile.trim()), dryRun);
        log.info("Import joueurs {} : {} joueurs, {} clubs, {} liens FBref.",
                report.dryRun() ? "(dry-run, aucune écriture)" : "terminé",
                report.players(), report.clubs(), report.fbrefMatches());
    }

    private static boolean isConfigured(String value) {
        return value != null && !value.isBlank();
    }
}
