"""Current season: who plays where, how much, and what he produced.

Three sources feed ``player_seasons`` (totals per player and season):

* the FBref table of the season (identity, club, minutes, goals...), one CSV for the five leagues;
* PitchAPI (event data), which adds xG, progressive passes and carries, tackles and dribbles, and gives the
  whole of the season before;
* the 2024-25 profile the base was built on (``data/season/profile_2024_25.csv``).

Pure functions here; database and network access live in ``scripts/update_season.py``.
"""

from __future__ import annotations

import re
import unicodedata
import zlib
from collections import Counter
from collections.abc import Iterable

import pandas as pd
from rapidfuzz import fuzz

LEAGUES = {
    "Premier League": ("GB1", "Angleterre"),
    "La Liga": ("ES1", "Espagne"),
    "Serie A": ("IT1", "Italie"),
    "Bundesliga": ("L1", "Allemagne"),
    "Ligue 1": ("FR1", "France"),
}
LINES = {"FW": "Attack", "MF": "Midfield", "DF": "Defender", "GK": "Goalkeeper"}
TOTALS = {
    "MP": "matches",
    "Starts": "starts",
    "Min": "minutes",
    "Gls": "goals",
    "Ast": "assists",
    "Sh": "shots",
    "TklW": "tackles_won",
    "Int": "interceptions",
}

# FBref short name -> (Transfermarkt club_id, full name). Only the clubs whose name does not
# contain the FBref one, and the clubs that were not in the 2024-25 base.
CLUBS = {
    "Athletic Club": (621, "Athletic Bilbao"),
    "Barcelona": (131, "FC Barcelona"),
    "Brest": (3911, "Stade Brestois 29"),
    "Gladbach": (18, "Borussia Mönchengladbach"),
    "Manchester Utd": (985, "Manchester United"),
    "Milan": (5, "AC Milan"),
    "Paris SG": (583, "Paris Saint-Germain"),
    "Rennes": (273, "Stade Rennais FC"),
    "Coventry City": (990, "Coventry City"),
    "Dep. A Coruña": (897, "Deportivo de La Coruña"),
    "Elche": (1531, "Elche CF"),
    "Elversberg": (64, "SV Elversberg"),
    "Frosinone": (8970, "Frosinone Calcio"),
    "Hamburger SV": (41, "Hamburger SV"),
    "Hull City": (3008, "Hull City"),
    "Köln": (3, "1.FC Köln"),
    "Le Mans": (1164, "Le Mans FC"),
    "Leeds United": (399, "Leeds United"),
    "Levante": (3368, "Levante UD"),
    "Lorient": (1158, "FC Lorient"),
    "Málaga": (1084, "Málaga CF"),
    "Paderborn 07": (127, "SC Paderborn 07"),
    "Paris FC": (10004, "Paris FC"),
    "Racing Sant": (630, "Racing Santander"),
    "Sassuolo": (6574, "US Sassuolo"),
    "Schalke 04": (33, "FC Schalke 04"),
    "Sunderland": (289, "Sunderland AFC"),
    "Troyes": (1095, "ESTAC Troyes"),
}

# Letters that Unicode does not decompose into a plain letter and an accent
_LETTERS = str.maketrans(
    {"ø": "o", "Ø": "O", "ł": "l", "Ł": "L", "ı": "i", "ß": "ss", "đ": "d", "Đ": "D", "æ": "ae", "ð": "d", "Ð": "D", "þ": "th", "œ": "oe"}
)
_FIRST_FREE_ID = 9_000_000_000


def name_key(name: str) -> str:
    joined = re.sub(r"['’`]", "", name)  # N'Goumou and Ngoumou
    plain = unicodedata.normalize("NFKD", joined.translate(_LETTERS)).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z ]", " ", plain.lower())).strip()


def new_player_id(key: str, born: int) -> int:
    """Stable id for a player Transfermarkt's export does not have, out of the range of real ids."""
    return _FIRST_FREE_ID + zlib.crc32(f"{key}|{born}".encode())


def read_fbref(csv: str | pd.DataFrame) -> pd.DataFrame:
    """One row per player. A player who changed club mid-season keeps the club where he played most."""
    raw = csv if isinstance(csv, pd.DataFrame) else pd.read_csv(csv)
    missing = {"Player", "Nation", "Pos", "Squad", "Comp", "Born", *TOTALS} - set(raw.columns)
    if missing:
        raise ValueError(f"Colonnes absentes du fichier FBref : {sorted(missing)}")
    raw = raw[pd.to_numeric(raw["Min"], errors="coerce").notna() & raw["Born"].notna()].copy()
    raw["league"] = raw["Comp"].str.split(" ", n=1).str[1].map(lambda c: LEAGUES.get(c, (None,))[0])
    raw = raw[raw["league"].notna()]
    raw["key"] = raw["Player"].map(name_key)
    raw["born"] = raw["Born"].astype(int)
    raw["line"] = raw["Pos"].astype(str).str.split(",").str[0].map(LINES)
    raw["nation"] = raw["Nation"].astype(str).str.split(" ").str[-1]
    raw = raw.rename(columns={**TOTALS, "Player": "name", "Squad": "squad"})
    raw = raw.sort_values("minutes", ascending=False, kind="stable")
    how = {c: "first" for c in ("name", "squad", "league", "line", "nation")} | {c: "sum" for c in TOTALS.values()}
    return raw.groupby(["key", "born"], sort=False, as_index=False).agg(how)


