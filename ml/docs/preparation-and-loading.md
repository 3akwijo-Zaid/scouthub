# FBref preparation and PostgreSQL import

## Regenerate the data

From `ml/`, install the pinned ML and development dependencies in the same Python environment used by the notebook:

```powershell
python -m pip install -r requirements-dev.txt
python -m ipykernel install --user --name scouthub-ml --display-name "ScoutHub ML"
python scripts\run_preparation.py --kernel-name scouthub-ml
```

The notebook reads the source files from `data/raw/`, refreshes its saved outputs, writes `reports/source_manifest.json` and `reports/preparation_summary.md`, and writes the following files to the Git-ignored `data/processed/` directory:

- `players.csv`: V1-compatible player columns, with Transfermarkt IDs as `id` and `fbref_id` left null because FBref supplies no official player identifier. This is the player file consumed by the Java importer.
- `clubs.csv`: all clubs referenced by the exported players, keyed by Transfermarkt `club_id`, with domestic competition and country.
- `player_fbref_matches.csv`: one-to-one player-to-source-row cross-reference, including the FBref source SHA-256, zero-based raw data-row index, name, squad, birth year, match status, score, and FBref statistics. This remains the Java import audit file.
- `market_value_observations.csv`: selected Transfermarkt valuation observations with date, age in days, value, club, competition, and source SHA-256. This audit sidecar is **not** consumed by the Java importer and does not change the three-file import contract.
- `player_season_stints.csv`: appearance-supported FBref player-club stints, including rows below 450 minutes, source-row locators, match methods, and review evidence.
- `players_season_2024_25.csv`: one linked player-season per Transfermarkt player; raw totals are summed across resolved stints before applying the 450-minute threshold and recalculating per-90 rates. Ineligible rows remain with `exposure_eligible=false`.
- `player_season_review.csv`: unresolved, ambiguous, or unmapped appearance-backed player-club links, including nearest same-birth-year candidates when available. Suggestions are never auto-accepted.

The source manifest records SHA-256 hashes and row counts for every loaded Transfermarkt and FBref input, plus hashes and row counts for the generated files. It also records the FBref season, Transfermarkt reference date, valuation-age window, and player-season aggregation policy. Transfermarkt `appearances.csv` is used to establish a player's in-season club stints; it is not itself a performance-stat source. In the current snapshot, source URLs, retrieval dates, versions, and terms were not available, so those manifest fields are explicitly null and provenance remains incomplete. Do not treat nulls as evidence that source terms were checked; fill them only from verified acquisition records. Raw source data stays out of Git.

The source row index is only a locator within the hashed source file; it is not an official FBref ID. Statistics for `nominal` and `autre_club` matches remain in the Java-facing audit export but are withheld from `players.csv`. The separate player-season pilot uses appearance-backed club links and a labelled deterministic simulation policy for strict nominal matches; this is explicitly **not human verification**, and those sidecars are not imported by Java. The aggregate report at `reports/preparation_summary.md` records coverage, pilot counts, and unresolved review cases without committing player-level exports.

The compatibility `players.csv` still does not include the selected market-valuation date or its age. Those fields are persisted separately in `market_value_observations.csv`; the sidecar is not loaded by the current Java importer. Promoting observations into a player-season/API contract is pending agreement with the backend owner; do not extend the existing API export schema unilaterally.

The current fields and limitations are documented in [`data_dictionary.md`](data_dictionary.md). Initial descriptive KPI definitions are in [`kpi-proposal.md`](kpi-proposal.md); they are proposals for Aymen's review, not approved dashboard or API behavior.

## Reproducible descriptive EDA

After regenerating the preparation outputs, execute `notebooks/02_eda.ipynb` in VS Code with **Run All**, or run it headlessly with the pinned environment:

```powershell
python scripts\run_eda.py --kernel-name scouthub-ml
```

The EDA notebook validates each sidecar's manifest hash and row count, then displays cohort/threshold sensitivity, stint distributions by competition, per-90 completeness and distributions, separate goalkeeper/outfield medians, valuation context, and unresolved review mix. It performs no model training and writes no additional data files. The threshold and KPI proposals remain descriptive until their owners approve the denominator and role policy.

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

With Temurin 21, `cd backend && ./gradlew test bootJar --no-daemon -q` passed. The Java importer was run with the unmodified repository migrations against disposable `pgvector/pgvector:pg16` and `pgvector/pgvector:pg18` containers (PostgreSQL 16.16 and 18.7, pgvector 1.0.0), without persistent volumes or changes to the host PostgreSQL service. PostgreSQL 16 matches the project's Compose image.

Two database histories were verified:

- Fresh database: Flyway applied the complete migration chain through `V20261220_1800`.
- Existing database: Flyway first migrated through `V20261220_1700`, then applied `V20261220_1800` when the importer started.

All four first imports produced 1,797 players, 96 clubs, and 1,797 FBref matches. Repeating each import left the row counts unchanged. The temporary `scouthub` role was made a PostgreSQL superuser to match the project's Compose setup, where `POSTGRES_USER=scouthub` initializes the database superuser.
