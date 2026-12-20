package com.scouthub.players.imports;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.nio.file.Path;

/**
 * Runs the player import at startup when {@code scouthub.import.players-file} is set, so a
 * developer or an operator can load Saad's export with the normal application jar:
 * <pre>
 * PLAYERS_IMPORT_FILE=ml/exports/players_clean.csv \
 * PLAYERS_IMPORT_AUDIT_FILE=ml/exports/players_audit.csv \
 * java -jar scouthub-backend.jar
 * </pre>
 * Set {@code PLAYERS_IMPORT_DRY_RUN=true} to validate the files without writing.
 */
@Component
public class PlayerImportRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PlayerImportRunner.class);

    private final PlayerImportService service;
    private final String playersFile;
    private final String auditFile;
    private final boolean dryRun;

    public PlayerImportRunner(PlayerImportService service,
                              @Value("${scouthub.import.players-file:}") String playersFile,
                              @Value("${scouthub.import.audit-file:}") String auditFile,
                              @Value("${scouthub.import.dry-run:false}") boolean dryRun) {
        this.service = service;
        this.playersFile = playersFile;
        this.auditFile = auditFile;
        this.dryRun = dryRun;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (playersFile == null || playersFile.isBlank()) {
            return;
        }
        Path players = Path.of(playersFile.trim());
        Path audit = auditFile == null || auditFile.isBlank() ? null : Path.of(auditFile.trim());
        PlayerImportService.ImportReport report = service.importFiles(players, audit, dryRun);
        log.info("Import joueurs {} : {} joueurs, {} clubs, {} lignes d'audit.",
                report.dryRun() ? "(dry-run, aucune écriture)" : "terminé",
                report.players(), report.clubs(), report.auditRows());
    }
}
