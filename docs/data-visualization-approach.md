# ScoutHub football data visualization approach

## Research notes

- Recruitment tools start with a role and a shortlist question. StatsBomb's recruitment walkthrough first defines the forward role and selected metrics, then compares the shortlist against a position cohort and minimum-minutes threshold before deeper scouting. [StatsBomb, forward recruitment workflow](https://blogarchive.statsbomb.com/articles/soccer/using-statsbomb-iq-for-player-recruitment-forwards/)
- Percentiles and radar charts are useful for a fast player-profile summary when role-specific cohorts and real values accompany the visual. Radars still have axis-order and area-perception limitations; they should not become a single score. [StatsBomb, radar limitations and use](https://blogarchive.statsbomb.com/articles/soccer/revisiting-radars/)
- Modern role radars use position-specific reference ranges and exposure-aware rates. Defensive counts need opportunity context; raw tackle/interception volume is not defensive quality. [Hudl StatsBomb, 2023 radar update](https://blogarchive.statsbomb.com/articles/soccer/new-statsbomb-radars-2023-update/)
- Dense event views such as passing networks and shot maps need metric definitions, counts and video/context beside them. They are not substitutes for underlying data or qualitative review. [StatsBomb, passing-network interpretation](https://blogarchive.statsbomb.com/articles/soccer/explaining-xgchain-passing-networks/)

## ScoutHub decisions

1. **Discovery:** filter the available player population by name, position, league and minimum minutes.
2. **Profile:** show actual per-90 outputs beside percentiles from the same position/sub-position cohort. Keep the cohort and exposure visible. The short text labels high and low relative outputs as signals, never as a talent grade.
3. **Interpretation:** explain that per-90 production is affected by role, league, team style and opportunity; defensive volume does not measure success. Ask the user to validate with video and scouting reports.
4. **Dataset exploration:** prioritize recruitment questions. Rank players by finishing, creation, progression or defensive activity; compare role medians with P10–P90 and Q1–Q3 ranges (suppress groups with fewer than eight observations); and inspect production versus the single market-value observation to find profiles far from that sample's trend (not a valuation). Use a role-relative radar for multi-ability context, not a single score. The market-value scatter uses a logarithmic axis because values are strongly right-skewed, colors points by role and shows player identity on hover. Show row counts, exposure thresholds and whether the view covers all rows or a bounded sample.
5. **Source limitations:** do not draw shot maps, touch maps, passing networks, or progression trends from this aggregate season file. It has no event coordinates or match-by-match time series. Do not treat one market-value observation as a trend.
6. **Data quality:** structural completeness/validity scores describe file shape. They do not certify player identity, metric validity, source terms, or suitability for recruitment decisions.

