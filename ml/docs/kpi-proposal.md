# Descriptive KPI proposal

**Status:** draft for review with Aymen. These are preparation and data-quality measures, not model outputs or player ratings. Legacy FBref row KPIs use the 450-minute per-club-row population; player-season pilot KPIs use all linked player-seasons unless explicitly restricted to `exposure_eligible`.

| KPI | Formula | Population / denominator | Caveats |
|---|---|---|---|
| FBref row coverage | Distinct matched FBref row locators / eligible FBref player-club rows | Current 450+ minute FBref rows, by league and overall | A row is a player-club stint, not a unique player-season. Uncertain accepted links are shown separately, not silently treated as trusted. |
| Unique-player coverage | Distinct matched `(Player, Born)` identities / distinct eligible `(Player, Born)` identities | Eligible FBref rows with non-missing player name and birth year | Rows without a birth year are reported separately and excluded; identity normalization and source spelling affect grouping. This does not count player-season stints. |
| Source-field completeness | Non-missing values / rows for each declared source field | Report separately by league and position group | Missing values remain missing; do not replace them with zero. |
| Exposure distribution | Median and quantiles of `minutes` | Eligible FBref club rows, separately by league and position group | Current threshold is per club row; it does not represent aggregate exposure across transfers. |
| Match-status mix | Count and share by `exact`, `fuzzy`, `nominal`, `autre_club`, ambiguous, and unmatched | Transfermarkt candidates and eligible FBref rows reported separately | Status populations have different denominators. The Java-facing export still withholds `nominal` and `autre_club`; season-pilot nominal links are separately labelled as simulation-policy matches. |
| Low-exposure sensitivity | Recompute eligible counts/coverage at documented minute thresholds | Same source snapshot and identity rules | Threshold comparisons are descriptive and must not silently change the production threshold. |
| Multi-stint share | Player-seasons with `stint_count > 1` / all linked player-seasons | `players_season_2024_25.csv` | Depends on appearance-backed club mapping and simulated nominal rules; not a transfer-completeness claim. |
| Aggregated exposure | Count of linked player-seasons with summed minutes >= 450, with sensitivity at 900 and 1,350 | All rows in `players_season_2024_25.csv` | Threshold is applied after summing matched stints; rows below the threshold remain available with `exposure_eligible=false`. |
| Season feature completeness | Non-missing aggregate totals and per-90 values / eligible player-seasons | Report overall and separately for `is_goalkeeper` | Source missingness is preserved; do not infer zero performance from a missing feature. |
| Review backlog | Distinct appearance-supported player-club pairs unresolved or ambiguous; report candidate rows separately | `player_season_review.csv` | One unresolved pair can have up to three candidate rows. Nearest-name candidates are suggestions only; all simulated nominal links remain explicitly non-human-verified. |

## Current-snapshot reference values

These values are generated from the exact inputs named in [`../reports/source_manifest.json`](../reports/source_manifest.json), not universal expected counts:

- FBref player-club rows: 1,982 after the current 450-minute row threshold.
- Matched rows: 1,797 / 1,982 (90.7%); includes links that remain withheld pending review.
- Unique-player coverage: 1,796 / 1,946 (92.3%); two distinct eligible FBref identities without a birth year are excluded from this rate and reported for review.
- Current Transfermarkt status counts are in [`preparation_summary.md`](../reports/preparation_summary.md).
- Player-season pilot: 2,327 resolved stints across 2,188 linked player-seasons; 139 players have multiple stints. At aggregated thresholds, 1,807 pass 450 minutes, 1,473 pass 900, and 1,145 pass 1,350.
- The review file has 49 unresolved player-club pairs represented by 111 review/candidate rows; 109 rows include a nearest same-birth-year FBref name candidate. The 101 nominal stints accepted by simulation rules are not human-verified.
- Threshold sensitivity is available in [`../notebooks/02_eda.ipynb`](../notebooks/02_eda.ipynb); it is exploratory and does not change the persisted eligibility flag.

## Approval and limitations

- Aymen should approve denominators, cohort definitions, and labels before these KPIs are exposed in dashboard/API contracts.
- The compatibility player export remains at its original selected-row grain. The new player-season sidecar is a pilot built from appearance-supported stints; its nominal links are simulation-policy decisions, not verified identities.
- Define the denominator for season-level coverage from all in-scope Transfermarkt players with season appearances, not just linked player-seasons, before publishing a percentage.
- Define goalkeeper/position eligibility, low-sample policy, valuation target date, and missingness semantics with the consuming team before adopting any player-feature KPI.
- No value-gap, fair-value, similarity, form, trajectory, anomaly, or causal KPI is implemented by this proposal.
