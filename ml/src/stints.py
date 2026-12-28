from __future__ import annotations

import hashlib
from collections.abc import Iterable, Mapping
from pathlib import Path

import pandas as pd
from rapidfuzz import fuzz

from src.matching import has_near_tie, has_nominal_name_evidence, normalize_player_name


FBREF_TOTALS = {
    "Gls": "goals",
    "Ast": "assists",
    "xG": "xg",
    "PrgP": "progressive_passes",
    "PrgC": "progressive_carries",
    "Tkl": "tackles",
    "Int": "interceptions",
    "Succ": "successful_dribbles",
}

PER_90_COLUMNS = {
    "goals": "goals_p90",
    "assists": "assists_p90",
    "xg": "xg_p90",
    "progressive_passes": "prog_passes_p90",
    "progressive_carries": "prog_carries_p90",
    "tackles": "tackles_p90",
    "interceptions": "interceptions_p90",
    "successful_dribbles": "dribbles_p90",
}


def _require_columns(frame: pd.DataFrame, required: Iterable[str], label: str) -> None:
    missing = sorted(set(required).difference(frame.columns))
    if missing:
        raise ValueError(f"{label} is missing required columns: {missing}")


def _integer_identifiers(values: pd.Series, label: str) -> pd.Series:
    numeric = pd.to_numeric(values, errors="coerce")
    invalid = values.notna() & numeric.isna()
    fractional = numeric.notna() & numeric.mod(1).ne(0)
    if invalid.any() or fractional.any():
        examples = values.loc[invalid | fractional].head(5).tolist()
        raise ValueError(f"{label} contains invalid integer identifiers: {examples}")
    return numeric.astype("Int64")


def _name_pair_set(pairs: Iterable[tuple[object, object]]) -> set[tuple[str, str]]:
    normalized = set()
    for tm_name, fbref_name in pairs:
        tm_norm = normalize_player_name(tm_name)
        fbref_norm = normalize_player_name(fbref_name)
        if tm_norm and fbref_norm:
            normalized.add((tm_norm, fbref_norm))
    return normalized


def _candidate_method(
    tm_name: object,
    fbref_name: object,
    tm_norm: str | None,
    fbref_norm: str | None,
    manual_accept: set[tuple[str, str]],
    manual_reject: set[tuple[str, str]],
    fuzzy_threshold: int,
) -> tuple[str | None, float | None]:
    if not tm_norm or not fbref_norm:
        return None, None
    pair = (tm_norm, fbref_norm)
    if pair in manual_reject:
        return None, None
    if tm_norm == fbref_norm:
        return "exact", 100.0
    score = float(fuzz.token_sort_ratio(tm_name, fbref_name))
    if score >= fuzzy_threshold:
        return "fuzzy", score
    if pair in manual_accept or has_nominal_name_evidence(tm_name, fbref_name):
        return "nominal", score
    return None, score


