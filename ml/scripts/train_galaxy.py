#!/usr/bin/env python
"""Build the ``galaxy-v1`` Player Galaxy artifact (UMAP projection + HDBSCAN clusters).

The map is computed from the eight per-90 statistics of outfield players with a
minimum exposure of 450 minutes. Goalkeepers are excluded because the base does
not contain goalkeeper-specific statistics. Features are log1p-transformed then
standardised; UMAP projects them to 2D and HDBSCAN detects dense areas of that
2D projection. Noise points keep cluster ``-1`` ("profils atypiques").

Usage (from ``ml/``)::

    python scripts/train_galaxy.py --input data/processed/players.csv
    python scripts/train_galaxy.py --database      # the season described by the profiles of the base
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import sqlalchemy as sa
from sklearn.cluster import HDBSCAN
from sklearn.preprocessing import StandardScaler
import umap

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.galaxy_model import (  # noqa: E402
    DEFAULT_MIN_MINUTES,
    FEATURE_COLUMNS,
    MODEL_VERSION,
    default_model_path,
)

UMAP_PARAMETERS = {
    "n_components": 2,
    "n_neighbors": 15,
    "min_dist": 0.1,
    "metric": "euclidean",
    "random_state": 42,
}
HDBSCAN_PARAMETERS = {"min_cluster_size": 40, "min_samples": 3}


def build_frame(players: pd.DataFrame, min_minutes: int) -> pd.DataFrame:
    missing = sorted({"id", "name", "position", "minutes", *FEATURE_COLUMNS}.difference(players.columns))
    if missing:
        raise ValueError(f"players.csv is missing columns: {missing}")

    feature_columns = list(FEATURE_COLUMNS)
    frame = players.copy()
    for column in feature_columns:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    frame["minutes"] = pd.to_numeric(frame["minutes"], errors="coerce")
    complete = frame[feature_columns].notna().all(axis=1)
    valid = complete & frame[feature_columns].ge(0).all(axis=1)
    outfield = frame["position"].fillna("").str.strip().str.lower().ne("goalkeeper")
    exposed = frame["minutes"].ge(min_minutes)
    selected = frame[valid & outfield & exposed].copy()
    if selected.empty:
        raise ValueError("No outfield player with complete per-90 stats and enough minutes.")
    return selected.reset_index(drop=True)


def read_database() -> pd.DataFrame:
    """Players of the base whose profile describes the latest complete season: one map, one season."""
    from scripts.update_season import engine

    query = f"""select id, name, position, minutes, {', '.join(FEATURE_COLUMNS)} from players
                where stats_season = (select max(stats_season) from players where xg_p90 is not null) order by id"""
    with engine().connect() as db:
        return pd.read_sql(sa.text(query), db)


def projection_payload(players: pd.DataFrame, min_minutes: int) -> dict:
    features = players[list(FEATURE_COLUMNS)].to_numpy(dtype=float)
    scaled = StandardScaler().fit_transform(np.log1p(features))
    embedding = umap.UMAP(**UMAP_PARAMETERS).fit_transform(scaled)
    embedding = np.asarray(embedding, dtype=float)
    if embedding.shape != (len(players), 2) or not np.isfinite(embedding).all():
        raise ValueError("UMAP returned invalid coordinates.")

    labels = HDBSCAN(**HDBSCAN_PARAMETERS).fit_predict(embedding)
    labels = np.asarray(labels, dtype=int)

    cluster_rows: list[dict] = []
    for cluster_id in sorted(int(value) for value in set(labels) if value >= 0):
        mask = labels == cluster_id
        positions = players.loc[mask, "position"].dropna().str.strip()
        dominant = positions.mode().iloc[0] if not positions.empty else None
        centroid = scaled[mask].mean(axis=0)
        order = np.argsort(centroid)[::-1]
        top_features = [FEATURE_COLUMNS[int(index)] for index in order[:3]]
        cluster_rows.append(
            {
                "id": cluster_id,
                "size": int(mask.sum()),
                "dominant_position": dominant,
                "top_features": top_features,
            }
        )

    rows: list[dict] = []
    for index, row in players.iterrows():
        x = float(embedding[index, 0])
        y = float(embedding[index, 1])
        if not (math.isfinite(x) and math.isfinite(y)):
            raise ValueError("Non-finite coordinate in projection.")
        rows.append(
            {
                "player_id": int(row["id"]),
                "x": round(x, 4),
                "y": round(y, 4),
                "cluster": int(labels[index]),
            }
        )
    rows.sort(key=lambda item: item["player_id"])

    return {
        "model_version": MODEL_VERSION,
        "method": "umap+hdbscan",
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "min_minutes": min_minutes,
        "features": list(FEATURE_COLUMNS),
        "transform": "log1p+standard",
        "parameters": {
            "umap": UMAP_PARAMETERS,
            "hdbscan": HDBSCAN_PARAMETERS,
        },
        "clusters": cluster_rows,
        "players": rows,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        default=ML_ROOT / "data" / "processed" / "players.csv",
        help="prepared players.csv produced by the preparation notebook",
    )
    parser.add_argument("--database", action="store_true", help="read the players of the base instead of a file")
    parser.add_argument(
        "--output",
        type=Path,
        default=default_model_path(),
        help="destination JSON artifact (default: ml/models/galaxy-v1.json)",
    )
    parser.add_argument(
        "--min-minutes",
        type=int,
        default=DEFAULT_MIN_MINUTES,
        help="minimum minutes threshold (default: 450)",
    )
    args = parser.parse_args()

    if args.min_minutes < 0:
        parser.error("--min-minutes must be non-negative")

    players = build_frame(read_database() if args.database else pd.read_csv(args.input), args.min_minutes)
    artifact = projection_payload(players, args.min_minutes)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(artifact, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    noise = sum(1 for point in artifact["players"] if point["cluster"] == -1)
    print(
        f"{len(artifact['players'])} joueurs projetés, {len(artifact['clusters'])} groupes, "
        f"{noise} profils atypiques → {args.output}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
