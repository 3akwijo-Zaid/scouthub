"""Player Galaxy projection (``galaxy-v1``): artifact validation and loading.

The coordinates and density clusters are computed offline by
``ml/scripts/train_galaxy.py`` from the eight per-90 statistics in
``ml/data/processed/players.csv``. The artifact is stored as JSON so the API
serves the same deterministic map without recomputing UMAP/HDBSCAN at startup.
"""

from __future__ import annotations

import json
import math
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping

MODEL_VERSION = "galaxy-v1"
DEFAULT_MIN_MINUTES = 450
FEATURE_COLUMNS = (
    "goals_p90",
    "assists_p90",
    "xg_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "tackles_p90",
    "interceptions_p90",
    "dribbles_p90",
)


class GalaxyModelError(Exception):
    """The projection artifact is missing or invalid."""


@dataclass(frozen=True)
class GalaxyPoint:
    player_id: int
    x: float
    y: float
    cluster: int


@dataclass(frozen=True)
class GalaxyCluster:
    id: int
    size: int
    dominant_position: str | None
    top_features: tuple[str, ...]


@dataclass(frozen=True)
class GalaxyProjection:
    model_version: str
    method: str
    min_minutes: int
    features: tuple[str, ...]
    clusters: tuple[GalaxyCluster, ...]
    players: tuple[GalaxyPoint, ...]

    @property
    def noise_count(self) -> int:
        return sum(1 for point in self.players if point.cluster == -1)


def default_model_path() -> Path:
    """Default artifact path, resolved relative to ``ml/`` (override with ``GALAXY_MODEL_PATH``)."""
    override = os.environ.get("GALAXY_MODEL_PATH")
    if override:
        return Path(override)
    return Path(__file__).resolve().parent.parent / "models" / f"{MODEL_VERSION}.json"


def _integer(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise GalaxyModelError(f"Valeur entière invalide pour {label}.")
    return value


def _number(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise GalaxyModelError(f"Valeur numérique invalide pour {label}.")
    number = float(value)
    if not math.isfinite(number):
        raise GalaxyModelError(f"Valeur non finie pour {label}.")
    return number


class GalaxyModel:
    """Validated ``galaxy-v1`` artifact."""

    def __init__(self, artifact: Mapping[str, Any]):
        if not isinstance(artifact, Mapping):
            raise GalaxyModelError("L'artefact doit être un objet JSON.")
        version = artifact.get("model_version")
        if not isinstance(version, str) or not version.strip():
            raise GalaxyModelError("L'artefact ne déclare pas de model_version.")
        method = artifact.get("method")
        if not isinstance(method, str) or not method.strip():
            raise GalaxyModelError("L'artefact ne déclare pas de méthode.")

        min_minutes = _integer(artifact.get("min_minutes", DEFAULT_MIN_MINUTES), "min_minutes")
        if min_minutes < 0:
            raise GalaxyModelError("min_minutes ne peut pas être négatif.")

        features = artifact.get("features")
        if not isinstance(features, list) or tuple(features) != FEATURE_COLUMNS:
            raise GalaxyModelError("Les variables de la projection ne respectent pas le contrat.")

        raw_clusters = artifact.get("clusters")
        if not isinstance(raw_clusters, list):
            raise GalaxyModelError("Le bloc clusters est manquant.")
        clusters: list[GalaxyCluster] = []
        seen_clusters: set[int] = set()
        for index, raw in enumerate(raw_clusters):
            if not isinstance(raw, Mapping):
                raise GalaxyModelError(f"Groupe invalide à l'index {index}.")
            cluster_id = _integer(raw.get("id"), f"clusters[{index}].id")
            size = _integer(raw.get("size"), f"clusters[{index}].size")
            if cluster_id < 0 or cluster_id in seen_clusters or size < 1:
                raise GalaxyModelError(f"Groupe invalide à l'index {index}.")
            dominant = raw.get("dominant_position")
            if dominant is not None and (not isinstance(dominant, str) or not dominant.strip()):
                raise GalaxyModelError(f"Position dominante invalide pour le groupe {cluster_id}.")
            top_features = raw.get("top_features", [])
            if not isinstance(top_features, list) or not all(
                isinstance(item, str) and item in FEATURE_COLUMNS for item in top_features
            ):
                raise GalaxyModelError(f"Statistiques dominantes invalides pour le groupe {cluster_id}.")
            seen_clusters.add(cluster_id)
            clusters.append(
                GalaxyCluster(
                    id=cluster_id,
                    size=size,
                    dominant_position=dominant.strip() if isinstance(dominant, str) else None,
                    top_features=tuple(top_features),
                )
            )

        raw_players = artifact.get("players")
        if not isinstance(raw_players, list) or not raw_players:
            raise GalaxyModelError("La projection ne contient aucun joueur.")
        players: list[GalaxyPoint] = []
        seen_players: set[int] = set()
        cluster_counts: dict[int, int] = {}
        for index, raw in enumerate(raw_players):
            if not isinstance(raw, Mapping):
                raise GalaxyModelError(f"Joueur invalide à l'index {index}.")
            player_id = _integer(raw.get("player_id"), f"players[{index}].player_id")
            x = _number(raw.get("x"), f"players[{index}].x")
            y = _number(raw.get("y"), f"players[{index}].y")
            cluster = _integer(raw.get("cluster"), f"players[{index}].cluster")
            if player_id <= 0 or player_id in seen_players or cluster < -1:
                raise GalaxyModelError(f"Joueur invalide à l'index {index}.")
            if cluster >= 0 and cluster not in seen_clusters:
                raise GalaxyModelError(f"Groupe inconnu {cluster} pour le joueur {player_id}.")
            seen_players.add(player_id)
            cluster_counts[cluster] = cluster_counts.get(cluster, 0) + 1
            players.append(GalaxyPoint(player_id=player_id, x=x, y=y, cluster=cluster))

        for cluster in clusters:
            if cluster_counts.get(cluster.id, 0) != cluster.size:
                raise GalaxyModelError(f"Taille incohérente pour le groupe {cluster.id}.")

        self.version = version.strip()
        self.method = method.strip()
        self.min_minutes = min_minutes
        self.features = tuple(features)
        self.clusters = tuple(clusters)
        self.players = tuple(players)

    @property
    def noise_count(self) -> int:
        return sum(1 for point in self.players if point.cluster == -1)

    @classmethod
    def from_path(cls, path: Path | str | None = None) -> "GalaxyModel":
        model_path = Path(path) if path is not None else default_model_path()
        try:
            with model_path.open(encoding="utf-8") as handle:
                artifact = json.load(handle)
        except FileNotFoundError as error:
            raise GalaxyModelError(f"Projection Galaxy introuvable : {model_path.name}.") from error
        except (OSError, json.JSONDecodeError) as error:
            raise GalaxyModelError("Projection Galaxy illisible.") from error
        return cls(artifact)
