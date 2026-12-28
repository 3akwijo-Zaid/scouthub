"""Fair Value baseline model (``value-v1``): loading, validation and pure-Python inference.

The model is a ridge regression on ``log(market_value_eur)`` trained offline from
``ml/data/processed/players.csv`` by ``scripts/train_value_model.py``. The artifact is
stored as JSON (no pickle) so predictions are deterministic and easy to audit.
"""

from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path
from typing import Any, Mapping

MODEL_VERSION = "value-v1"
DEFAULT_REFERENCE_DATE = "2025-06-30"

STAT_FIELDS = (
    "goals_p90",
    "assists_p90",
    "xg_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "tackles_p90",
    "interceptions_p90",
    "dribbles_p90",
)

# Numeric fields needed to score a player. Height is optional and imputed with the
# training median; missing performance or age inputs omit the player instead of guessing.
REQUIRED_NUMERIC_FIELDS = ("age", "minutes", *STAT_FIELDS)
NUMERIC_FEATURES = ("age", "height_cm", "contract_days", "has_contract", "minutes", *STAT_FIELDS)
CATEGORICAL_FEATURES = ("position", "sub_position", "foot", "league", "club_id")
MISSING_CATEGORY = "__missing__"


class ValueModelError(Exception):
    """The model artifact is missing or invalid."""


def default_model_path() -> Path:
    """Default artifact path, resolved relative to ``ml/`` (override with ``VALUE_MODEL_PATH``)."""
    import os

    override = os.environ.get("VALUE_MODEL_PATH")
    if override:
        return Path(override)
    return Path(__file__).resolve().parent.parent / "models" / f"{MODEL_VERSION}.json"


def _finite_number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return number


def category_value(feature: str, value: Any) -> str:
    """Canonical categorical key shared by training and inference."""
    if value is None:
        return MISSING_CATEGORY
    if isinstance(value, float) and math.isnan(value):
        return MISSING_CATEGORY
    if feature == "club_id":
        number = _finite_number(value)
        if number is not None and number.is_integer():
            return str(int(number))
        text = str(value).strip()
        return text or MISSING_CATEGORY
    text = str(value).strip()
    if feature == "foot":
        text = text.lower()
    return text or MISSING_CATEGORY


def contract_features(value: Any, as_of: date) -> tuple[float, float]:
    """Returns (remaining contract days clipped at 0, has_contract) at ``as_of``."""
    parsed: date | None = None
    if isinstance(value, date):
        parsed = value
    elif isinstance(value, str) and value.strip():
        try:
            parsed = date.fromisoformat(value.strip()[:10])
        except ValueError:
            parsed = None
    if parsed is None:
        return 0.0, 0.0
    return float(max((parsed - as_of).days, 0)), 1.0


