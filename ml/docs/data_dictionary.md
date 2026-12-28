# Current preparation export data dictionary

**Status:** draft for review with Aymen. This describes the current compatibility exports; it is not an approved player-season or API contract.

## Scope and grain

- FBref source season: 2024-25; Transfermarkt reference date: 2025-06-30.
- `players.csv` contains one Transfermarkt player per row only when an FBref row was linked. It is not the complete Transfermarkt candidate population.
- `clubs.csv` contains one Transfermarkt club per row.
- `player_fbref_matches.csv` contains one accepted player-to-FBref-row link per row. Its zero-based row index is meaningful only with the matching FBref source SHA-256.
- The compatibility `players.csv` and `player_fbref_matches.csv` still use one selected FBref club row and a 450-minute **per-row** threshold. They are not complete player-season records.
- Separate 2024-25 player-season pilot sidecars now retain appearance-supported club stints, aggregate raw totals before applying the 450-minute threshold, and calculate rates from aggregated totals. These sidecars are not part of the Java import contract.
- The unique-player coverage KPI excludes FBref identities without a birth year; those rows remain in the row-level review population.

All source values remain source values unless a derivation is specified below. No missing value is imputed. The exact input hashes and row counts for the current run are in [`../reports/source_manifest.json`](../reports/source_manifest.json). Source URLs, retrieval dates, versions, and terms are not yet recorded there.

## `players.csv`

Database-compatible profile and performance export. Columns match the existing `players` import contract. `age` and the display `club` name are intentionally absent; the API derives age from `birth_date` and joins club details through `club_id`.

| Field | Unit / meaning | Source or derivation | Missingness and caveats |
|---|---|---|---|
| `id` | Transfermarkt player identifier | `players.player_id` | Required and unique in this export. |
| `fbref_id` | Official FBref identifier | None available in the source | Always null; the FBref row locator is not an official player ID. |
| `name` | Player display name | Transfermarkt player profile | Source spelling retained. |
| `birth_date` | ISO date | Transfermarkt player profile | Source missingness retained. |
| `position` | Position group | Transfermarkt player profile | Source classification; not a model role assignment. |
| `sub_position` | Sub-position | Transfermarkt player profile | Source missingness retained. |
| `foot` | Preferred foot | Transfermarkt player profile | May be missing. |
| `height_cm` | Centimetres | Transfermarkt `height_in_cm`, renamed | Source missingness retained. |
| `nationality` | Citizenship | Transfermarkt player profile | Source missingness retained. |
| `country_of_birth` | Country | Transfermarkt player profile | Source missingness retained. |
| `club_id` | Transfermarkt club identifier | Transfermarkt player profile as of the selected valuation observation | Join key to `clubs.id`; club at the observation date, not necessarily a current club. |
| `league` | Domestic competition code | Transfermarkt club/competition data | Competition at the selected club observation. |
| `contract_expiration` | Date | Transfermarkt player profile | May be missing; not used as a performance feature. |
| `market_value_eur` | Euros | Latest Transfermarkt valuation on or before 2025-06-30, within the preceding 365 days | The selected valuation date and age are not included in this compatibility export. A value must not be presented as current without that context. |
| `minutes` | FBref minutes in the selected club row | FBref `Min`; exported only for `exact` and `fuzzy` matches | Missing for unreviewed match statuses or missing source values. Filtered at 450 minutes per club row, not aggregated across stints. |
| `goals_p90` | Goals per 90 | FBref `Gls / 90s` | Only exposed for `exact` and `fuzzy` matches; source zero and missing are distinct. |
| `assists_p90` | Assists per 90 | FBref `Ast / 90s` | Same withholding and missingness rules as `minutes`. |
| `xg_p90` | Expected goals per 90 | FBref `xG / 90s` | Same withholding and missingness rules as `minutes`. |
| `prog_passes_p90` | Progressive passes per 90 | FBref `PrgP / 90s` | Same withholding and missingness rules as `minutes`. |
| `prog_carries_p90` | Progressive carries per 90 | FBref `PrgC / 90s` | Same withholding and missingness rules as `minutes`. |
| `tackles_p90` | Tackles per 90 | FBref `Tkl / 90s` | Same withholding and missingness rules as `minutes`. |
| `interceptions_p90` | Interceptions per 90 | FBref `Int / 90s` | Uses the exact unsuffixed `Int` column. |
| `dribbles_p90` | Successful take-ons per 90 | FBref `Succ / 90s` | Same withholding and missingness rules as `minutes`. |

