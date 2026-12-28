"""Internal Fair Value endpoint consumed by the Spring Boot backend."""

from __future__ import annotations

import logging
import math
from datetime import date, datetime, timezone
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from src.value_model import ValueModel, ValueModelError, default_model_path

logger = logging.getLogger(__name__)

router = APIRouter()


class PlayerValueFeatures(BaseModel):
    model_config = ConfigDict(extra="ignore")

    player_id: int
    age: int | None = Field(default=None, ge=0, le=60)
    position: str | None = None
    sub_position: str | None = None
    foot: str | None = None
    height_cm: int | None = Field(default=None, ge=1, le=300)
    league: str | None = None
    club_id: int | None = None
    contract_expiration: date | None = None
    minutes: int | None = Field(default=None, ge=0)
    goals_p90: float | None = Field(default=None, ge=0)
    assists_p90: float | None = Field(default=None, ge=0)
    xg_p90: float | None = Field(default=None, ge=0)
    prog_passes_p90: float | None = Field(default=None, ge=0)
    prog_carries_p90: float | None = Field(default=None, ge=0)
    tackles_p90: float | None = Field(default=None, ge=0)
    interceptions_p90: float | None = Field(default=None, ge=0)
    dribbles_p90: float | None = Field(default=None, ge=0)


class ValuePredictRequest(BaseModel):
    players: list[PlayerValueFeatures] = Field(min_length=1, max_length=100)


class PlayerValuePrediction(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    player_id: int
    fair_value: float
    model_version: str


class ValuePredictResponse(BaseModel):
    predictions: list[PlayerValuePrediction]


@lru_cache(maxsize=1)
def _cached_model(path: str) -> ValueModel:
    return ValueModel.from_path(Path(path))


def get_value_model() -> ValueModel:
    """FastAPI dependency; unavailable artifacts yield the contract's 503 response."""
    try:
        return _cached_model(str(default_model_path()))
    except ValueModelError as error:
        logger.warning("Modèle Fair Value indisponible : %s", error)
        raise HTTPException(status_code=503, detail="Modèle de valorisation indisponible.") from error


@router.post("/predict", response_model=ValuePredictResponse)
def predict_values(
    request: ValuePredictRequest,
    model: ValueModel = Depends(get_value_model),
) -> ValuePredictResponse:
    """Score each player with enough features; omit the others, as allowed by the contract."""
    as_of = datetime.now(timezone.utc).date()
    predictions: list[PlayerValuePrediction] = []
    for player in request.players:
        features = player.model_dump()
        fair_value = model.predict_one(features, as_of=as_of)
        if fair_value is None or not math.isfinite(fair_value) or fair_value < 0:
            continue
        predictions.append(
            PlayerValuePrediction(
                player_id=player.player_id,
                fair_value=fair_value,
                model_version=model.version,
            )
        )
    return ValuePredictResponse(predictions=predictions)
