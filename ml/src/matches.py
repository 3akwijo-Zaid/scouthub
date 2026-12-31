"""Matches of the season: the calendar, the results, and who scored or was booked.

* the calendar (``data/season/calendar_2026_27.csv``) comes from openfootball, public domain. Kick-off times are in UTC;
  leagues set them a few weeks ahead, so a far match only has a day;
* results, goals and cards come from PitchAPI, match by match, once the match is over.

Pure functions here; database and network access live in ``scripts/update_matches.py``.
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path

import pandas as pd

from src.season import _shots, club_named

CARDS = {"yellowcard": "YELLOW", "redcard": "RED"}


def read_calendar(csv: Path) -> list[dict]:
    """One row per match: season, league, matchday, day, kickoff (None when not set yet), home_id, away_id."""
    table = pd.read_csv(csv, dtype={"kickoff": "string"})
    return [row | {"kickoff": None if pd.isna(row["kickoff"]) else row["kickoff"]} for row in table.to_dict("records")]


def clubs_of(match: dict, known: dict[int, str]) -> dict[str, int]:
    """PitchAPI team id -> club_id for the two teams of ``match``. Empty when one of them is unknown."""
    ids = {match[side]["id"]: club_named(match[side]["name"], known) for side in ("home_team", "away_team")}
    return {} if None in ids.values() else ids


def find(calendar: list[dict], clubs: dict[str, int], today: str) -> dict | None:
    """The match these two clubs played: the first of their two meetings that is not in the future and has no result yet.

    PitchAPI's list, once kept in the cache, says who played but not when nor where.
    """
    pair = set(clubs.values())
    played = [m for m in calendar if {m["home_id"], m["away_id"]} == pair and m["day"] <= today and "home_goals" not in m]
    return min(played, key=lambda m: m["day"], default=None)


def score(shots: dict | list, clubs: dict[str, int], home_id: int) -> tuple[int, int]:
    """Goals of the home side, then of the away side. An own goal counts for the other team."""
    goals = Counter()
    for shot in _shots(shots):
        if shot.get("event_type") == "Goal" and shot.get("team_id") in clubs:
            goals[(clubs[shot["team_id"]] == home_id) != bool(shot.get("is_own_goal"))] += 1
    return goals[True], goals[False]


def events(shots: dict | list, timeline: dict | list | None, clubs: dict[str, int], links: dict[str, int]) -> list[dict]:
    """Goals and cards of the players of the base. ``links``: PitchAPI player id -> player_id."""
    rows = []

    def add(kind: str, item: dict, ref: str) -> None:
        player = links.get((item.get("player") or {}).get("id"))
        club = clubs.get(item.get("team_id"))
        if player is not None and club is not None and item.get("minute") is not None:
            rows.append({"ref": ref, "kind": kind, "player_id": player, "club_id": club, "minute": int(item["minute"])})

    for shot in _shots(shots):
        if shot.get("event_type") == "Goal" and not shot.get("is_own_goal"):
            add("GOAL", shot, shot["id"])
    items = timeline.get("events") or [] if isinstance(timeline, dict) else timeline or []
    for item in items:
        if item.get("event_type") in CARDS:
            add(CARDS[item["event_type"]], item, f"{item['event_type']}-{(item.get('player') or {}).get('id')}-{item['minute']}")
    return rows
