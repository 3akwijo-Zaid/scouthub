import math
from datetime import date

import pytest

from src.value_model import (
    CATEGORICAL_FEATURES,
    MODEL_VERSION,
    NUMERIC_FEATURES,
    STAT_FIELDS,
    ValueModel,
    ValueModelError,
    contract_features,
)


def make_artifact(**overrides):
    artifact = {
        "model_version": MODEL_VERSION,
        "intercept": math.log(1_000_000),
        "numeric": {
            "features": list(NUMERIC_FEATURES),
            "coefficients": [0.0] * len(NUMERIC_FEATURES),
            "medians": {feature: 0.0 for feature in NUMERIC_FEATURES},
            "means": {feature: 0.0 for feature in NUMERIC_FEATURES},
            "scales": {feature: 1.0 for feature in NUMERIC_FEATURES},
        },
        "categorical": {
            "features": list(CATEGORICAL_FEATURES),
            "categories": {feature: ["__missing__"] for feature in CATEGORICAL_FEATURES},
            "coefficients": {feature: [0.0] for feature in CATEGORICAL_FEATURES},
        },
    }
    artifact.update(overrides)
    return artifact


def complete_features(**overrides):
    features = {
        "player_id": 42,
        "age": 24,
        "position": "Defender",
        "sub_position": "Right-Back",
        "foot": "right",
        "height_cm": 181,
        "league": "L1",
        "club_id": 7,
        "contract_expiration": "2027-06-30",
        "minutes": 2200,
        **{field: 0.2 for field in STAT_FIELDS},
    }
    features.update(overrides)
    return features


def test_predict_one_applies_standardization_and_category_coefficients():
    artifact = make_artifact()
    artifact["numeric"]["coefficients"][NUMERIC_FEATURES.index("age")] = 1.0
    artifact["numeric"]["means"]["age"] = 20.0
    artifact["numeric"]["scales"]["age"] = 2.0
    artifact["numeric"]["medians"]["height_cm"] = 180.0
    artifact["numeric"]["coefficients"][NUMERIC_FEATURES.index("height_cm")] = 1.0
    artifact["numeric"]["means"]["height_cm"] = 180.0
    artifact["categorical"]["categories"]["position"] = ["Defender"]
    artifact["categorical"]["coefficients"]["position"] = [0.5]
    artifact["categorical"]["categories"]["club_id"] = ["7"]
    artifact["categorical"]["coefficients"]["club_id"] = [-0.25]

    model = ValueModel(artifact)
    prediction = model.predict_one(complete_features(age=24, height_cm=None), as_of=date(2026, 1, 1))

    expected = round(math.exp(math.log(1_000_000) + 2.0 + 0.0 + 0.5 - 0.25), 2)
    assert prediction == expected


def test_predict_one_omits_players_missing_required_stats_or_age():
    model = ValueModel(make_artifact())

    for missing_field in ("age", "minutes", *STAT_FIELDS):
        assert model.predict_one(complete_features(**{missing_field: None}), date(2026, 1, 1)) is None
        features = complete_features()
        del features[missing_field]
        assert model.predict_one(features, date(2026, 1, 1)) is None

    for invalid_field, invalid_value in (("age", -1), ("minutes", -5), ("xg_p90", -0.1)):
        assert model.predict_one(complete_features(**{invalid_field: invalid_value}), date(2026, 1, 1)) is None


def test_predict_one_handles_missing_contract_and_unknown_categories():
    model = ValueModel(make_artifact())
    base = model.predict_one(complete_features(), date(2026, 1, 1))
    assert base == 1_000_000.0
    assert model.predict_one(
        complete_features(contract_expiration=None, club_id=9999, position=None), date(2026, 1, 1)
    ) == base


def test_predict_one_rejects_overflowing_scores():
    artifact = make_artifact(intercept=10_000.0)
    model = ValueModel(artifact)
    assert model.predict_one(complete_features(), date(2026, 1, 1)) is None


def test_contract_features_clips_expired_contracts_and_tracks_missingness():
    as_of = date(2026, 1, 1)
    assert contract_features(None, as_of) == (0.0, 0.0)
    assert contract_features("not-a-date", as_of) == (0.0, 0.0)
    assert contract_features("2025-12-31", as_of) == (0.0, 1.0)
    assert contract_features("2026-01-11", as_of) == (10.0, 1.0)
    assert contract_features(date(2027, 1, 1), as_of) == (365.0, 1.0)


def test_invalid_artifacts_are_rejected():
    with pytest.raises(ValueModelError):
        ValueModel(make_artifact(model_version=""))
    with pytest.raises(ValueModelError):
        ValueModel.from_path("/tmp/definitely-missing-value-model.json")

    artifact = make_artifact()
    artifact["numeric"]["scales"]["age"] = 0.0
    with pytest.raises(ValueModelError):
        ValueModel(artifact)

    artifact = make_artifact()
    artifact["numeric"]["features"] = ["age"]
    with pytest.raises(ValueModelError):
        ValueModel(artifact)


def test_training_frame_never_uses_market_value_as_a_feature():
    import pandas as pd

    from scripts.train_value_model import build_training_frame

    row = {
        "birth_date": "2000-01-01",
        "height_cm": 181.0,
        "contract_expiration": "2027-01-01",
        "position": "Defender",
        "sub_position": "Right-Back",
        "foot": "right",
        "league": "L1",
        "club_id": 1.0,
        "minutes": 2200.0,
        "market_value_eur": 1_000_000.0,
        **{field: 0.2 for field in STAT_FIELDS},
    }
    incomplete = {**row, "xg_p90": None}
    frame, target = build_training_frame(pd.DataFrame([row, incomplete]), date(2026, 1, 1))

    assert len(frame) == 1
    assert list(frame.columns) == list(NUMERIC_FEATURES) + list(CATEGORICAL_FEATURES)
    assert "market_value_eur" not in frame.columns
    assert frame.loc[0, "age"] == 26.0
    assert frame.loc[0, "contract_days"] == 365.0
    assert target.tolist() == [math.log(1_000_000.0)]


def test_packaged_artifact_is_valid_and_scores_a_complete_player():
    model = ValueModel.from_path()
    assert model.version == MODEL_VERSION
    value = model.predict_one(complete_features(league="L1", club_id=1, position="Defender"), date(2026, 1, 1))
    assert value is not None
    assert math.isfinite(value)
    assert value > 0
