# Data dictionary — `players_season_2024_25.csv`

## Dataset overview

- **Grain:** one row per linked Transfermarkt player for the 2024-25 season.
- **Rows / columns:** 2,188 rows × 37 columns.
- **Exposure cohort:** 1,807 rows have `exposure_eligible=true` at the configured 450 aggregated-minute threshold. All 2,188 linked rows are retained.
- **Source files:** FBref 2024-25 player-club export and Transfermarkt player, valuation, appearance, game, club, and competition tables. The exact file hashes are recorded in `ml/reports/source_manifest.json`.
- **FBref source SHA-256:** `18fe8dbf3864be735d08a56c8a40f71ff0698e85a6610e0242ba82cfbb58746e`.
- **Data file SHA-256:** `0baab1ef23bc79b34a1b45864b2509ba9457f3927102fc0202e8cfa61e1dc42b`.
- **Separate outputs:** `player_season_stints.csv` preserves the 2,327 linked club stints; `player_season_review.csv` contains unresolved review candidates. The 49 unresolved player-club pairs appear as 111 review/candidate rows.
- This is a research sidecar, **not** the Java importer CSV or an approved API contract.

## Stint linking and aggregation

Transfermarkt appearances are joined to games in season 2024 and mapped to FBref `Squad` values using the D1 club mapping. Name candidates must share birth year and competition. Exact, fuzzy, and strict nominal-name rules are resolved conservatively; ambiguous or unmatched pairs are kept in the separate review file and are not linked.

The pipeline keeps rows below 450 minutes when aggregating. It sums each linked stint's minutes, `90s`, and raw statistic totals by player, then calculates per-90 metrics from summed totals divided by summed `90s`. Only after aggregation is `exposure_eligible` set using 450 total minutes. Missing source totals are preserved; they are not imputed as zero.

**Simulation disclosure:** 101 nominal stints passed the project's deterministic simulation rules. This is not human identity verification. They are marked in `simulated_review_stints` and `match_methods`; do not present them as externally reviewed. This sidecar does not change `players.csv`, `player_fbref_matches.csv`, or the Java import contract.

The market value is the selected Transfermarkt observation as of **2025-06-30**, not a season average. The attached valuation date, age, and source hash should be used when interpreting it.

## Column dictionary

| Column | Meaning / source | Notes |
|---|---|---|
| `player_id` | Transfermarkt player identifier | Join key to Transfermarkt player records. |
| `season` | FBref/Transfermarkt season label | `2024-25`. |
| `minutes` | Sum of FBref `Min` over linked stints | Threshold is applied after summation. |
| `nineties` | Sum of FBref `90s` over linked stints | Denominator for season per-90 features. |
| `stint_count` | Number of distinct linked FBref club rows | A row may be below 450 minutes. |
| `squads` | Semicolon-separated FBref squad names | Linked stints only. |
| `leagues` | Semicolon-separated competition codes | More than one code can occur. |
| `positions` | Semicolon-separated FBref position labels | Linked stints only. |
| `is_goalkeeper` | Boolean; all linked positions are `GK` | False for mixed-position players. |
| `has_goalkeeper_stint` | Boolean; at least one linked position is `GK` | Allows mixed-role cases to be identified. |
| `match_methods` | Semicolon-separated link methods | `exact`, `fuzzy`, and/or `nominal`; not a confidence probability. |
| `simulated_review_stints` | Count of nominal stints accepted by simulation rules | Not human-verified. |
| `goals` | Sum of FBref `Gls` | Raw total; source missingness retained. |
| `assists` | Sum of FBref `Ast` | Raw total; source missingness retained. |
| `xg` | Sum of FBref `xG` | Raw expected-goal total. |
| `progressive_passes` | Sum of FBref `PrgP` | Raw total. |
| `progressive_carries` | Sum of FBref `PrgC` | Raw total. |
| `tackles` | Sum of FBref `Tkl` | Raw total. |
| `interceptions` | Sum of the exact unsuffixed FBref `Int` column | Suffixed `Int_*` columns are not used. |
| `successful_dribbles` | Sum of FBref `Succ` | Successful take-ons. |
| `goals_p90` | `goals / nineties` | Missing if total or denominator is missing, or denominator is not positive. |
| `assists_p90` | `assists / nineties` | Same missingness rule. |
| `xg_p90` | `xg / nineties` | Same missingness rule. |
| `prog_passes_p90` | `progressive_passes / nineties` | Same missingness rule. |
| `prog_carries_p90` | `progressive_carries / nineties` | Same missingness rule. |
| `tackles_p90` | `tackles / nineties` | Same missingness rule. |
| `interceptions_p90` | `interceptions / nineties` | Same missingness rule. |
| `dribbles_p90` | `successful_dribbles / nineties` | Same missingness rule. |
| `exposure_eligible` | `minutes >= 450` | Threshold is configurable in the preparation notebook. |
| `name` | Transfermarkt player name | Source spelling retained. |
| `current_club` | Transfermarkt club at selected valuation/profile snapshot | Not necessarily the club for every season stint. |
| `current_league` | Transfermarkt competition context at selected profile snapshot | Not a replacement for the season stint leagues. |
| `market_value_eur` | Selected Transfermarkt value in euros | Value as of `valuation_date`, not an average. |
| `valuation_date` | Date of the selected market valuation | Latest eligible observation on/before 2025-06-30. |
| `valuation_age_days` | Days between valuation and reference date | Non-negative; selected values are within configured 365-day window. |
| `market_value_source_sha256` | SHA-256 of Transfermarkt valuation source | Provenance key. |
| `fbref_source_sha256` | SHA-256 of FBref CSV source | Required to interpret the FBref row links reproducibly. |

## Limitations

- No official FBref player ID is available; row-level identifiers are maintained in the separate stint file and are meaningful only with the FBref source hash.
- Some season stints may be unlinked; see `player_season_review.csv`. Candidate names in that file are suggestions, not accepted identities.
- The Transfermarkt appearance data and D1 club mapping determine which stints are observable; this is not proof of complete transfer history.
- Goalkeeper and outfield per-90 features are not directly comparable. Role-specific eligibility has not been approved.
- Per-90 measures at low minutes may be noisy; the 450-minute cutoff is a preparation threshold, not a quality guarantee.
- Source URLs, retrieval dates, versions, and terms were not available in the workspace; provenance fields remain incomplete in the manifest.
