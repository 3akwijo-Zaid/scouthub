import pandas as pd
import pytest

from scripts.load_preparation_to_postgres import _rows
from src.persistence import (
    CLUB_COLUMNS,
    FBREF_MATCH_COLUMNS,
    PLAYER_COLUMNS,
    build_preparation_exports,
    read_preparation_exports,
    validate_preparation_exports,
    write_preparation_exports,
)


def _sample_exports():
    players = pd.DataFrame(
        {
            "player_id": [1, 2],
            "name": ["Exact Player", "Nominal Player"],
            "birth_date": ["2000-01-01", "2001-02-02"],
            "age": [25, 24],
            "position": ["Midfield", "Forward"],
            "sub_position": ["Central Midfield", "Centre-Forward"],
            "foot": ["right", "left"],
            "height": [180, 175],
            "nationality": ["England", "England"],
            "country_of_birth": ["England", "England"],
            "club_id": [10, 11],
            "club": ["Club A", "Club B"],
            "league": ["GB1", "GB1"],
            "contract_expiration": ["2027-06-30", None],
            "market_value_eur": [1_000_000, 500_000],
            "minutes": [900, 600],
            "goals_p90": [0.1, 0.2],
            "assists_p90": [0.1, 0.2],
            "xg_p90": [0.1, 0.2],
            "prog_passes_p90": [2.0, 3.0],
            "prog_carries_p90": [1.0, 2.0],
            "tackles_p90": [1.0, 1.5],
            "interceptions_p90": [0.5, 0.6],
            "dribbles_p90": [0.2, 0.3],
            "fbref_id": [pd.NA, pd.NA],
        }
    )
    audit = pd.DataFrame(
        {
            "player_id": [1, 2],
            "_fbref_source_row_index": [40, 50],
            "match_status": ["exact", "nominal"],
            "match_score": [100.0, 68.0],
            "Player FBref": ["Exact Player", "Player"],
            "Squad FBref": ["Club A", "Club B"],
            "Born": [2000, 2001],
            "is_goalkeeper": [False, False],
            "minutes": [900, 600],
            "goals_p90": [0.1, 0.2],
            "assists_p90": [0.1, 0.2],
            "xg_p90": [0.1, 0.2],
            "prog_passes_p90": [2.0, 3.0],
            "prog_carries_p90": [1.0, 2.0],
            "tackles_p90": [1.0, 1.5],
            "interceptions_p90": [0.5, 0.6],
            "dribbles_p90": [0.2, 0.3],
        }
    )
    source_clubs = pd.DataFrame(
        {
            "club_id": [10, 11, 12],
            "name": ["Club A", "Club B", "Club C"],
            "domestic_competition_id": ["GB1", "GB1", "GB1"],
        }
    )
    source_competitions = pd.DataFrame(
        {"competition_id": ["GB1"], "country_name": ["England"]}
    )
    return build_preparation_exports(
        players,
        audit,
        source_clubs,
        source_competitions,
        source_sha256="a" * 64,
    )


def test_build_exports_maps_schema_and_withholds_unreviewed_fbref_stats():
    exports = _sample_exports()
    players = exports["players"].set_index("id")
    audit = exports["player_fbref_matches"].set_index("player_id")

    assert list(exports["players"].columns) == PLAYER_COLUMNS
    assert list(exports["clubs"].columns) == CLUB_COLUMNS
    assert list(exports["player_fbref_matches"].columns) == FBREF_MATCH_COLUMNS
    assert "age" not in exports["players"].columns
    assert "club" not in exports["players"].columns
    assert players.loc[1, "height_cm"] == 180
    assert players.loc[1, "minutes"] == 900
    assert pd.isna(players.loc[2, "minutes"])
    assert pd.isna(players.loc[2, "goals_p90"])
    assert audit.loc[2, "goals_p90"] == 0.2
    assert audit.loc[2, "fbref_row_index"] == 50
    assert audit.loc[2, "source_sha256"] == "a" * 64
    assert exports["clubs"]["country"].tolist() == ["England", "England"]
    assert set(exports["clubs"]["id"]) == {10, 11}
    assert players["fbref_id"].isna().all()


def test_export_round_trip_is_validated(tmp_path):
    exports = _sample_exports()

    written = write_preparation_exports(exports, tmp_path)
    loaded = read_preparation_exports(tmp_path)

    assert set(written) == {"players", "clubs", "player_fbref_matches"}
    assert loaded["players"].shape == (2, len(PLAYER_COLUMNS))
    assert loaded["player_fbref_matches"].shape == (2, len(FBREF_MATCH_COLUMNS))
    validate_preparation_exports(loaded)


def test_validation_rejects_duplicate_player_ids():
    exports = _sample_exports()
    exports["players"] = pd.concat(
        [exports["players"], exports["players"].iloc[[0]]], ignore_index=True
    )

    with pytest.raises(ValueError, match="present and unique"):
        validate_preparation_exports(exports)


def test_loader_converts_nullable_integer_columns_to_postgres_integers():
    frame = pd.DataFrame({"minutes": [900.0, float("nan")], "fbref_row_index": [4, 5]})

    assert _rows(frame) == [(900, 4), (None, 5)]


def test_build_exports_rejects_a_club_without_country_metadata():
    players = pd.DataFrame(
        {
            "player_id": [1],
            "name": ["Player"],
            "birth_date": ["2000-01-01"],
            "age": [25],
            "position": ["Midfield"],
            "sub_position": ["Central Midfield"],
            "foot": ["right"],
            "height": [180],
            "nationality": ["England"],
            "country_of_birth": ["England"],
            "club_id": [10],
            "club": ["Club A"],
            "league": ["GB1"],
            "contract_expiration": [None],
            "market_value_eur": [1_000_000],
            "minutes": [900],
            "goals_p90": [0.1],
            "assists_p90": [0.1],
            "xg_p90": [0.1],
            "prog_passes_p90": [2.0],
            "prog_carries_p90": [1.0],
            "tackles_p90": [1.0],
            "interceptions_p90": [0.5],
            "dribbles_p90": [0.2],
            "fbref_id": [pd.NA],
        }
    )
    audit = pd.DataFrame(
        {
            "player_id": [1],
            "_fbref_source_row_index": [40],
            "match_status": ["exact"],
            "match_score": [100.0],
            "Player FBref": ["Player"],
            "Squad FBref": ["Club A"],
            "Born": [2000],
            "is_goalkeeper": [False],
            "minutes": [900],
            "goals_p90": [0.1],
            "assists_p90": [0.1],
            "xg_p90": [0.1],
            "prog_passes_p90": [2.0],
            "prog_carries_p90": [1.0],
            "tackles_p90": [1.0],
            "interceptions_p90": [0.5],
            "dribbles_p90": [0.2],
        }
    )
    source_clubs = pd.DataFrame(
        {
            "club_id": [10],
            "name": ["Club A"],
            "domestic_competition_id": ["GB1"],
        }
    )
    source_competitions = pd.DataFrame(
        {"competition_id": ["GB1"], "country_name": [pd.NA]}
    )

    with pytest.raises(ValueError, match="source country"):
        build_preparation_exports(
            players,
            audit,
            source_clubs,
            source_competitions,
            source_sha256="a" * 64,
        )
