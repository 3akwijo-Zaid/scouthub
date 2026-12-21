import pandas as pd
import pytest

from src.market_values import (
    MARKET_VALUE_OBSERVATION_COLUMNS,
    build_market_value_observations,
)


def _sample_inputs():
    valuations = pd.DataFrame(
        {
            "player_id": [1, 2],
            "date": ["2025-06-01", "2024-07-01"],
            "market_value_in_eur": [1_000_000, 500_000],
            "current_club_id": [10, 11],
            "player_club_domestic_competition_id": ["GB1", pd.NA],
        }
    )
    profiles = pd.DataFrame(
        {
            "player_id": [1, 2],
            "club_id": [10, 11],
            "club": ["Club A", "Club B"],
            "league": ["GB1", "FR1"],
        }
    )
    return valuations, profiles


def test_observations_preserve_dates_age_and_missing_source_competition():
    valuations, profiles = _sample_inputs()

    observations = build_market_value_observations(
        valuations,
        profiles,
        reference_date="2025-06-30",
        max_age_days=365,
        source_sha256="a" * 64,
    )

    assert list(observations.columns) == MARKET_VALUE_OBSERVATION_COLUMNS
    assert observations["player_id"].tolist() == [1, 2]
    assert observations["valuation_date"].tolist() == ["2025-06-01", "2024-07-01"]
    assert observations["valuation_age_days"].tolist() == [29, 364]
    assert pd.isna(observations.loc[1, "source_competition_id"])
    assert observations["currency"].eq("EUR").all()
    assert observations["source_sha256"].eq("a" * 64).all()


@pytest.mark.parametrize(
    ("valuation_date", "max_age_days", "error"),
    [
        ("2025-07-01", 365, "later than reference_date"),
        ("2024-06-29", 365, "exceeds max_age_days"),
    ],
)
def test_observations_reject_future_or_stale_values(valuation_date, max_age_days, error):
    valuations, profiles = _sample_inputs()
    valuations.loc[0, "date"] = valuation_date

    with pytest.raises(ValueError, match=error):
        build_market_value_observations(
            valuations,
            profiles,
            reference_date="2025-06-30",
            max_age_days=max_age_days,
            source_sha256="a" * 64,
        )