class ValueModel:
    """Validated ``value-v1`` artifact with pure-Python inference."""

    def __init__(self, artifact: Mapping[str, Any]):
        if not isinstance(artifact, Mapping):
            raise ValueModelError("Le modèle doit être un objet JSON.")
        self.version = str(artifact.get("model_version") or "")
        if not self.version:
            raise ValueModelError("Le modèle ne déclare pas de model_version.")

        numeric = artifact.get("numeric")
        categorical = artifact.get("categorical")
        if not isinstance(numeric, Mapping) or not isinstance(categorical, Mapping):
            raise ValueModelError("Le modèle ne contient pas les blocs numeric/categorical.")

        features = tuple(numeric.get("features") or ())
        coefficients = tuple(numeric.get("coefficients") or ())
        if features != NUMERIC_FEATURES:
            raise ValueModelError("Les variables numériques du modèle ne respectent pas le contrat.")
        if len(coefficients) != len(features):
            raise ValueModelError("Longueur des coefficients numériques invalide.")
        self._numeric_coefficients = tuple(self._float(value, "coefficient numérique") for value in coefficients)
        self._medians = self._mapping(numeric.get("medians"), features, "médianes")
        self._means = self._mapping(numeric.get("means"), features, "moyennes")
        self._scales = self._mapping(numeric.get("scales"), features, "écarts-types")
        if any(scale == 0 for scale in self._scales.values()):
            raise ValueModelError("Un écart-type du modèle est nul.")

        cat_features = tuple(categorical.get("features") or ())
        if cat_features != CATEGORICAL_FEATURES:
            raise ValueModelError("Les variables catégorielles du modèle ne respectent pas le contrat.")
        raw_categories = categorical.get("categories")
        raw_cat_coefficients = categorical.get("coefficients")
        if not isinstance(raw_categories, Mapping) or not isinstance(raw_cat_coefficients, Mapping):
            raise ValueModelError("Le modèle ne contient pas les catégories/coefficients.")
        self._category_coefficients: dict[str, dict[str, float]] = {}
        for feature in CATEGORICAL_FEATURES:
            values = raw_categories.get(feature)
            weights = raw_cat_coefficients.get(feature)
            if not isinstance(values, list) or not isinstance(weights, list) or len(values) != len(weights):
                raise ValueModelError(f"Catégories ou coefficients invalides pour {feature}.")
            self._category_coefficients[feature] = {
                str(value): self._float(weight, f"coefficient {feature}")
                for value, weight in zip(values, weights)
            }

        self.intercept = self._float(artifact.get("intercept"), "intercept")
        if self.intercept is None:
            raise ValueModelError("Intercept du modèle manquant.")

    @staticmethod
    def _float(value: Any, label: str) -> float:
        number = _finite_number(value)
        if number is None:
            raise ValueModelError(f"Valeur numérique invalide pour {label}.")
        return number

    @classmethod
    def _mapping(cls, raw: Any, features: tuple[str, ...], label: str) -> dict[str, float]:
        if not isinstance(raw, Mapping):
            raise ValueModelError(f"Bloc {label} manquant.")
        result: dict[str, float] = {}
        for feature in features:
            value = _finite_number(raw.get(feature))
            if value is None:
                raise ValueModelError(f"{label} invalide pour {feature}.")
            result[feature] = value
        return result

    @classmethod
    def from_path(cls, path: Path | str | None = None) -> "ValueModel":
        model_path = Path(path) if path is not None else default_model_path()
        try:
            with model_path.open(encoding="utf-8") as handle:
                artifact = json.load(handle)
        except FileNotFoundError as error:
            raise ValueModelError(f"Modèle de valorisation introuvable : {model_path.name}.") from error
        except (OSError, json.JSONDecodeError) as error:
            raise ValueModelError("Le modèle de valorisation est illisible.") from error
        return cls(artifact)

    def predict_one(self, features: Mapping[str, Any], as_of: date) -> float | None:
        """Return the predicted fair value in euros, or ``None`` when inputs are insufficient."""
        values: dict[str, float] = {}
        for field in REQUIRED_NUMERIC_FIELDS:
            number = _finite_number(features.get(field))
            if number is None or number < 0:
                return None
            values[field] = number

        for field in NUMERIC_FEATURES:
            if field in values:
                continue
            if field in ("contract_days", "has_contract"):
                continue
            number = _finite_number(features.get(field))
            values[field] = self._medians[field] if number is None else number

        contract_days, has_contract = contract_features(features.get("contract_expiration"), as_of)
        values["contract_days"] = contract_days
        values["has_contract"] = has_contract

        score = self.intercept
        for feature, coefficient in zip(NUMERIC_FEATURES, self._numeric_coefficients):
            raw = values[feature]
            if not math.isfinite(raw):
                raw = self._medians[feature]
            standardized = (raw - self._means[feature]) / self._scales[feature]
            score += standardized * coefficient

        for feature in CATEGORICAL_FEATURES:
            key = category_value(feature, features.get(feature))
            score += self._category_coefficients[feature].get(key, 0.0)

        if not math.isfinite(score):
            return None
        try:
            fair_value = math.exp(score)
        except OverflowError:
            return None
        if not math.isfinite(fair_value) or fair_value < 0:
            return None
        return round(fair_value, 2)