def match_clubs(squads: Iterable[str], known: dict[int, str]) -> dict[str, tuple[int, str]]:
    """FBref squad -> (club_id, name). Raises on a club it cannot place rather than guess."""
    result = {}
    for squad in squads:
        if squad in CLUBS:
            result[squad] = CLUBS[squad]
            continue
        key = name_key(squad).split()
        found = [(i, n) for i, n in known.items() if set(key) <= set(name_key(n).split())]
        if len(found) != 1:
            raise ValueError(f"Club FBref à ajouter dans CLUBS : {squad!r} ({len(found)} candidats)")
        result[squad] = found[0]
    return result


def _same_person(mine: str, theirs: str, same_club: bool, my_line: str, their_line: str) -> bool:
    """Two different spellings of one name, for two players born the same year."""
    if (my_line == "Goalkeeper") != (their_line == "Goalkeeper"):
        return False  # FBref calls a winger a midfielder, but never moves a goalkeeper
    a, b = mine.split(), theirs.split()
    shared = set(a) & set(b)
    if not shared:
        return False
    same_line = my_line == their_line
    if set(a) <= set(b) or set(b) <= set(a):  # "Bremer" and "Gleison Bremer"
        long_word = len(max(shared, key=len)) >= 6
        return same_club or len(shared) >= 2 or (same_line and long_word)
    if fuzz.token_sort_ratio(mine, theirs) >= (82 if same_club or same_line else 90):
        return True
    return a[-1] == b[-1] and a[0][:2] == b[0][:2]  # "Alex Grimaldo" and "Alejandro Grimaldo"


def match_players(season: pd.DataFrame, base: pd.DataFrame) -> pd.Series:
    """Id of each player of ``season`` in ``base`` (id, name, birth_year, position, club_id), or NaN.

    Exact name and year of birth first. Then, among players born the same year and still free, a close
    name with a shared word, accepted only when a single player fits.
    """
    base = base.assign(key=base["name"].map(name_key))
    exact: dict[tuple[str, int], list[int]] = {}
    for row in base.dropna(subset=["birth_year"]).itertuples():
        exact.setdefault((row.key, int(row.birth_year)), []).append(row.id)
    ids = pd.Series(pd.NA, index=season.index, dtype="Int64")
    for row in season.itertuples():
        found = exact.get((row.key, row.born), [])
        if len(found) == 1:
            ids[row.Index] = found[0]
    taken = set(ids.dropna())
    by_year = {int(y): g for y, g in base[~base["id"].isin(taken)].dropna(subset=["birth_year"]).groupby("birth_year")}
    proposals = []
    for row in season[ids.isna()].itertuples():
        fits = [
            b.id
            for b in by_year.get(row.born, base.iloc[0:0]).itertuples()
            if _same_person(row.key, b.key, pd.notna(b.club_id) and int(b.club_id) == row.club_id, row.line, b.position)
        ]
        if len(fits) == 1:
            proposals.append((row.Index, fits[0]))
    used = Counter(i for _, i in proposals)
    for index, player_id in proposals:
        if used[player_id] == 1:
            ids[index] = player_id
    return ids


def nation_names(season: pd.DataFrame, ids: pd.Series, base: pd.DataFrame) -> dict[str, str]:
    """Country code of FBref -> name used in the base, learnt from the players found in both."""
    names = ids.dropna().map(base.set_index("id")["nationality"]).dropna()
    pairs = pd.DataFrame({"code": season.loc[names.index, "nation"], "name": names})
    return {code: g.mode().iat[0] for code, g in pairs.groupby("code")["name"]}


# ── PitchAPI: event data, match by match ─────────────────────────────

EVENT_TOTALS = ("matches", "minutes", "goals", "shots", "assists", "xg", "prog_passes", "prog_carries", "tackles", "interceptions", "dribbles")

# PitchAPI team name (name_key) -> FBref squad, where the two sources disagree
PITCHAPI_CLUBS = {
    "bayern munchen": "bayern munich",
    "borussia monchengladbach": "gladbach",
    "manchester united": "manchester utd",
    "deportivo a coruna": "dep a coruna",
    "racing santander": "racing sant",
    "paris saint germain": "paris sg",
}


