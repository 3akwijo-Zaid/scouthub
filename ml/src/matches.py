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
# Clubs of 2025-26 that left the five leagues before the base was made: their matches belong to the story of the others
GONE = {347: "FC Metz", 1132: "Burnley FC", 2036: "1.FC Heidenheim 1846", 2239: "US Cremonese", 2497: "Real Oviedo", 4172: "Pisa Sporting Club"}


def read_calendar(csv: Path) -> list[dict]:
    """One row per match: season, league, matchday, day, kickoff (None when not set yet), home_id, away_id.
    The calendar of a season that is over also has the scores."""
    table = pd.read_csv(csv, dtype={"kickoff": "string"} | dict.fromkeys(("home_goals", "away_goals", "home_half", "away_half"), "Int64"))
    return [{k: None if pd.isna(v) else v for k, v in row.items()} for row in table.to_dict("records")]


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


def find_past(calendar: list[dict], clubs: dict[str, int], shots: dict | list) -> dict | None:
    """The same for a season that is over: of the two meetings, the one with this score, then this score at half time.

    None when both ended alike: a match without a date is better than a wrong date.
    """
    pair = set(clubs.values())
    legs = [m for m in calendar if {m["home_id"], m["away_id"]} == pair]
    fits = [m for m in legs if score(shots, clubs, m["home_id"]) == (m["home_goals"], m["away_goals"])]
    if len(fits) > 1:
        fits = [m for m in fits if score(shots, clubs, m["home_id"], half=True) == (m["home_half"], m["away_half"])]
    return fits[0] if len(fits) == 1 else None


def score(shots: dict | list, clubs: dict[str, int], home_id: int, half: bool = False) -> tuple[int, int]:
    """Goals of the home side, then of the away side, at the end or at half time. An own goal counts for the other team."""
    goals = Counter()
    if half:
        shots = {"periods": [p for p in shots.get("periods") or [] if p.get("period") == "FirstHalf"]} if isinstance(shots, dict) else []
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


def lines(advanced: dict, shots: dict | list, clubs: dict[str, int], links: dict[str, int]) -> list[dict]:
    """What each player of the base did in the match: one row per player who came on."""
    rows = {}
    for item in advanced.get("players", []):
        player, club, minutes = links.get(item["player"]["id"]), clubs.get(item["team_id"]), item.get("minutes_played") or 0
        if player is not None and club is not None and minutes > 0:
            rows[item["player"]["id"]] = {"player_id": player, "club_id": club, "minutes": int(minutes), "goals": 0, "xg": 0.0,
                                          "assists": int((item.get("passing") or {}).get("assists") or 0)}
    for shot in _shots(shots):
        mine = rows.get((shot.get("player") or {}).get("id"))
        if mine is not None and not shot.get("is_own_goal"):
            mine["goals"] += shot.get("event_type") == "Goal"
            mine["xg"] += shot.get("expected_goals") or 0.0
    return list(rows.values())
