from __future__ import annotations

import re
from pathlib import Path
from typing import Mapping

import pandas as pd


PLAYER_COLUMNS = [
    "id",
    "fbref_id",
    "name",
    "birth_date",
    "position",
    "sub_position",
    "foot",
    "height_cm",
    "nationality",
    "country_of_birth",
    "club_id",
    "league",
    "contract_expiration",
    "market_value_eur",
    "minutes",
    "goals_p90",
    "assists_p90",
    "xg_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "tackles_p90",
    "interceptions_p90",
    "dribbles_p90",
]
CLUB_COLUMNS = ["id", "name", "league", "country"]
FBREF_MATCH_COLUMNS = [
    "player_id",
    "fbref_row_index",
    "source_sha256",
    "fbref_player",
    "fbref_squad",
    "fbref_birth_year",
    "match_status",
    "match_score",
    "is_goalkeeper",
    "minutes",
    "goals_p90",
    "assists_p90",
    "xg_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "tackles_p90",
    "interceptions_p90",
    "dribbles_p90",
]
PER90_COLUMNS = [
    "goals_p90",
    "assists_p90",
    "xg_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "tackles_p90",
    "interceptions_p90",
    "dribbles_p90",
]
MATCH_STATUSES = {"exact", "fuzzy", "nominal", "autre_club"}
TRUSTED_STATUSES = {"exact", "fuzzy"}
EXPORT_FILENAMES = {
    "players": "players.csv",
    "clubs": "clubs.csv",
    "player_fbref_matches": "player_fbref_matches.csv",
}


def build_preparation_exports(
    players_clean: pd.DataFrame,
    players_audit: pd.DataFrame,
    source_clubs: pd.DataFrame,
    source_competitions: pd.DataFrame,
    source_sha256: str,
) -> dict[str, pd.DataFrame]:
    if not re.fullmatch(r"[0-9a-f]{64}", source_sha256):
        raise ValueError("source_sha256 must be a lowercase SHA-256 hex digest")

    required_player_columns = {
        "player_id", "name", "birth_date", "position", "sub_position", "foot",
        "height", "nationality", "country_of_birth", "club_id", "club", "league",
        "contract_expiration", "market_value_eur", "minutes", "fbref_id", *PER90_COLUMNS,
    }
    missing_player_columns = required_player_columns.difference(players_clean.columns)
    if missing_player_columns:
        raise ValueError(f"players_clean is missing columns: {sorted(missing_player_columns)}")

    required_audit_columns = {
        "player_id", "_fbref_source_row_index", "match_status", "match_score", "Player FBref",
        "Squad FBref", "Born", "is_goalkeeper", "minutes", *PER90_COLUMNS,
    }
    missing_audit_columns = required_audit_columns.difference(players_audit.columns)
    if missing_audit_columns:
        raise ValueError(f"players_audit is missing columns: {sorted(missing_audit_columns)}")

    player_export = players_clean.rename(
        columns={"player_id": "id", "height": "height_cm"}
    ).drop(columns=["age", "club"], errors="ignore")
    player_export = player_export[PLAYER_COLUMNS].copy()
    status_by_player = players_audit.set_index("player_id")["match_status"]
    player_export["_match_status"] = player_export["id"].map(status_by_player)
    if player_export["_match_status"].isna().any():
        raise ValueError("Every exported player must have a matching audit row")
    unreviewed_match = ~player_export["_match_status"].isin(TRUSTED_STATUSES)
    player_export.loc[unreviewed_match, ["minutes", *PER90_COLUMNS]] = pd.NA
    player_export = player_export.drop(columns="_match_status")

    missing_club_columns = {"club_id", "name", "domestic_competition_id"}.difference(
        source_clubs.columns
    )
    if missing_club_columns:
        raise ValueError(f"source clubs are missing columns: {sorted(missing_club_columns)}")
    missing_competition_columns = {"competition_id", "country_name"}.difference(
        source_competitions.columns
    )
    if missing_competition_columns:
        raise ValueError(
            f"source competitions are missing columns: {sorted(missing_competition_columns)}"
        )

    club_lookup = source_clubs[
        ["club_id", "name", "domestic_competition_id"]
    ].drop_duplicates()
    if club_lookup["club_id"].duplicated().any():
        raise ValueError("Source clubs contain conflicting rows for a club_id")
    competition_lookup = source_competitions[
        ["competition_id", "country_name"]
    ].drop_duplicates()
    if competition_lookup["competition_id"].duplicated().any():
        raise ValueError("Source competitions contain conflicting competition_id rows")
    club_lookup = club_lookup.merge(
        competition_lookup,
        left_on="domestic_competition_id",
        right_on="competition_id",
        how="left",
        validate="many_to_one",
    )
    player_clubs = players_clean[["club_id", "club", "league"]].drop_duplicates()
    player_clubs = player_clubs.merge(
        club_lookup[["club_id", "name", "domestic_competition_id", "country_name"]],
        on="club_id",
        how="left",
        validate="many_to_one",
    )
    if player_clubs[["name", "domestic_competition_id"]].isna().any().any():
        raise ValueError("Every player club must exist in the source club export")
    if player_clubs["country_name"].isna().any():
        raise ValueError("Every exported club must map to a source country")
    if not player_clubs["club"].eq(player_clubs["name"]).all():
        raise ValueError("Transfermarkt club names disagree between player and club sources")
    if not player_clubs["league"].eq(player_clubs["domestic_competition_id"]).all():
        raise ValueError("Player league disagrees with the source club competition")
    clubs_export = player_clubs[
        ["club_id", "name", "domestic_competition_id", "country_name"]
    ].drop_duplicates()
    clubs_export = clubs_export.rename(
        columns={
            "club_id": "id",
            "domestic_competition_id": "league",
            "country_name": "country",
        }
    )[CLUB_COLUMNS]

    audit_export = players_audit[
        [
            "player_id", "_fbref_source_row_index", "Player FBref", "Squad FBref", "Born",
            "match_status", "match_score", "is_goalkeeper", "minutes", *PER90_COLUMNS,
        ]
    ].copy()
    audit_export["source_sha256"] = source_sha256
    audit_export = audit_export.rename(
        columns={
            "_fbref_source_row_index": "fbref_row_index",
            "Player FBref": "fbref_player",
            "Squad FBref": "fbref_squad",
            "Born": "fbref_birth_year",
        }
    )[FBREF_MATCH_COLUMNS]

    exports = {
        "players": player_export,
        "clubs": clubs_export,
        "player_fbref_matches": audit_export,
    }
    validate_preparation_exports(exports)
    return exports


