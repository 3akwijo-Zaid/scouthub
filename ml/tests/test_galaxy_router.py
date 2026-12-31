import math

from fastapi.testclient import TestClient

from src import galaxy_router
from src.galaxy_model import FEATURE_COLUMNS, MODEL_VERSION, GalaxyModel
from src.main import app

client = TestClient(app)


def _artifact():
    return {
        "model_version": MODEL_VERSION,
        "method": "umap+hdbscan",
        "min_minutes": 450,
        "features": list(FEATURE_COLUMNS),
        "clusters": [
            {"id": 0, "size": 2, "dominant_position": "Attack", "top_features": ["goals_p90", "xg_p90"]},
        ],
        "players": [
            {"player_id": 42, "x": 1.25, "y": -0.5, "cluster": 0},
            {"player_id": 43, "x": -2.0, "y": 3.5, "cluster": 0},
            {"player_id": 44, "x": 0.0, "y": 0.0, "cluster": -1},
        ],
    }


def _use_model(model):
    app.dependency_overrides[galaxy_router.get_galaxy_model] = lambda: model


def teardown_function():
    app.dependency_overrides.clear()
    galaxy_router._cached_model.cache_clear()


def test_projection_returns_points_and_clusters():
    _use_model(GalaxyModel(_artifact()))

    response = client.get("/galaxy/projection")

    assert response.status_code == 200
    body = response.json()
    assert body["model_version"] == "galaxy-v1"
    assert body["method"] == "umap+hdbscan"
    assert body["min_minutes"] == 450
    assert body["features"] == list(FEATURE_COLUMNS)
    assert body["noise_count"] == 1
    assert body["clusters"] == [
        {"id": 0, "size": 2, "dominant_position": "Attack", "top_features": ["goals_p90", "xg_p90"]}
    ]
    assert body["players"][0] == {"player_id": 42, "x": 1.25, "y": -0.5, "cluster": 0}
    assert body["players"][2]["cluster"] == -1


def test_projection_returns_503_when_artifact_is_unavailable(monkeypatch, tmp_path):
    missing = tmp_path / "missing-galaxy-v1.json"
    monkeypatch.setattr(galaxy_router, "default_model_path", lambda: missing)

    response = client.get("/galaxy/projection")

    assert response.status_code == 503
    assert response.json()["detail"] == "Projection Galaxy indisponible."


def test_artifact_validation_rejects_duplicate_players_and_unknown_clusters():
    duplicate = _artifact()
    duplicate["players"][1]["player_id"] = 42
    try:
        GalaxyModel(duplicate)
    except Exception as error:
        assert "Joueur invalide" in str(error)
    else:
        raise AssertionError("duplicate player must be rejected")

    unknown_cluster = _artifact()
    unknown_cluster["players"][0]["cluster"] = 9
    try:
        GalaxyModel(unknown_cluster)
    except Exception as error:
        assert "Groupe inconnu" in str(error)
    else:
        raise AssertionError("unknown cluster must be rejected")

    wrong_features = _artifact()
    wrong_features["features"] = ["goals_p90"]
    try:
        GalaxyModel(wrong_features)
    except Exception as error:
        assert "variables" in str(error)
    else:
        raise AssertionError("feature mismatch must be rejected")


def test_packaged_artifact_returns_the_real_projection():
    response = client.get("/galaxy/projection")

    assert response.status_code == 200
    body = response.json()
    assert body["model_version"] == MODEL_VERSION
    assert body["min_minutes"] == 450
    assert body["features"] == list(FEATURE_COLUMNS)
    assert len(body["players"]) >= 1000  # half a season: fewer players have 450 minutes than after a full one
    assert len(body["clusters"]) >= 5
    assert body["noise_count"] > 0
    assert all(math.isfinite(point["x"]) and math.isfinite(point["y"]) for point in body["players"])
    assert len({point["player_id"] for point in body["players"]}) == len(body["players"])