Per-90 values are calculated on the selected FBref club row, not from season totals aggregated across verified stints. The dataset includes goalkeepers; these outfield-oriented rates should not be compared across roles without a role policy.

## `market_value_observations.csv`

One selected Transfermarkt valuation per in-scope player. This is a local audit sidecar, not part of the Java import contract.

| Field | Unit / meaning | Source or derivation | Missingness and caveats |
|---|---|---|---|
| `player_id` | Transfermarkt player identifier | `players.player_id` | Required and unique in the selected snapshot. |
| `market_value_eur` | Euros | Selected `player_valuations.market_value_in_eur` | Source value; no currency conversion or imputation. |
| `currency` | ISO currency code | `EUR`, because the source field is in euros | Fixed source unit. |
| `valuation_date` | ISO date | Selected Transfermarkt valuation date | Latest observation on or before the reference date, within 365 days. |
| `valuation_age_days` | Days | `reference_date - valuation_date` | Non-negative and at most the configured maximum; future/stale observations fail validation. |
| `reference_date` | ISO date | Notebook `REF_DATE` | Currently 2025-06-30. |
| `club_id` | Transfermarkt club identifier | Club on the selected valuation observation | Must agree with the profile club chosen from that valuation. |
| `club` | Club name | Transfermarkt club lookup for `club_id` | Source spelling retained. |
| `source_competition_id` | Transfermarkt competition code | `player_club_domestic_competition_id` on the valuation row | Source missingness is preserved. |
| `league` | In-scope domestic competition code | Transfermarkt club and 2024 competition mapping | Context for the selected club; do not substitute it for missing `source_competition_id`. |
| `source_sha256` | SHA-256 digest | Exact Transfermarkt valuations CSV bytes | Required source snapshot key. |

## `clubs.csv`

| Field | Unit / meaning | Source or derivation | Missingness and caveats |
|---|---|---|---|
| `id` | Transfermarkt club identifier | Transfermarkt clubs | Required and unique. |
| `name` | Club name | Transfermarkt clubs | Source spelling retained. |
| `league` | Domestic competition code | Transfermarkt club competition | Required for the current exported clubs. |
| `country` | Country name | Transfermarkt competition metadata | Required for the current exported clubs. |

## `player_fbref_matches.csv`

One-to-one audit links for the players in `players.csv`. This file retains FBref statistics for uncertain accepted links; the API-facing export withholds their performance fields pending review.

| Field | Unit / meaning | Source or derivation | Missingness and caveats |
|---|---|---|---|
| `player_id` | Transfermarkt player identifier | `players.csv.id` | Required and unique in the current export. |
| `fbref_row_index` | Zero-based data-row index | Original FBref CSV order | Not stable across source-file versions; use only with `source_sha256`. |
| `source_sha256` | SHA-256 digest | Exact FBref input bytes | Required provenance key for the row locator. |
| `fbref_player` | FBref player name | `Player` | Source spelling retained. |
| `fbref_squad` | FBref team name | `Squad` | A player-season may have several club rows; this export currently keeps one selected link per player. |
| `fbref_birth_year` | Calendar year | `Born` | Required for automatically accepted links. |
| `match_status` | Identity-link method/state | Matching pipeline | `exact`, `fuzzy`, `nominal`, or `autre_club`; the latter two require manual review. |
| `match_score` | Method-specific score | Exact/fuzzy/nominal matcher | Scores are not calibrated probabilities and should not be compared across methods as confidence values. |
| `is_goalkeeper` | Boolean | `Pos == "GK"` | Role flag; goalkeepers are retained. |
| `minutes` | FBref club-row minutes | `Min` | Stint-level, subject to the 450-minute per-row filter. |
| `goals_p90`, `assists_p90`, `xg_p90`, `prog_passes_p90`, `prog_carries_p90`, `tackles_p90`, `interceptions_p90`, `dribbles_p90` | Events per 90 | Corresponding FBref total divided by `90s` | Same formulas as `players.csv`; retained here for review even when the link is untrusted. |

## Player-season pilot sidecars

These are reproducible research outputs, **not approved API/database contracts**. The multi-club links use Transfermarkt appearances joined to the 2024 games and mapped through the D1 96-club mapping table. Only rows with the same birth year and an accepted exact, fuzzy, or strict nominal name rule are linked. The source FBref row index is paired with the FBref source hash.