def validate_preparation_exports(exports: Mapping[str, pd.DataFrame]) -> None:
    if set(exports) != set(EXPORT_FILENAMES):
        raise ValueError(f"Exports must be exactly {sorted(EXPORT_FILENAMES)}")
    expected_columns = {
        "players": PLAYER_COLUMNS,
        "clubs": CLUB_COLUMNS,
        "player_fbref_matches": FBREF_MATCH_COLUMNS,
    }
    for name, columns in expected_columns.items():
        if list(exports[name].columns) != columns:
            raise ValueError(f"{name} columns do not match the database export contract")

    players = exports["players"]
    clubs = exports["clubs"]
    matches = exports["player_fbref_matches"]
    if players.empty or clubs.empty or matches.empty:
        raise ValueError("Database exports must not be empty")
    if players["id"].isna().any() or players["id"].duplicated().any():
        raise ValueError("Player IDs must be present and unique")
    if players["name"].isna().any() or players["club_id"].isna().any():
        raise ValueError("Player names and club IDs are required")
    if players["fbref_id"].notna().any():
        raise ValueError("FBref does not provide official IDs; do not populate fbref_id")
    if clubs["id"].isna().any() or clubs["id"].duplicated().any():
        raise ValueError("Club IDs must be present and unique")
    if clubs[["name", "league", "country"]].isna().any().any():
        raise ValueError("Club name, league, and country are required")
    if not set(players["club_id"]).issubset(set(clubs["id"])):
        raise ValueError("Every player club_id must exist in the club export")
    if matches["player_id"].isna().any() or matches["player_id"].duplicated().any():
        raise ValueError("FBref audit rows must have unique player IDs")
    if set(matches["player_id"]) != set(players["id"]):
        raise ValueError("Every exported player must have exactly one FBref audit row")
    if matches["fbref_row_index"].isna().any() or matches["fbref_row_index"].duplicated().any():
        raise ValueError("FBref row indices must be present and unique")
    if matches["fbref_birth_year"].isna().any():
        raise ValueError("Matched FBref rows must have a birth year")
    if not matches["match_status"].isin(MATCH_STATUSES).all():
        raise ValueError("FBref audit rows contain an unsupported match status")
    if not matches["source_sha256"].map(
        lambda value: isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None
    ).all():
        raise ValueError("Every FBref audit row must carry a valid source SHA-256")


def write_preparation_exports(
    exports: Mapping[str, pd.DataFrame],
    output_dir: Path,
) -> dict[str, Path]:
    validate_preparation_exports(exports)
    output_dir.mkdir(parents=True, exist_ok=True)
    written: dict[str, Path] = {}
    for name, filename in EXPORT_FILENAMES.items():
        path = output_dir / filename
        temporary_path = path.with_suffix(path.suffix + ".tmp")
        exports[name].to_csv(temporary_path, index=False, encoding="utf-8", lineterminator="\n")
        temporary_path.replace(path)
        written[name] = path
    return written


def read_preparation_exports(input_dir: Path) -> dict[str, pd.DataFrame]:
    exports = {
        name: pd.read_csv(input_dir / filename)
        for name, filename in EXPORT_FILENAMES.items()
    }
    validate_preparation_exports(exports)
    return exports
