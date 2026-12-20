# FBref preparation and PostgreSQL loading

## Regenerate the data

From `ml/`, install the pinned ML and development dependencies in the same Python environment used by the notebook:

```powershell
python -m pip install -r requirements-dev.txt
python -m ipykernel install --user --name scouthub-ml --display-name "ScoutHub ML"
python scripts\run_preparation.py --kernel-name scouthub-ml
```

The notebook reads the source files from `data/raw/`, refreshes its saved outputs, and writes these reproducible exports to the Git-ignored `data/processed/` directory:

- `players.csv`: V1-compatible player columns, with Transfermarkt IDs as `id` and `fbref_id` left null because FBref supplies no official player identifier.
- `clubs.csv`: all clubs referenced by the exported players (96 in the current dataset), keyed by Transfermarkt `club_id`, with domestic competition and country.
- `player_fbref_matches.csv`: one-to-one player-to-source-row cross-reference, including the FBref source SHA-256, zero-based raw data-row index, name, squad, birth year, match status, score, and FBref statistics.

The source row index is only a locator within the hashed source file; it is not represented as an official FBref ID. Statistics for `nominal` and `autre_club` matches remain available in the audit export but are withheld from the API-facing `players.csv` until reviewed. The aggregate report at `reports/preparation_summary.md` records coverage and the higher-risk review cases without committing player-level exports.

Check the generated files without a database connection:

```powershell
python scripts\load_preparation_to_postgres.py --validate-only
```

## Load into PostgreSQL

Apply the backend Flyway migrations, including `backend/src/main/resources/db/migration/V20261220_1500__player_fbref_matches.sql`, before loading. Then set `POSTGRES_URL` (or `DATABASE_URL`) to the target database and run:

```powershell
python scripts\load_preparation_to_postgres.py
```

The loader upserts clubs first, then players, then FBref cross-reference rows, in one transaction. Re-running it updates the same Transfermarkt player IDs and audit rows instead of inserting duplicates. It does not create or populate a fabricated `fbref_id`.
