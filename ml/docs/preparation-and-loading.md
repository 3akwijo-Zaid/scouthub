# FBref preparation and PostgreSQL import

## Regenerate the data

From `ml/`, install the pinned ML and development dependencies in the same Python environment used by the notebook:

```powershell
python -m pip install -r requirements-dev.txt
python -m ipykernel install --user --name scouthub-ml --display-name "ScoutHub ML"
python scripts\run_preparation.py --kernel-name scouthub-ml
```

The notebook reads the source files from `data/raw/`, refreshes its saved outputs, and writes these reproducible exports to the Git-ignored `data/processed/` directory:

- `players.csv`: V1-compatible player columns, with Transfermarkt IDs as `id` and `fbref_id` left null because FBref supplies no official player identifier.
- `clubs.csv`: all clubs referenced by the exported players, keyed by Transfermarkt `club_id`, with domestic competition and country.
- `player_fbref_matches.csv`: one-to-one player-to-source-row cross-reference, including the FBref source SHA-256, zero-based raw data-row index, name, squad, birth year, match status, score, and FBref statistics.

The source row index is only a locator within the hashed source file; it is not an official FBref ID. Statistics for `nominal` and `autre_club` matches remain available in the audit export but are withheld from the API-facing `players.csv` until reviewed. The aggregate report at `reports/preparation_summary.md` records coverage and the higher-risk review cases without committing player-level exports.

## Validate and import

The Java importer is the only database loader. It validates the three canonical exports in dry-run mode, then upserts clubs, players, and FBref matches in one transaction. Run it from `backend/` after PostgreSQL is available:

```bash
./gradlew bootJar
JAR=build/libs/scouthub-backend-0.1.0-SNAPSHOT.jar
EXPORTS=../ml/data/processed

# Validate all CSVs and cross-file keys without writing to PostgreSQL.
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_PLAYERS_FILE="$EXPORTS/players.csv" \
PLAYERS_IMPORT_CLUBS_FILE="$EXPORTS/clubs.csv" \
PLAYERS_IMPORT_FBREF_MATCHES_FILE="$EXPORTS/player_fbref_matches.csv" \
PLAYERS_IMPORT_DRY_RUN=true \
java -jar "$JAR" --spring.main.web-application-type=none

# Import after the dry-run succeeds (Flyway applies migrations on startup).
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/scouthub \
SPRING_DATASOURCE_USERNAME=scouthub SPRING_DATASOURCE_PASSWORD=change_me \
PLAYERS_IMPORT_PLAYERS_FILE="$EXPORTS/players.csv" \
PLAYERS_IMPORT_CLUBS_FILE="$EXPORTS/clubs.csv" \
PLAYERS_IMPORT_FBREF_MATCHES_FILE="$EXPORTS/player_fbref_matches.csv" \
java -jar "$JAR" --spring.main.web-application-type=none
```

The import is idempotent on Transfermarkt player IDs, club IDs, and FBref match `player_id`s. The legacy `player_audit` table from migration `V20261220_1700` is retained for existing databases but is no longer read or written; `player_fbref_matches` is canonical.

The new table is added by `backend/src/main/resources/db/migration/V20261220_1800__player_fbref_matches.sql`, after the existing `V20261220_1700` migration, so Flyway can apply it both to a fresh database and to one already migrated through `1700`. Run `git fetch origin main` then `bash verify.sh origin/main` from the repository root to check migration names, duplicates, immutability, and ordering.

## Local import verification (2026-12-20)

With Temurin 21, `cd backend && ./gradlew test bootJar --no-daemon -q` passed. The Java importer was also run against a disposable PostgreSQL 18.6 cluster in two states: a fresh database, and a database first migrated through `V20261220_1700`. Both runs applied `V20261220_1800` and imported 1,797 players, 96 clubs, and 1,797 FBref matches. Repeating the import left the row counts unchanged.

The local PostgreSQL installation does not include pgvector. To exercise the importer without changing repository migrations, the disposable test cluster used temporary copies of the historical migrations: the pgvector extension declaration in `V1` was omitted, and the vector column and HNSW index in `V20261220_1600` were replaced/omitted. `V20261220_1800` and the Java importer were unchanged. This verifies the new migration and importer on both database histories, but does not verify the exact full migration chain with pgvector installed; that remains a separate environment-level check.