def resolve_season_stints(
    tm_players: pd.DataFrame,
    fbref_rows: pd.DataFrame,
    appearances: pd.DataFrame,
    games: pd.DataFrame,
    club_mapping: pd.DataFrame,
    competition_to_league: Mapping[str, str],
    competition_codes: Iterable[str],
    season_year: int,
    fuzzy_threshold: int = 90,
    fuzzy_ambiguity_margin: float = 3,
    nominal_manual_accept: Iterable[tuple[object, object]] = (),
    nominal_manual_reject: Iterable[tuple[object, object]] = (),
) -> tuple[pd.DataFrame, pd.DataFrame]:
    if fuzzy_threshold < 0 or fuzzy_threshold > 100:
        raise ValueError("fuzzy_threshold must be between 0 and 100")
    if fuzzy_ambiguity_margin < 0:
        raise ValueError("fuzzy_ambiguity_margin must be non-negative")
    if not competition_to_league:
        raise ValueError("competition_to_league must not be empty")

    _require_columns(
        tm_players,
        {"player_id", "name", "birth_year", "club_id", "league"},
        "tm_players",
    )
    _require_columns(
        fbref_rows,
        {"Player", "Born", "Squad", "Comp", "Pos", "Min", "90s", *FBREF_TOTALS},
        "fbref_rows",
    )
    _require_columns(appearances, {"player_id", "game_id", "player_club_id"}, "appearances")
    _require_columns(
        games,
        {"game_id", "season", "competition_id", "home_club_id", "away_club_id"},
        "games",
    )
    _require_columns(club_mapping, {"club_id", "club", "squad"}, "club_mapping")

    if tm_players["player_id"].isna().any() or tm_players["player_id"].duplicated().any():
        raise ValueError("tm_players player_id values must be present and unique")
    if fbref_rows.get("_fbref_row_index", pd.Series(fbref_rows.index)).duplicated().any():
        raise ValueError("FBref source row indexes must be unique")
    if club_mapping["club_id"].isna().any() or club_mapping["club_id"].duplicated().any():
        raise ValueError("club_mapping club_id values must be present and unique")

    competition_codes = set(competition_codes)
    games = games.copy()
    for column in ("game_id", "home_club_id", "away_club_id"):
        games[column] = _integer_identifiers(games[column], f"games.{column}")
    appearances = appearances.copy()
    for column in ("player_id", "game_id", "player_club_id"):
        appearances[column] = _integer_identifiers(
            appearances[column], f"appearances.{column}"
        )
    selected_game_rows = games.loc[
        games["season"].eq(season_year)
        & games["competition_id"].isin(competition_codes),
        ["game_id", "competition_id", "home_club_id", "away_club_id"],
    ].drop_duplicates()
    if selected_game_rows.empty:
        raise ValueError(f"No games found for season {season_year} and requested competitions")
    if selected_game_rows["game_id"].duplicated().any():
        raise ValueError("Selected game_id values must be unique")
    selected_games = selected_game_rows[["game_id", "competition_id"]].copy()

    tm = tm_players[
        ["player_id", "name", "birth_year", "club_id", "league"]
    ].copy()
    tm["player_id"] = _integer_identifiers(tm["player_id"], "tm_players.player_id")
    tm["birth_year"] = pd.to_numeric(tm["birth_year"], errors="coerce").astype("Int64")
    tm["club_id"] = _integer_identifiers(tm["club_id"], "tm_players.club_id")
    tm["tm_name_norm"] = tm["name"].map(normalize_player_name)
    club_mapping = club_mapping.copy()
    club_mapping["club_id"] = _integer_identifiers(
        club_mapping["club_id"], "club_mapping.club_id"
    )
    if club_mapping["club_id"].duplicated().any():
        raise ValueError("club_mapping club_id values must remain unique after normalization")
    club_leagues = pd.concat(
        [
            selected_game_rows[["competition_id", "home_club_id"]].rename(
                columns={"competition_id": "league", "home_club_id": "club_id"}
            ),
            selected_game_rows[["competition_id", "away_club_id"]].rename(
                columns={"competition_id": "league", "away_club_id": "club_id"}
            ),
        ],
        ignore_index=True,
    ).dropna(subset=["club_id"]).drop_duplicates()
    if club_leagues["club_id"].duplicated().any():
        raise ValueError("Each in-season Transfermarkt club_id must map to exactly one league")

    fbref = fbref_rows.copy()
    if "_fbref_row_index" not in fbref:
        fbref["_fbref_row_index"] = fbref.index
    fbref = fbref.rename(columns={"_fbref_row_index": "fbref_row_index"})
    fbref["Born"] = pd.to_numeric(fbref["Born"], errors="coerce").astype("Int64")
    fbref["league"] = fbref["Comp"].map(competition_to_league)
    fbref["Player"] = fbref["Player"].astype("string")
    fbref["fbref_name_norm"] = fbref["Player"].map(normalize_player_name)
    if fbref["league"].isna().any():
        unknown = sorted(fbref.loc[fbref["league"].isna(), "Comp"].dropna().unique())
        raise ValueError(f"FBref rows contain unmapped competitions: {unknown}")

    season_appearances = appearances.merge(
        selected_games, on="game_id", how="inner", validate="many_to_one"
    )
    club_lookup = club_mapping[["club_id", "club", "squad"]].merge(
        club_leagues, on="club_id", how="left", validate="one_to_one"
    )
    season_appearances = season_appearances.merge(
        club_lookup.rename(columns={"club_id": "player_club_id"}),
        on="player_club_id",
        how="left",
        validate="many_to_one",
    )

    tm_current_squad = tm[["player_id", "club_id"]].merge(
        club_mapping[["club_id", "squad"]].rename(columns={"squad": "current_squad"}),
        on="club_id",
        how="left",
        validate="many_to_one",
    )[["player_id", "current_squad"]]
    team_pairs = (
        season_appearances.dropna(subset=["player_id"])
        .merge(
            tm[["player_id", "name", "tm_name_norm", "birth_year"]],
            on="player_id",
            how="inner",
            validate="many_to_one",
        )
        .dropna(subset=["squad", "league"])
        [
            [
                "player_id",
                "name",
                "tm_name_norm",
                "birth_year",
                "player_club_id",
                "club",
                "league",
                "squad",
            ]
        ]
        .rename(columns={"club": "stint_club"})
        .drop_duplicates()
    )
    team_pairs = team_pairs.merge(
        tm_current_squad, on="player_id", how="left", validate="many_to_one"
    )

    unmapped_appearances = (
        season_appearances.loc[season_appearances["squad"].isna(), ["player_id", "player_club_id"]]
        .drop_duplicates()
        .merge(tm[["player_id", "name"]], on="player_id", how="inner", validate="many_to_one")
        .rename(columns={"name": "tm_name", "player_club_id": "tm_club_id"})
        .assign(
            status="unmapped_appearance_club",
            review_reason="Transfermarkt appearance club is not represented in club_mapping",
        )
    )

    candidates = team_pairs.loc[team_pairs["birth_year"].notna()].merge(
        fbref.loc[fbref["Born"].notna()],
        left_on=["squad", "league", "birth_year"],
        right_on=["Squad", "league", "Born"],
        how="inner",
        suffixes=("_tm", "_fbref"),
    )
    manual_accept = _name_pair_set(nominal_manual_accept)
    manual_reject = _name_pair_set(nominal_manual_reject)
    candidate_results = [
        _candidate_method(
            row["name"],
            row["Player"],
            row["tm_name_norm"],
            row["fbref_name_norm"],
            manual_accept,
            manual_reject,
            fuzzy_threshold,
        )
        for _, row in candidates.iterrows()
    ]
    if not candidates.empty:
        candidates["match_method"] = [result[0] for result in candidate_results]
        candidates["match_score"] = [result[1] for result in candidate_results]
        all_candidate_pairs = candidates.copy()
        candidates = candidates.loc[candidates["match_method"].notna()].copy()
    else:
        all_candidate_pairs = candidates.copy()

    method_rank = {"exact": 0, "fuzzy": 1, "nominal": 2}
    accepted_records: list[pd.Series] = []
    review_records: list[dict[str, object]] = []
    for pair in team_pairs.itertuples(index=False):
        pair_candidates = candidates.loc[
            candidates["player_id"].eq(pair.player_id)
            & candidates["squad"].eq(pair.squad)
        ].copy()
        if pair_candidates.empty:
            possible = all_candidate_pairs.loc[
                all_candidate_pairs["player_id"].eq(pair.player_id)
                & all_candidate_pairs["squad"].eq(pair.squad)
            ].copy()
            if not possible.empty:
                possible = possible.sort_values(
                    "match_score", ascending=False, kind="stable"
                ).head(3)
            if possible.empty:
                review_records.append(
                    {
                        "player_id": pair.player_id,
                        "tm_name": pair.name,
                        "birth_year": pair.birth_year,
                        "tm_club_id": pair.player_club_id,
                        "tm_club": pair.stint_club,
                        "league": pair.league,
                        "squad": pair.squad,
                        "status": "unmatched",
                        "review_reason": "No FBref row with the same birth year and mapped club",
                    }
                )
            else:
                for candidate in possible.itertuples(index=False):
                    review_records.append(
                        {
                            "player_id": pair.player_id,
                            "tm_name": pair.name,
                            "birth_year": pair.birth_year,
                            "tm_club_id": pair.player_club_id,
                            "tm_club": pair.stint_club,
                            "league": pair.league,
                            "squad": pair.squad,
                            "fbref_row_index": candidate.fbref_row_index,
                            "fbref_player": candidate.Player,
                            "match_score": candidate.match_score,
                            "status": "unmatched",
                            "review_reason": "Nearest same-birth-year candidates shown; no candidate met automatic name rules",
                        }
                    )
            continue

        pair_candidates["_method_rank"] = pair_candidates["match_method"].map(method_rank)
        best_rank = pair_candidates["_method_rank"].min()
        best = pair_candidates.loc[pair_candidates["_method_rank"].eq(best_rank)].copy()
        best = best.sort_values("match_score", ascending=False, kind="stable")
        scores = best["match_score"].fillna(0).tolist()
        tied = (
            len(best) > 1
            and (
                best_rank != method_rank["fuzzy"]
                or has_near_tie(scores, fuzzy_ambiguity_margin)
            )
        )
        if tied:
            for candidate in best.itertuples(index=False):
                review_records.append(
                    {
                        "player_id": pair.player_id,
                        "tm_name": pair.name,
                        "birth_year": pair.birth_year,
                        "tm_club_id": pair.player_club_id,
                        "tm_club": pair.stint_club,
                        "league": pair.league,
                        "squad": pair.squad,
                        "fbref_row_index": candidate.fbref_row_index,
                        "fbref_player": candidate.Player,
                        "match_method": candidate.match_method,
                        "match_score": candidate.match_score,
                        "status": "ambiguous",
                        "review_reason": "Multiple equally-ranked candidates for the same player and club",
                    }
                )
            continue
        accepted_records.append(best.iloc[0])

    if accepted_records:
        accepted = pd.DataFrame(accepted_records).reset_index(drop=True)
        source_conflicts = accepted["fbref_row_index"].duplicated(keep=False)
        conflicting_ids = set(accepted.loc[source_conflicts, "fbref_row_index"])
        for row in accepted.loc[source_conflicts].itertuples(index=False):
            review_records.append(
                {
                    "player_id": row.player_id,
                    "tm_name": row.name,
                    "birth_year": row.birth_year,
                    "tm_club_id": row.player_club_id,
                    "tm_club": row.stint_club,
                    "league": row.league,
                    "squad": row.squad,
                    "fbref_row_index": row.fbref_row_index,
                    "fbref_player": row.Player,
                    "match_method": row.match_method,
                    "match_score": row.match_score,
                    "status": "ambiguous",
                    "review_reason": "FBref source row is claimed by multiple Transfermarkt players",
                }
            )
        accepted = accepted.loc[~accepted["fbref_row_index"].isin(conflicting_ids)].copy()
        accepted["stint_is_transfer"] = accepted["squad"].ne(accepted["current_squad"])
        accepted["review_mode"] = accepted["match_method"].map(
            {"exact": "automatic_rule", "fuzzy": "automatic_rule", "nominal": "simulated_rule_review"}
        )
        accepted["review_evidence"] = accepted["match_method"].map(
            {
                "exact": "same normalized name, birth year, mapped club, and in-season appearance",
                "fuzzy": "unique fuzzy name match, same birth year, mapped club, and in-season appearance",
                "nominal": "strict nominal rule, mutual uniqueness, same birth year, mapped club, and in-season appearance; simulated, not human-verified",
            }
        )
        accepted = accepted.rename(
            columns={
                "Player": "fbref_player",
                "Born": "fbref_birth_year",
                "Pos": "position",
                "Min": "minutes",
                "90s": "nineties",
            }
        )
        stat_renames = {source: f"{target}_total" for source, target in FBREF_TOTALS.items()}
        accepted = accepted.rename(columns=stat_renames)
        keep_columns = [
            "player_id",
            "name",
            "birth_year",
            "player_club_id",
            "stint_club",
            "league",
            "squad",
            "current_squad",
            "stint_is_transfer",
            "fbref_row_index",
            "fbref_player",
            "fbref_birth_year",
            "position",
            "minutes",
            "nineties",
            *[f"{target}_total" for target in FBREF_TOTALS.values()],
            "match_method",
            "match_score",
            "review_mode",
            "review_evidence",
        ]
        stints = accepted[keep_columns].sort_values(
            ["player_id", "league", "squad", "fbref_row_index"], kind="stable"
        ).reset_index(drop=True)
    else:
        stints = pd.DataFrame(
            columns=[
                "player_id",
                "name",
                "birth_year",
                "player_club_id",
                "stint_club",
                "league",
                "squad",
                "current_squad",
                "stint_is_transfer",
                "fbref_row_index",
                "fbref_player",
                "fbref_birth_year",
                "position",
                "minutes",
                "nineties",
                *[f"{target}_total" for target in FBREF_TOTALS.values()],
                "match_method",
                "match_score",
                "review_mode",
                "review_evidence",
            ]
        )

    review = pd.DataFrame(review_records)
    if not unmapped_appearances.empty:
        review = pd.concat([review, unmapped_appearances], ignore_index=True, sort=False)
    review_columns = [
        "player_id",
        "tm_name",
        "birth_year",
        "tm_club_id",
        "tm_club",
        "league",
        "squad",
        "fbref_row_index",
        "fbref_player",
        "match_method",
        "match_score",
        "status",
        "review_reason",
    ]
    review = review.reindex(columns=review_columns)
    if not review.empty:
        review = review.sort_values(
            ["status", "league", "squad", "player_id"], na_position="last", kind="stable"
        ).reset_index(drop=True)
    return stints, review


