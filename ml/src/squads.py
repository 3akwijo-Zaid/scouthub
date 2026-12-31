"""Reads the squads of the season (``data/season/squads_2026_27.csv``)."""

from __future__ import annotations

import pandas as pd

# First position given by FotMob -> detailed role used in the base
ROLES = {
    "GK": "Goalkeeper", "CB": "Centre-Back", "LB": "Left-Back", "RB": "Right-Back", "LWB": "Left-Back", "RWB": "Right-Back",
    "DM": "Defensive Midfield", "CM": "Central Midfield", "AM": "Attacking Midfield", "LM": "Left Midfield", "RM": "Right Midfield",
    "LW": "Left Winger", "RW": "Right Winger", "ST": "Centre-Forward",
}


def read_squads(table: pd.DataFrame) -> list[dict]:
    """One row per player, None for what is unknown. A value of zero means the source has none."""
    missing = {"player_id", "fotmob_id", "shirt_number", "positions", "height_cm", "value_eur"} - set(table.columns)
    if missing:
        raise ValueError(f"Colonnes absentes : {sorted(missing)}")
    rows = []
    for row in table.to_dict("records"):
        number = {k: int(row[k]) if pd.notna(row[k]) and row[k] else None for k in ("shirt_number", "height_cm", "value_eur")}
        first = str(row["positions"]).split(" ")[0] if pd.notna(row["positions"]) else ""
        rows.append({"player_id": int(row["player_id"]), "fotmob_id": int(row["fotmob_id"]), "role": ROLES.get(first), **number})
    return rows
