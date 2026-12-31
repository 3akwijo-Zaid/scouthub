"""Matches of this season and the last: calendar, results, goals, cards, and what each player did. The alerts are raised from them.

    python scripts/update_matches.py                   # once
    python scripts/update_matches.py --watch 900       # every 15 minutes, until stopped

In Docker: docker compose exec ml python scripts/update_matches.py

Without PITCHAPI_KEY, or without a connection, it loads the calendar and the matches already in the repository. With a key it
adds the matches finished since and the new kick-off times. The free plan has a match once it is over, not while it is played.
Run ``update_season.py fbref`` first: a goal needs its scorer in the base. Running this twice gives the same result.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import date, timedelta
from pathlib import Path

import httpx
import sqlalchemy as sa

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts import update_season as U  # noqa: E402
from src import matches as M  # noqa: E402
from src import season as S  # noqa: E402

CALENDARS = {s: ROOT / "data" / "season" / f"calendar_{s.replace('-', '_')}.csv" for s in (U.PREVIOUS, U.SEASON)}
# Cards need one more request per match: only for matches recent enough to raise an alert
CARDS_DAYS = 14

SAVE_MATCH = """
    insert into matches (season, league, matchday, day, kickoff, home_club_id, away_club_id, home_goals, away_goals)
    values (:season, :league, :matchday, :day, :kickoff, :home_id, :away_id, :home_goals, :away_goals)
    on conflict (season, home_club_id, away_club_id) do update set
        day = excluded.day, kickoff = excluded.kickoff, matchday = excluded.matchday,
        home_goals = coalesce(excluded.home_goals, matches.home_goals), away_goals = coalesce(excluded.away_goals, matches.away_goals)
"""
SAVE_EVENT = """
    insert into match_events (match_id, ref, kind, player_id, club_id, minute)
    select id, :ref, :kind, :player_id, :club_id, :minute from matches
    where season = :season and home_club_id = :home_id and away_club_id = :away_id
    on conflict (match_id, ref) do update set player_id = excluded.player_id, minute = excluded.minute
"""


SAVE_LINE = """
    insert into player_matches (match_id, player_id, club_id, minutes, goals, assists, xg)
    select id, :player_id, :club_id, :minutes, :goals, :assists, :xg from matches
    where season = :season and home_club_id = :home_id and away_club_id = :away_id
    on conflict (match_id, player_id) do update set club_id = excluded.club_id, minutes = excluded.minutes,
        goals = excluded.goals, assists = excluded.assists, xg = excluded.xg
"""


def new_kickoffs(api: U.PitchApi, calendar: list[dict], known: dict[int, str]) -> int:
    """Moves the matches to come to the day and time PitchAPI has for them."""
    by_clubs = {(m["home_id"], m["away_id"]): m for m in calendar}
    moved = 0
    for league in api.listing("leagues", "/leagues")["leagues"]:
        if (league["name"], league["country_code"]) not in U.PITCHAPI_LEAGUES:
            continue
        data = api.get(f"/leagues/{league['id']}/matches", season=U.SEASON[:4] + "/20" + U.SEASON[5:], status="upcoming") or {}
        for match in data.get("matches", []):
            clubs = M.clubs_of(match, known)
            mine = by_clubs.get((clubs[match["home_team"]["id"]], clubs[match["away_team"]["id"]])) if clubs else None
            if mine is not None and match.get("time_utc"):
                mine["kickoff"], mine["day"] = match["time_utc"], match["time_utc"][:10]
                moved += 1
    return moved


def update(db: sa.Engine, api: U.PitchApi, today: date) -> tuple[int, int]:
    """Matches with a result, and goals and cards stored."""
    totals, teams, _, _ = U.collect(api, U.SEASON)  # downloads what was played since the last run
    with db.begin() as c:
        U.each(c, "insert into clubs (id, name) values (:id, :name) on conflict (id) do nothing", [{"id": i, "name": n} for i, n in M.GONE.items()])
        known = {row.id: row.name for row in c.execute(sa.text("select id, name from clubs"))}
        season = U.load_season(c, U.CSV)
    if season["player_id"].isna().any():
        raise SystemExit("Lancez d'abord : python scripts/update_season.py fbref")
    links: dict[str, int] = {}
    S.match_events(totals, season, teams, links)

    since = (today - timedelta(days=CARDS_DAYS)).isoformat()
    leagues = [x for x in api.listing("leagues", "/leagues")["leagues"] if (x["name"], x["country_code"]) in U.PITCHAPI_LEAGUES]
    matches, events, lines, played = [], [], [], 0
    for name, csv in CALENDARS.items():
        calendar = M.read_calendar(csv)
        past = name != U.SEASON
        if not past and not api.offline:
            try:
                print(f"{new_kickoffs(api, calendar, known)} horaires mis à jour.")
            except httpx.TransportError:
                print("Horaires : PitchAPI est injoignable, calendrier du dépôt.")
        for league in leagues:
            file = api.cache / f"calendar_{name}_{league['id']}.json.gz"
            for match in U.read_kept(file)["matches"] if file.exists() else []:
                clubs = M.clubs_of(match, known)
                shots = api.get(f"/matches/{match['id']}/shots", keep=True)
                if not clubs or shots is None:
                    continue
                mine = M.find_past(calendar, clubs, shots) if past else M.find(calendar, clubs, today.isoformat())
                if mine is None:
                    continue
                timeline = api.get(f"/matches/{match['id']}/events", keep=True) if mine["day"] >= since else None
                mine["home_goals"], mine["away_goals"] = M.score(shots, clubs, mine["home_id"])
                events += [mine | event for event in M.events(shots, timeline, clubs, links)]
                advanced = api.get(f"/matches/{match['id']}/advanced/players", keep=True) or {}
                lines += [mine | line for line in M.lines(advanced, shots, clubs, links)]
                played += 1
        matches += [{"home_goals": None, "away_goals": None} | m for m in calendar]
    with db.begin() as c:  # one transaction: all or nothing
        U.each(c, SAVE_MATCH, matches)
        U.each(c, SAVE_EVENT, events)
        U.each(c, SAVE_LINE, lines)
    return played, len(events)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--watch", type=int, metavar="SECONDES", help="recommencer sans fin, à cet intervalle (300 au moins)")
    args = parser.parse_args()
    db = U.engine()
    while True:
        try:
            played, events = update(db, U.PitchApi(os.environ.get("PITCHAPI_KEY", "").strip()), date.today())
            print(f"{played} matchs joués, {events} buts et cartons.", flush=True)
        except (U.QuotaReached, RuntimeError, httpx.HTTPError, sa.exc.OperationalError) as error:
            if not args.watch:
                raise SystemExit(f"Mise à jour impossible : {type(error).__name__} {error}") from None
            print(f"Mise à jour impossible, nouvel essai plus tard : {type(error).__name__} {error}", flush=True)
        if not args.watch:
            return
        time.sleep(max(300, args.watch))


if __name__ == "__main__":
    main()
