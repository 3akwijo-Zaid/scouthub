"""Internal Player Galaxy projection endpoint consumed by the Spring Boot backend."""

from __future__ import annotations

import logging
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict

from src.galaxy_model import GalaxyModel, GalaxyModelError, default_model_path

logger = logging.getLogger(__name__)

router = APIRouter()


class GalaxyPointResponse(BaseModel):
    player_id: int
    x: float
    y: float
    cluster: int


class GalaxyClusterResponse(BaseModel):
    id: int
    size: int
    dominant_position: str | None = None
    top_features: list[str]


class GalaxyProjectionResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    model_version: str
    method: str
    min_minutes: int
    features: list[str]
    noise_count: int
    clusters: list[GalaxyClusterResponse]
    players: list[GalaxyPointResponse]


@lru_cache(maxsize=1)
def _cached_model(path: str) -> GalaxyModel:
    return GalaxyModel.from_path(Path(path))


def get_galaxy_model() -> GalaxyModel:
    """FastAPI dependency; unavailable artifacts yield a 503 response."""
    try:
        return _cached_model(str(default_model_path()))
    except GalaxyModelError as error:
        logger.warning("Projection Galaxy indisponible : %s", error)
        raise HTTPException(status_code=503, detail="Projection Galaxy indisponible.") from error


@router.get("/projection", response_model=GalaxyProjectionResponse)
def projection(model: GalaxyModel = Depends(get_galaxy_model)) -> GalaxyProjectionResponse:
    return GalaxyProjectionResponse(
        model_version=model.version,
        method=model.method,
        min_minutes=model.min_minutes,
        features=list(model.features),
        noise_count=model.noise_count,
        clusters=[
            GalaxyClusterResponse(
                id=cluster.id,
                size=cluster.size,
                dominant_position=cluster.dominant_position,
                top_features=list(cluster.top_features),
            )
            for cluster in model.clusters
        ],
        players=[
            GalaxyPointResponse(
                player_id=point.player_id,
                x=point.x,
                y=point.y,
                cluster=point.cluster,
            )
            for point in model.players
        ],
    )
