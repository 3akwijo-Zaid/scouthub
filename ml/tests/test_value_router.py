import math

from fastapi.testclient import TestClient

from src import value_router
from src.main import app
from src.value_model import CATEGORICAL_FEATURES, MODEL_VERSION, NUMERIC_FEATURES, STAT_FIELDS, ValueModel

client = TestClient(app)


def _artifact():
    return {
        "model_version": MODEL_VERSION,
        "intercept": math.log(10_000_000),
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


def _player(player_id=42, **overrides):
    player = {
        "player_id": player_id,
        "age": 27,
        "position": "Defender",
        "sub_position": "Right-Back",
        "foot": "right",
        "height_cm": 181,
        "league": "L1",
        "club_id": 1,
        "contract_expiration": "2026-06-30",
        "minutes": 2740,
        "goals_p90": 0.16,
        "assists_p90": 0.20,
        "xg_p90": 0.12,
        "prog_passes_p90": 5.8,
        "prog_carries_p90": 4.1,
        "tackles_p90": 0.0,
        "interceptions_p90": 0.0,
        "dribbles_p90": 0.0,
    }
    player.update(overrides)
    return player


def _use_model(model):
    app.dependency_overrides[value_router.get_value_model] = lambda: model


def teardown_function():
    app.dependency_overrides.clear()
    value_router._cached_model.cache_clear()


def test_predict_returns_predictions_and_omits_incomplete_players():
    _use_model(ValueModel(_artifact()))

    response = client.post(
        "/value/predict",
        json={
            "players": [
                _player(42, market_value_eur=60_000_000),
                _player(43, minutes=None),
                _player(44, xg_p90=None),
            ]
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "predictions": [
            {"player_id": 42, "fair_value": 10_000_000.0, "model_version": "value-v1"}
        ]
    }


def test_predict_omits_non_finite_and_negative_model_outputs():
    class BadModel:
        version = "bad-model"

        def predict_one(self, features, as_of):
            return {
                1: float("nan"),
                2: float("inf"),
                3: -5.0,
                4: 25_000_000.0,
            }.get(features["player_id"])

    _use_model(BadModel())

    response = client.post(
        "/value/predict",
        json={"players": [_player(1), _player(2), _player(3), _player(4)]},
    )

    assert response.status_code == 200
    assert response.json()["predictions"] == [
        {"player_id": 4, "fair_value": 25_000_000.0, "model_version": "bad-model"}
    ]


def test_predict_validates_batch_and_feature_bounds():
    _use_model(ValueModel(_artifact()))

    assert client.post("/value/predict", json={}).status_code == 422
    assert client.post("/value/predict", json={"players": []}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(i) for i in range(101)]}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(age=61)]}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(age=-1)]}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(minutes=-10)]}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(prog_passes_p90=-0.1)]}).status_code == 422
    assert client.post("/value/predict", json={"players": [_player(contract_expiration="bad-date")]}).status_code == 422


def test_predict_returns_503_when_model_artifact_is_unavailable(monkeypatch, tmp_path):
    missing = tmp_path / "missing-value-v1.json"
    monkeypatch.setattr(value_router, "default_model_path", lambda: missing)

    response = client.post("/value/predict", json={"players": [_player()]})

    assert response.status_code == 503
    assert response.json()["detail"] == "Modèle de valorisation indisponible."


def test_predict_with_packaged_artifact_returns_a_real_valuation():
    response = client.post("/value/predict", json={"players": [_player()]})

    assert response.status_code == 200
    predictions = response.json()["predictions"]
    assert len(predictions) == 1
    prediction = predictions[0]
    assert prediction["player_id"] == 42
    assert prediction["model_version"] == MODEL_VERSION
    assert math.isfinite(prediction["fair_value"])
    assert prediction["fair_value"] > 0