def add_match(totals: dict[str, dict], advanced: dict, shots: dict | list) -> None:
    """Adds one match to ``totals`` (PitchAPI player id -> name, team and running sums).

    ``advanced`` is the data of /matches/{id}/advanced/players and ``shots`` that of /matches/{id}/shots.
    """
    for line in advanced.get("players", []):
        minutes = line.get("minutes_played") or 0
        if minutes <= 0:
            continue
        ref = line["player"]
        passing, carrying, defending = (line.get(k) or {} for k in ("passing", "carrying", "defending"))
        t = totals.setdefault(ref["id"], {"name": ref["name"], "teams": Counter(), **dict.fromkeys(EVENT_TOTALS, 0)})
        t["teams"][line["team_id"]] += minutes
        t["matches"] += 1
        t["minutes"] += minutes
        t["assists"] += passing.get("assists") or 0
        t["prog_passes"] += passing.get("progressive_passes") or 0
        t["prog_carries"] += carrying.get("progressive_carries") or 0
        t["dribbles"] += carrying.get("take_ons_won") or 0
        t["tackles"] += defending.get("tackles") or 0
        t["interceptions"] += defending.get("interceptions") or 0
    for shot in _shots(shots):
        shooter = totals.get((shot.get("player") or {}).get("id"))
        if shooter is None or shot.get("is_own_goal"):
            continue
        shooter["shots"] += 1
        shooter["xg"] += shot.get("expected_goals") or 0.0
        shooter["goals"] += shot.get("event_type") == "Goal"


def _shots(data: dict | list) -> list[dict]:
    """The shots of a match, which PitchAPI groups by half (``periods``). A flat list is accepted too."""
    if isinstance(data, list):
        return data
    if "periods" in data:
        return [shot for period in data["periods"] or [] for shot in period.get("shots") or []]
    return data.get("shots") or []


def match_events(totals: dict[str, dict], season: pd.DataFrame, squads: dict[str, str],
                 links: dict[str, int] | None = None) -> dict[int, dict]:
    """player_id -> totals. ``season`` is the matched FBref table (player_id, key, squad, minutes),
    ``squads`` names each PitchAPI team id. PitchAPI has no year of birth, so a name counts only inside
    its club, with comparable minutes. ``links``, when given, receives PitchAPI id -> player_id."""
    clubs = {name_key(s): s for s in season["squad"].unique()}
    result: dict[int, dict] = {}
    for event_id, t in totals.items():
        team = name_key(squads.get(t["teams"].most_common(1)[0][0], ""))
        team = PITCHAPI_CLUBS.get(team, team)
        squad = clubs.get(team) or next((s for k, s in clubs.items() if set(k.split()) <= set(team.split())), None)
        if squad is None:
            continue
        key = name_key(t["name"])
        mates = season[season["squad"] == squad]
        same = mates[mates["key"] == key]
        if same.empty:
            words = key.split()
            same = mates[
                mates["key"].map(
                    lambda k: k.split()[-1] == words[-1] and k[0] == key[0] if words else False
                )
            ]
        if len(same) == 1 and abs(int(same["minutes"].iat[0]) - t["minutes"]) <= max(180, 0.25 * t["minutes"]):
            player_id = int(same["player_id"].iat[0])
            result[player_id] = {k: t[k] for k in EVENT_TOTALS}
            if links is not None:
                links[event_id] = player_id
    return result


def club_named(team: str, known: dict[int, str]) -> int | None:
    """club_id of a PitchAPI team, or None: a club that left the five leagues may be unknown to the base."""
    key = name_key(team)
    usual = next((i for squad, (i, _) in CLUBS.items() if name_key(squad) == PITCHAPI_CLUBS.get(key, key)), None)
    if usual in known:  # Barcelona is not Espanyol Barcelona, Milan is not Inter Milan
        return usual
    words = set((PITCHAPI_CLUBS.get(key) or key).split())
    exact = [i for i, n in known.items() if set(name_key(n).split()) == words]
    close = exact or [i for i, n in known.items() if words and (words <= set(name_key(n).split()) or set(name_key(n).split()) <= words)]
    return close[0] if len(close) == 1 else None


def match_past(totals: dict[str, dict], links: dict[str, int], base: pd.DataFrame) -> dict[int, dict]:
    """player_id -> totals of an earlier season.

    A player recognised this season keeps his PitchAPI id from one season to the next: that link comes first.
    The others count only when their full name belongs to a single player of the base, still free.
    """
    names = base.assign(key=base["name"].map(name_key)).groupby("key")["id"].agg(list)
    result = {links[i]: t for i, t in totals.items() if i in links}
    proposals: dict[int, list[dict]] = {}
    for i, t in totals.items():
        key = name_key(t["name"])
        found = names.get(key, [])
        if i not in links and len(key.split()) >= 2 and len(found) == 1 and int(found[0]) not in result:
            proposals.setdefault(int(found[0]), []).append(t)
    result.update({player_id: found[0] for player_id, found in proposals.items() if len(found) == 1})
    return result


def main_team(t: dict) -> str:
    """PitchAPI id of the team he played most for."""
    return t["teams"].most_common(1)[0][0]
