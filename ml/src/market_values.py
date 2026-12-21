from __future__ import annotations

import re
from datetime import date

import pandas as pd


MARKET_VALUE_OBSERVATION_COLUMNS = [
    "player_id",
    "market_value_eur",
    "currency",
    "valuation_date",
    "valuation_age_days",
    "reference_date",
    "club_id",
    "club",
    "source_competition_id",
    "league",
    "source_sha256",
]


def build_market_value_observations(
    latest_valuations: pd.DataFrame,
    player_profiles: pd.DataFrame,
    reference_date: str | date | pd.Timestamp,
    max_age_days: int,
    source_sha256: str,
) -> pd.DataFrame:
    if max_age_days < 0:
        raise ValueError("max_age_days must be non-negative")
    if not re.fullmatch(r"[0-9a-f]{64}", source_sha256):
        raise ValueError("source_sha256 must be a lowercase SHA-256 hex digest")

    valuation_columns = {
        "player_id",
        "date",
        "market_value_in_eur",
        "current_club_id",
        "player_club_domestic_competition_id",
    }
    profile_columns = {"player_id", "club_id", "club", "league"}
    missing_valuation_columns = valuation_columns.difference(latest_valuations.columns)
    if missing_valuation_columns:
        raise ValueError(
            f"latest_valuations is missing columns: {sorted(missing_valuation_columns)}"
        )
    missing_profile_columns = profile_columns.difference(player_profiles.columns)
    if missing_profile_columns:
        raise ValueError(
            f"player_profiles is missing columns: {sorted(missing_profile_columns)}"
        )
    if latest_valuations["player_id"].isna().any() or latest_valuations["player_id"].duplicated().any():
        raise ValueError("Selected valuation player IDs must be present and unique")
    if player_profiles["player_id"].isna().any() or player_profiles["player_id"].duplicated().any():
        raise ValueError("Player profile IDs must be present and unique")

    reference = pd.Timestamp(reference_date).normalize()
    if pd.isna(reference):
        raise ValueError("reference_date must be a valid date")

    valuations = latest_valuations[
        [
            "player_id",
            "date",
            "market_value_in_eur",
            "current_club_id",
            "player_club_domestic_competition_id",
        ]
    ].copy()
    valuations["valuation_date"] = pd.to_datetime(
        valuations.pop("date"), errors="coerce"
    ).dt.normalize()
    if valuations["valuation_date"].isna().any():
        raise ValueError("Selected valuations must have valid dates")
    valuations["valuation_age_days"] = (reference - valuations["valuation_date"]).dt.days
    if valuations["valuation_age_days"].lt(0).any():
        raise ValueError("A selected valuation is later than reference_date")
    if valuations["valuation_age_days"].gt(max_age_days).any():
        raise ValueError("A selected valuation exceeds max_age_days")
    if valuations["market_value_in_eur"].isna().any():
        raise ValueError("Selected valuations must have a market value")

    observations = player_profiles[
        ["player_id", "club_id", "club", "league"]
    ].merge(valuations, on="player_id", how="left", validate="one_to_one", indicator=True)
    if not observations["_merge"].eq("both").all():
        raise ValueError("Every in-scope player must have a selected valuation")
    if not observations["club_id"].eq(observations["current_club_id"]).all():
        raise ValueError("Player club does not match the selected valuation club")

    observations["currency"] = "EUR"
    observations["reference_date"] = reference.strftime("%Y-%m-%d")
    observations["source_sha256"] = source_sha256
    observations = observations.rename(
        columns={
            "market_value_in_eur": "market_value_eur",
            "player_club_domestic_competition_id": "source_competition_id",
        }
    )
    observations["valuation_date"] = observations["valuation_date"].dt.strftime("%Y-%m-%d")
    return observations[MARKET_VALUE_OBSERVATION_COLUMNS].sort_values(
        "player_id", kind="stable"
    ).reset_index(drop=True)
