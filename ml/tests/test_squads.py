from pathlib import Path

import pandas as pd
import pytest

from src.squads import read_squads

CSV = Path(__file__).parents[1] / "data" / "season" / "squads_2026_27.csv"


def test_what_is_unknown_stays_empty():
    table = pd.DataFrame([{"player_id": 7, "fotmob_id": 1830575, "shirt_number": 46, "positions": "CB LB", "height_cm": None, "value_eur": 0}])

    assert read_squads(table) == [
        {"player_id": 7, "fotmob_id": 1830575, "role": "Centre-Back", "shirt_number": 46, "height_cm": None, "value_eur": None}]
    with pytest.raises(ValueError, match="fotmob_id"):
        read_squads(table.drop(columns="fotmob_id"))


def test_the_file_of_the_season_is_sound():
    rows = read_squads(pd.read_csv(CSV))

    assert len(rows) > 1900
    assert len({r["player_id"] for r in rows}) == len(rows) == len({r["fotmob_id"] for r in rows})
    assert all(r["height_cm"] is None or 155 <= r["height_cm"] <= 212 for r in rows)
    assert sum(r["role"] is None for r in rows) < 40
