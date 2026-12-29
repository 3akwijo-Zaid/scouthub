"""Brings the player base to the current season.

    python scripts/update_season.py fbref                 # clubs, players and figures of 2026-27 (file in data/season)
    python scripts/update_season.py fbref --refresh       # same, with today's file from Kaggle
    python scripts/update_season.py pitchapi              # + xG, progressive passes and carries, tackles, dribbles

In Docker: docker compose exec ml python scripts/update_season.py fbref

``pitchapi`` needs PITCHAPI_KEY (free key: https://pitchapi.dev/get-api-key). Every match downloaded is kept in
data/season/cache, so a run stopped by the daily quota resumes where it was.
Running a command twice gives the same result.
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import os
import sys
import time
from pathlib import Path

import httpx
import pandas as pd
import sqlalchemy as sa

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src import season as S  # noqa: E402

SEASON = "2026-27"
CSV = ROOT / "data" / "season" / "fbref_2026_27.csv"
CACHE = ROOT / "data" / "season" / "cache"
KAGGLE = (
    "https://www.kaggle.com/api/v1/datasets/download/hubertsidorowicz/"
    "football-players-stats-2026-2027/players_data_light-2026_2027.csv"
)
PITCHAPI = "https://api.pitchapi.dev/v1"
PITCHAPI_LEAGUES = {("Premier League", "ENG"), ("LaLiga", "ESP"), ("Serie A", "ITA"), ("Bundesliga", "GER"), ("Ligue 1", "FRA")}
# A per-90 profile over fewer minutes says more about luck than about the player
MIN_PROFILE_MINUTES = 450

BASE = """
    select id, name, coalesce(birth_year, extract(year from birth_date))::int as birth_year, position, club_id, nationality
    from players
