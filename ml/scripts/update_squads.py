"""Photo, shirt number, positions, height and estimated value of the players of the season.

    python scripts/update_squads.py

In Docker: docker compose exec ml python scripts/update_squads.py

Most of those who came up this season were known by name, club and year of birth only. ``data/season/squads_2026_27.csv`` gives
what the squad pages of FotMob say about them, copied on 31 December 2026. What the base already knows is never replaced, and the
estimated value stays apart from the market value: two sources that do not measure the same thing.
Run ``update_season.py fbref`` first. Running this twice gives the same result.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import sqlalchemy as sa

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.update_season import each, engine  # noqa: E402
from src.squads import read_squads  # noqa: E402

CSV = ROOT / "data" / "season" / "squads_2026_27.csv"

PLAYER = """
    update players set shirt_number = :shirt_number, estimated_value_eur = :value_eur,
                       height_cm = coalesce(height_cm, :height_cm), sub_position = coalesce(sub_position, :role)
    where id = :player_id
"""
PHOTO = """
    insert into player_photos (player_id, fotmob_id) values (:player_id, :fotmob_id)
    on conflict (player_id) do update set fotmob_id = excluded.fotmob_id, checked_at = now()
"""


def main() -> None:
    rows = read_squads(pd.read_csv(CSV))
    with engine().begin() as db:
        known = set(db.execute(sa.text("select id from players")).scalars())
        rows = [row for row in rows if row["player_id"] in known]
        if not rows:
            raise SystemExit("Lancez d'abord : python scripts/update_season.py fbref")
        each(db, PLAYER, rows)
        each(db, PHOTO, rows)
        left = db.execute(sa.text(
            """select count(*) from players p where p.height_cm is null
               and exists (select 1 from player_seasons s where s.player_id = p.id and s.season = '2026-27')""")).scalar()
    print(f"{len(rows)} joueurs complétés. {left} joueurs de la saison restent sans taille.")


if __name__ == "__main__":
    main()
