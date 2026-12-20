#!/usr/bin/env python
"""Idempotently load notebook exports into the shared ScoutHub PostgreSQL schema."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any

import pandas as pd


ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.persistence import (  # noqa: E402
    CLUB_COLUMNS,
    FBREF_MATCH_COLUMNS,
    PLAYER_COLUMNS,
    read_preparation_exports,
)


def _update_clause(columns: list[str], key: str) -> str:
    assignments = [f"{column} = EXCLUDED.{column}" for column in columns if column != key]
    assignments.append("updated_at = now()")
    return ",\n    ".join(assignments)


CLUB_UPSERT_SQL = """
INSERT INTO clubs (id, name, league, country)
VALUES %s
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    league = EXCLUDED.league,
    country = EXCLUDED.country
"""

PLAYER_UPSERT_SQL = f"""
INSERT INTO players ({", ".join(PLAYER_COLUMNS)})
VALUES %s
ON CONFLICT (id) DO UPDATE SET
    {_update_clause(PLAYER_COLUMNS, "id")}
"""

FBREF_MATCH_UPSERT_SQL = f"""
INSERT INTO player_fbref_matches ({", ".join(FBREF_MATCH_COLUMNS)})
VALUES %s
ON CONFLICT (player_id) DO UPDATE SET
    {_update_clause(FBREF_MATCH_COLUMNS, "player_id")}
"""

INTEGER_COLUMNS = {
    "id",
    "club_id",
    "height_cm",
    "market_value_eur",
    "minutes",
    "player_id",
    "fbref_row_index",
    "fbref_birth_year",
}


def _db_value(value: Any, column: str) -> Any:
    if pd.isna(value):
        return None
    if column in INTEGER_COLUMNS:
        integer = int(value)
        if integer != value:
            raise ValueError(f"{column} must contain whole numbers, got {value!r}")
        return integer
    if hasattr(value, "item"):
        return value.item()
    return value


def _rows(frame: pd.DataFrame) -> list[tuple[Any, ...]]:
    return [
        tuple(_db_value(value, column) for column, value in zip(frame.columns, row))
        for row in frame.itertuples(index=False, name=None)
    ]


def load_exports(connection: Any, exports: dict[str, pd.DataFrame]) -> dict[str, int]:
    from psycopg2.extras import execute_values

    frames = [
        ("clubs", exports["clubs"], CLUB_UPSERT_SQL),
        ("players", exports["players"], PLAYER_UPSERT_SQL),
        ("player_fbref_matches", exports["player_fbref_matches"], FBREF_MATCH_UPSERT_SQL),
    ]
    counts = {name: len(frame) for name, frame, _ in frames}
    with connection:
        with connection.cursor() as cursor:
            for _, frame, statement in frames:
                execute_values(cursor, statement, _rows(frame), page_size=500)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=ML_ROOT / "data" / "processed",
        help="Directory containing players.csv, clubs.csv, and player_fbref_matches.csv",
    )
    parser.add_argument(
        "--validate-only",
        action="store_true",
        help="Validate the exports without connecting to PostgreSQL",
    )
    args = parser.parse_args()

    exports = read_preparation_exports(args.input_dir)
    if args.validate_only:
        print(
            "Exports valid: "
            f"{len(exports['players']):,} players, "
            f"{len(exports['clubs']):,} clubs, "
            f"{len(exports['player_fbref_matches']):,} FBref links."
        )
        return 0

    dsn = os.getenv("POSTGRES_URL") or os.getenv("DATABASE_URL")
    if not dsn:
        parser.error("Set POSTGRES_URL or DATABASE_URL before loading data.")

    import psycopg2

    connection = psycopg2.connect(dsn)
    try:
        counts = load_exports(connection, exports)
    finally:
        connection.close()

    print(
        "PostgreSQL upsert complete: "
        f"{counts['clubs']:,} clubs, {counts['players']:,} players, "
        f"{counts['player_fbref_matches']:,} FBref links."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