def aggregate_player_seasons(
    stints: pd.DataFrame,
    minimum_minutes: int = 450,
    season_year: int = 2024,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    if minimum_minutes < 0:
        raise ValueError("minimum_minutes must be non-negative")
    required = {
        "player_id",
        "league",
        "squad",
        "fbref_row_index",
        "position",
        "minutes",
        "nineties",
        "match_method",
        *[f"{target}_total" for target in FBREF_TOTALS.values()],
    }
    _require_columns(stints, required, "stints")
    if stints.duplicated(["player_id", "fbref_row_index"]).any():
        raise ValueError("A FBref source row may be assigned only once per player")
    if stints.empty:
        empty = pd.DataFrame(
            columns=[
                "player_id",
                "season",
                "minutes",
                "nineties",
                *FBREF_TOTALS.values(),
                *PER_90_COLUMNS.values(),
                "stint_count",
                "squads",
                "leagues",
                "positions",
                "is_goalkeeper",
                "has_goalkeeper_stint",
                "exposure_eligible",
            ]
        )
        return empty, empty.copy()

    numeric_columns = [
        "minutes",
        "nineties",
        *[f"{target}_total" for target in FBREF_TOTALS.values()],
    ]
    prepared = stints.copy()
    for column in numeric_columns:
        prepared[column] = pd.to_numeric(prepared[column], errors="coerce")

    records: list[dict[str, object]] = []
    for player_id, group in prepared.groupby("player_id", sort=True, dropna=False):
        record: dict[str, object] = {
            "player_id": player_id,
            "season": f"{season_year}-{str(season_year + 1)[-2:]}",
            "minutes": group["minutes"].sum(min_count=len(group)),
            "nineties": group["nineties"].sum(min_count=len(group)),
            "stint_count": int(group["fbref_row_index"].nunique()),
            "squads": "; ".join(sorted(group["squad"].dropna().astype(str).unique())),
            "leagues": "; ".join(sorted(group["league"].dropna().astype(str).unique())),
            "positions": "; ".join(sorted(group["position"].dropna().astype(str).unique())),
            "is_goalkeeper": bool(group["position"].eq("GK").all()),
            "has_goalkeeper_stint": bool(group["position"].eq("GK").any()),
            "match_methods": "; ".join(sorted(group["match_method"].dropna().astype(str).unique())),
            "simulated_review_stints": int(group["review_mode"].eq("simulated_rule_review").sum())
            if "review_mode" in group
            else 0,
        }
        for source, target in FBREF_TOTALS.items():
            total_column = f"{target}_total"
            record[target] = group[total_column].sum(min_count=len(group))
        denominator = record["nineties"]
        for total_name, rate_name in PER_90_COLUMNS.items():
            total = record[total_name]
            record[rate_name] = (
                total / denominator
                if pd.notna(total) and pd.notna(denominator) and denominator > 0
                else pd.NA
            )
        record["exposure_eligible"] = (
            pd.notna(record["minutes"]) and record["minutes"] >= minimum_minutes
        )
        records.append(record)

    player_seasons = pd.DataFrame.from_records(records).sort_values(
        "player_id", kind="stable"
    ).reset_index(drop=True)
    eligible = player_seasons.loc[player_seasons["exposure_eligible"]].copy()
    return player_seasons, eligible


def build_player_season_outputs(
    transfermarkt_asof: pd.DataFrame,
    fbref_rows: pd.DataFrame,
    appearances: pd.DataFrame,
    games: pd.DataFrame,
    club_mapping: pd.DataFrame,
    market_value_observations: pd.DataFrame,
    competition_to_league: Mapping[str, str],
    competition_codes: Iterable[str],
    season_year: int,
    minimum_minutes: int,
    output_dir: str | Path,
    fbref_source_sha256: str,
    fuzzy_threshold: int = 90,
    fuzzy_ambiguity_margin: float = 3,
    nominal_manual_accept: Iterable[tuple[object, object]] = (),
    nominal_manual_reject: Iterable[tuple[object, object]] = (),
) -> dict[str, object]:
    if len(fbref_source_sha256) != 64 or any(
        character not in "0123456789abcdef" for character in fbref_source_sha256
    ):
        raise ValueError("fbref_source_sha256 must be a lowercase SHA-256 hex digest")
    _require_columns(
        transfermarkt_asof,
        {"player_id", "name", "club", "league"},
        "transfermarkt_asof",
    )
    birth_column = next(
        (column for column in ("birth_date", "date_of_birth") if column in transfermarkt_asof),
        None,
    )
    club_id_column = next(
        (column for column in ("current_club_id", "club_id") if column in transfermarkt_asof),
        None,
    )
    if birth_column is None or club_id_column is None:
        raise ValueError("transfermarkt_asof must contain a birth-date and a club-id column")

    tm_players = transfermarkt_asof[
        ["player_id", "name", birth_column, club_id_column, "league"]
    ].copy()
    tm_players["birth_year"] = (
        pd.to_datetime(tm_players[birth_column], errors="coerce").dt.year.astype("Int64")
    )
    tm_players = tm_players.rename(columns={club_id_column: "club_id"})[
        ["player_id", "name", "birth_year", "club_id", "league"]
    ]

    stints, review = resolve_season_stints(
        tm_players=tm_players,
        fbref_rows=fbref_rows,
        appearances=appearances,
        games=games,
        club_mapping=club_mapping,
        competition_to_league=competition_to_league,
        competition_codes=competition_codes,
        season_year=season_year,
        fuzzy_threshold=fuzzy_threshold,
        fuzzy_ambiguity_margin=fuzzy_ambiguity_margin,
        nominal_manual_accept=nominal_manual_accept,
        nominal_manual_reject=nominal_manual_reject,
    )
    player_seasons, eligible = aggregate_player_seasons(
        stints,
        minimum_minutes=minimum_minutes,
        season_year=season_year,
    )

    current_profile = transfermarkt_asof[
        ["player_id", "name", "club", "league"]
    ].rename(columns={"club": "current_club", "league": "current_league"})
    current_profile["player_id"] = _integer_identifiers(
        current_profile["player_id"], "transfermarkt_asof.player_id"
    )
    value_columns = {
        "player_id",
        "market_value_eur",
        "valuation_date",
        "valuation_age_days",
        "source_sha256",
    }
    _require_columns(market_value_observations, value_columns, "market_value_observations")
    market_value_context = market_value_observations[
        [
            "player_id",
            "market_value_eur",
            "valuation_date",
            "valuation_age_days",
            "source_sha256",
        ]
    ].rename(columns={"source_sha256": "market_value_source_sha256"})
    market_value_context["player_id"] = _integer_identifiers(
        market_value_context["player_id"], "market_value_observations.player_id"
    )
    player_seasons = player_seasons.merge(
        current_profile, on="player_id", how="left", validate="one_to_one"
    ).merge(market_value_context, on="player_id", how="left", validate="one_to_one")
    player_seasons["fbref_source_sha256"] = fbref_source_sha256
    eligible = player_seasons.loc[player_seasons["exposure_eligible"]].copy()
    stints["fbref_source_sha256"] = fbref_source_sha256
    review["fbref_source_sha256"] = fbref_source_sha256

    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)
    frames = {
        "player_season_stints.csv": stints,
        "players_season_2024_25.csv": player_seasons,
        "player_season_review.csv": review,
    }
    manifest_outputs = []
    for filename, frame in frames.items():
        path = output_path / filename
        frame.to_csv(path, index=False, encoding="utf-8")
        manifest_outputs.append(
            {
                "file": path.name,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "data_rows": len(frame),
            }
        )
    return {
        "stints": stints,
        "review": review,
        "player_seasons": player_seasons,
        "eligible_player_seasons": eligible,
        "manifest_outputs": manifest_outputs,
    }