The nominal method is a deterministic **simulation policy**, not a human identity verification. It requires the same birth year, mapped club during the season, one-to-one candidate resolution, and a qualifying name rule; the output records `review_mode=simulated_rule_review` and explicit evidence text. The existing Java-facing `players.csv` continues withholding nominal and other-club statistics.

### `player_season_stints.csv`

One resolved player-club stint per row, retaining rows below 450 minutes so that exposure can be aggregated before filtering.

| Field | Unit / meaning | Source or derivation | Missingness and caveats |
|---|---|---|---|
| `player_id` | Transfermarkt identifier | Transfermarkt profile | Required for a resolved row. |
| `name`, `birth_year` | Name and calendar year | Transfermarkt profile | Birth year is required to link; missing values are not matched. |
| `player_club_id`, `stint_club`, `league`, `squad` | Club identifiers/names and competition | Transfermarkt appearance club, 2024 games, and `club_mapping.csv` | Only in-scope clubs with a reviewed mapping can be linked. |
| `current_squad`, `stint_is_transfer` | Current club context and transfer flag | Current profile vs. appearance-supported stint | Context only; not a transfer-date claim. |
| `fbref_row_index`, `fbref_source_sha256` | Source locator and SHA-256 | Original FBref CSV order and exact source bytes | Locator is stable only for this exact source hash. |
| `fbref_player`, `fbref_birth_year`, `position` | FBref identity and role | `Player`, `Born`, and `Pos` | Source spelling and role retained. |
| `minutes`, `nineties` | Minutes and 90-minute units | FBref `Min` and `90s` | Raw stint exposure; no per-row threshold is applied here. |
| `goals_total`, `assists_total`, `xg_total`, `progressive_passes_total`, `progressive_carries_total`, `tackles_total`, `interceptions_total`, `successful_dribbles_total` | Raw FBref totals | Exact unsuffixed source columns | Missing source values remain missing. |
| `match_method`, `match_score` | Link rule and method-specific score | Exact/fuzzy/nominal matcher | Score is not a probability. |
| `review_mode`, `review_evidence` | Decision provenance | Deterministic pipeline rule | `simulated_rule_review` is not a human review. |

### `players_season_2024_25.csv`

One row per linked Transfermarkt player for the 2024-25 season. Raw totals and minutes are aggregated across resolved stints first; per-90 values are then calculated as the corresponding aggregate total divided by summed `90s`. Missing values are not filled with zero. Rows below the 450-minute aggregate threshold remain in the file with `exposure_eligible=false`; `player_seasons_450` is the in-memory eligible cohort.

The file contains `player_id`, `season`, `minutes`, `nineties`, aggregate totals, `goals_p90`, `assists_p90`, `xg_p90`, `prog_passes_p90`, `prog_carries_p90`, `tackles_p90`, `interceptions_p90`, `dribbles_p90`, `stint_count`, `squads`, `leagues`, `positions`, `is_goalkeeper`, `has_goalkeeper_stint`, `match_methods`, `simulated_review_stints`, and `exposure_eligible`. It also carries `name`, `current_club`, `current_league`, `market_value_eur`, `valuation_date`, `valuation_age_days`, `market_value_source_sha256`, and `fbref_source_sha256`.

The market value is the selected Transfermarkt observation at the reference date (2025-06-30), not a season-average valuation. `is_goalkeeper` is true only when every linked stint has `Pos == "GK"`; mixed-role cases are also visible through `has_goalkeeper_stint` and `positions`. No role-specific KPI policy is approved.

### `player_season_review.csv`

Unresolved appearance-supported player-club pairs. The file records unmatched rows and ambiguous candidates; for unmatched cases with same-birth-year FBref rows, up to three nearest name candidates are included for inspection. These candidates are not accepted links. `review_reason` explains why the pipeline withheld the pair. The source hash is retained where available.

## Missing work before use as a season-feature contract

1. Record verified source URLs, retrieval dates, dataset versions, and terms in the source manifest.
2. Agree with the backend owner whether and how the observation sidecar should enter a reviewed player-season/API contract; keep the existing player API export unchanged until then.
3. Replace the labelled simulation decision policy with genuine reviewer decisions before publishing nominal matches as verified facts.
4. Investigate the unresolved and ambiguous rows in `player_season_review.csv`; do not auto-promote its nearest candidates.
5. Define goalkeeper/position eligibility, low-sample policy, and missingness semantics with the consuming team.