"""


def engine() -> sa.Engine:
    url = os.environ.get("POSTGRES_URL", "postgresql://scouthub:change_me@localhost:5432/scouthub")
    return sa.create_engine(url.replace("postgresql://", "postgresql+psycopg2://", 1))


def each(db: sa.Connection, sql: str, rows: list[dict]) -> None:
    """Runs ``sql`` once per row; nothing to do without rows."""
    if rows:
        db.execute(sa.text(sql), rows)


def load_season(db: sa.Connection, csv: Path) -> pd.DataFrame:
    """The FBref table with club_id and, for the players already in the base, player_id."""
    season = S.read_fbref(csv)
    known = {row.id: row.name for row in db.execute(sa.text("select id, name from clubs"))}
    clubs = S.match_clubs(season["squad"].unique(), known)
    season["club_id"] = season["squad"].map(lambda s: clubs[s][0])
    season["club"] = season["squad"].map(lambda s: clubs[s][1])
    base = pd.read_sql(sa.text(BASE), db)
    season["player_id"] = S.match_players(season, base)
    season["nationality"] = season["nation"].map(S.nation_names(season, season["player_id"], base))
    return season


def update_from_fbref(db: sa.Connection, csv: Path) -> None:
    season = load_season(db, csv)
    countries = {code: country for code, country in S.LEAGUES.values()}
    clubs = season.drop_duplicates("club_id")
    # clubs that went down leave the league they had; those that came up enter it
    db.execute(sa.text("update clubs set league = null where league = any(:l) and id <> all(:ids)"),
               {"l": list(countries), "ids": [int(i) for i in clubs["club_id"]]})
    each(
        db,
        """insert into clubs (id, name, league, country) values (:id, :name, :league, :country)
                   on conflict (id) do update set league = excluded.league, country = excluded.country""",
        [{"id": int(c.club_id), "name": c.club, "league": c.league, "country": countries[c.league]} for c in clubs.itertuples()],
    )

    new = season[season["player_id"].isna()].copy()
    new["player_id"] = [S.new_player_id(k, b) for k, b in zip(new["key"], new["born"])]
    season.loc[new.index, "player_id"] = new["player_id"].astype("Int64")
    if season["player_id"].duplicated().any():
        raise ValueError("Deux joueurs du fichier donnent le même identifiant.")
    each(
        db,
        """insert into players (id, name, birth_year, position, nationality, club_id, league, minutes,
                                        goals_p90, assists_p90, stats_season)
                   values (:id, :name, :born, :line, :nationality, :club_id, :league, :minutes, :goals, :assists, :season)
                   on conflict (id) do nothing""",
        [
            {"id": int(p.player_id), "name": p.name, "born": p.born, "line": p.line,
             "nationality": p.nationality if isinstance(p.nationality, str) else None,
             "club_id": int(p.club_id), "league": p.league, "minutes": int(p.minutes), "season": SEASON,
             "goals": p.goals * 90 / p.minutes, "assists": p.assists * 90 / p.minutes}
            for p in new.itertuples() if p.minutes > 0
        ],
    )
    # a player who moved: the contract we know was with his former club
    each(
        db,
        """update players set club_id = :club_id, league = :league, updated_at = now(),
                          contract_expiration = case when club_id is distinct from :club_id then null else contract_expiration end
                   where id = :id and (club_id, league) is distinct from (cast(:club_id as bigint), cast(:league as varchar))""",
        [{"id": int(p.player_id), "club_id": int(p.club_id), "league": p.league} for p in season.itertuples()],
    )
    # players opened by an earlier run keep their figures up to date until PitchAPI gives them a full profile
    each(
        db,
        """update players set minutes = :minutes, goals_p90 = :goals, assists_p90 = :assists
                   where id = :id and stats_season = :season and xg_p90 is null""",
        [{"id": int(p.player_id), "minutes": int(p.minutes), "season": SEASON, "goals": p.goals * 90 / p.minutes,
          "assists": p.assists * 90 / p.minutes} for p in season.itertuples() if p.minutes > 0],
    )
    totals = list(S.TOTALS.values())
    each(
        db,
        f"""insert into player_seasons (player_id, season, club_id, league, {', '.join(totals)}, source)
                    values (:player_id, :season, :club_id, :league, {', '.join(':' + t for t in totals)}, 'fbref')
                    on conflict (player_id, season) do update set club_id = excluded.club_id, league = excluded.league,
                    {', '.join(f'{t} = excluded.{t}' for t in totals)}, updated_at = now()""",
        [{"player_id": int(p["player_id"]), "season": SEASON, "club_id": int(p["club_id"]), "league": p["league"],
          **{t: int(p[t]) for t in totals}} for p in season.to_dict("records") if p["minutes"] > 0],
    )
    # not seen this season, at a club that left the five leagues: no longer in them
    gone = db.execute(
        sa.text("""update players p set league = null
                   where p.league is not null and exists (select 1 from clubs c where c.id = p.club_id and c.league is null)
                     and not exists (select 1 from player_seasons s where s.player_id = p.id and s.season = :season)"""),
        {"season": SEASON},
    ).rowcount
    young = int((season["born"] >= int(SEASON[:4]) - 18).sum())
    print(f"{SEASON} : {len(season)} joueurs, {clubs.shape[0]} clubs. {len(new)} nouveaux joueurs, "
          f"{young} de 18 ans ou moins, {gone} joueurs sortis des cinq championnats.")


# ── PitchAPI ──────────────────────────────────────────────────────────


class QuotaReached(Exception):
    pass


class PitchApi:
    """Small client: one key, one response cache, waits when asked to."""

    def __init__(self, key: str, cache: Path = CACHE, transport: httpx.BaseTransport | None = None):
        self.http = httpx.Client(base_url=PITCHAPI, headers={"X-API-KEY": key}, timeout=20, transport=transport)
        self.cache = cache
        self.calls = 0

    def get(self, path: str, keep: bool = False, **params: str) -> dict | None:
        """Data of a response, None when the API has nothing for this resource. ``keep``: a finished match never changes."""
        file = self.cache / (path.strip("/").replace("/", "_") + ".json.gz")
        if keep and file.exists():
            return json.loads(gzip.decompress(file.read_bytes()))
        for attempt in range(5):
            response = self.http.get(path, params=params)
            self.calls += 1
            body = response.json() if "json" in response.headers.get("content-type", "") else {}
            code = body.get("error", {}).get("code")
            if response.status_code == 200:
                data = body["data"]
                break
            if response.status_code == 404:
                data = None
                break
            if code == "DAILY_QUOTA_EXCEEDED":
                raise QuotaReached
            if response.status_code != 429 and response.status_code < 500:
                raise RuntimeError(f"PitchAPI a refusé {path} : {body.get('error', {}).get('message', response.status_code)}")
            time.sleep(min(60, float(response.headers.get("Retry-After", 2**attempt))))
        else:
            raise RuntimeError(f"PitchAPI ne répond pas ({path}).")
        if keep and data is not None:
            self.cache.mkdir(parents=True, exist_ok=True)
            file.write_bytes(gzip.compress(json.dumps(data).encode()))
        return data


def update_from_pitchapi(db: sa.Connection, api: PitchApi, csv: Path, limit: int | None = None) -> None:
    season = load_season(db, csv)
    if season["player_id"].isna().any():
        raise SystemExit("Lancez d'abord la commande fbref : les joueurs de la saison ne sont pas tous en base.")
    wanted = SEASON[:4] + "/20" + SEASON[5:]
    totals: dict[str, dict] = {}
    teams: dict[str, str] = {}
    leagues = [x for x in api.get("/leagues")["leagues"] if (x["name"], x["country_code"]) in PITCHAPI_LEAGUES]
    if len(leagues) != len(PITCHAPI_LEAGUES):
        raise RuntimeError(f"Championnats trouvés chez PitchAPI : {[x['name'] for x in leagues]}")
    done = 0
    try:
        for league in leagues:
            matches = api.get(f"/leagues/{league['id']}/matches", season=wanted)["matches"]
            for match in matches[:limit]:
                for side in ("home_team", "away_team"):
                    teams[match[side]["id"]] = match[side]["name"]
                advanced = api.get(f"/matches/{match['id']}/advanced/players", keep=True)
                shots = api.get(f"/matches/{match['id']}/shots", keep=True)
                if advanced is not None:
                    S.add_match(totals, advanced, shots or [])
                    done += 1
            print(f"{league['name']} : {len(matches)} matchs", flush=True)
    except QuotaReached:
        raise SystemExit("Quota du jour atteint. Les matchs reçus sont gardés : relancez la même commande demain.") from None

    found = S.match_events(totals, season, teams)
    rows = [{"id": i, "season": SEASON, **t, "p90": 90 / t["minutes"]} for i, t in found.items()]
    if not rows:
        raise RuntimeError("Aucun joueur de PitchAPI reconnu dans la base.")
    each(
        db,
        """update player_seasons set xg = :xg, prog_passes = :prog_passes, prog_carries = :prog_carries,
                          tackles = :tackles, dribbles = :dribbles, source = 'fbref+pitchapi', updated_at = now()
                   where player_id = :id and season = :season""",
        rows,
    )
    # the eight per-90 figures always come from one source and the same matches
    full = [r for r in rows if r["minutes"] >= MIN_PROFILE_MINUTES]
    each(
        db,
        """update players set minutes = :minutes, stats_season = :season, updated_at = now(),
                          goals_p90 = :goals * :p90, assists_p90 = :assists * :p90, xg_p90 = :xg * :p90,
                          prog_passes_p90 = :prog_passes * :p90, prog_carries_p90 = :prog_carries * :p90,
                          tackles_p90 = :tackles * :p90, interceptions_p90 = :interceptions * :p90,
                          dribbles_p90 = :dribbles * :p90
                   where id = :id and coalesce(position, '') <> 'Goalkeeper'""",
        full,
    )
    print(f"{done} matchs lus ({api.calls} requêtes). {len(rows)} joueurs reconnus, {len(full)} profils complets sur {SEASON}.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    fbref = commands.add_parser("fbref", help="clubs, joueurs et chiffres de la saison")
    fbref.add_argument("--csv", type=Path, default=CSV)
    fbref.add_argument("--refresh", action="store_true", help="télécharger le fichier du jour")
    pitchapi = commands.add_parser("pitchapi", help="données d'événements, match par match")
    pitchapi.add_argument("--csv", type=Path, default=CSV)
    pitchapi.add_argument("--limit", type=int, help="matchs par championnat, pour un essai")
    args = parser.parse_args()

    if args.command == "fbref" and args.refresh:
        response = httpx.get(KAGGLE, follow_redirects=True, timeout=60).raise_for_status()
        S.read_fbref(pd.read_csv(io.BytesIO(response.content)))  # refuse a file we could not use
        args.csv.write_bytes(response.content)
    key = os.environ.get("PITCHAPI_KEY", "").strip()
    if args.command == "pitchapi" and not key:
        raise SystemExit("PITCHAPI_KEY est vide. Clé gratuite : https://pitchapi.dev/get-api-key")
    with engine().begin() as db:  # one transaction: all or nothing
        if args.command == "fbref":
            update_from_fbref(db, args.csv)
        else:
            update_from_pitchapi(db, PitchApi(key), args.csv, args.limit)


if __name__ == "__main__":
    main()
