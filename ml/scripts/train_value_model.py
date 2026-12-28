#!/usr/bin/env python
"""Train the ``value-v1`` Fair Value baseline and write its JSON artifact.

The model predicts ``log(market_value_eur)`` from age, contract term, playing time,
per-90 statistics, position and club/league context. The current market value is
never used as an input, so the backend can compare the prediction with the observed
value to derive a market signal.

Usage (from ``ml/``)::

    python scripts/train_value_model.py --input data/processed/players.csv
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.value_model import (  # noqa: E402
    CATEGORICAL_FEATURES,
    MODEL_VERSION,
    NUMERIC_FEATURES,
    REQUIRED_NUMERIC_FIELDS,
    STAT_FIELDS,
    category_value,
    contract_features,
    default_model_path,
)

REQUIRED_SOURCE_COLUMNS = {
    "birth_date",
    "market_value_eur",
    "height_cm",
    "contract_expiration",
    "position",
    "sub_position",
    "foot",
    "league",
    "club_id",
    *[field for field in REQUIRED_NUMERIC_FIELDS if field != "age"],
}


def _finite(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _age_years(value: Any, reference: date) -> float | None:
    """Whole years at ``reference``, matching Java ``Period.between(...).getYears()``."""
    if value is None or not isinstance(value, str) or not value.strip():
        return None
    try:
        birth = date.fromisoformat(value.strip()[:10])
    except ValueError:
        return None
    years = reference.year - birth.year
    if (reference.month, reference.day) < (birth.month, birth.day):
        years -= 1
    return float(years) if years >= 0 else None


def build_training_frame(players: pd.DataFrame, reference: date) -> tuple[pd.DataFrame, pd.Series]:
    missing = sorted(REQUIRED_SOURCE_COLUMNS.difference(players.columns))
    if missing:
        raise ValueError(f"players.csv is missing columns: {missing}")

    numeric_rows: list[dict[str, float]] = []
    categorical_rows: list[dict[str, str]] = []
    targets: list[float] = []

    for row in players.to_dict(orient="records"):
        target = _finite(row.get("market_value_eur"))
        if target is None or target <= 0:
            continue

        age = _age_years(row.get("birth_date"), reference)
        contract_days, has_contract = contract_features(
            row.get("contract_expiration") if pd.notna(row.get("contract_expiration")) else None,
            reference,
        )
        features: dict[str, float] = {
            "age": age if age is not None else math.nan,
            "height_cm": _finite(row.get("height_cm")) if pd.notna(row.get("height_cm")) else math.nan,
            "contract_days": contract_days,
            "has_contract": has_contract,
        }
        for field in ("minutes", *STAT_FIELDS):
            value = _finite(row.get(field))
            features[field] = value if value is not None and value >= 0 else math.nan

        if any(
            not math.isfinite(features[field]) or features[field] < 0
            for field in ("age", "minutes", *STAT_FIELDS)
        ):
            continue

        numeric_rows.append({feature: features[feature] for feature in NUMERIC_FEATURES})
        categorical_rows.append(
            {
                feature: category_value(
                    feature,
                    row.get(feature) if pd.notna(row.get(feature)) else None,
                )
                for feature in CATEGORICAL_FEATURES
            }
        )
        targets.append(math.log(target))

    if not numeric_rows:
        raise ValueError("No complete player rows available to train the Fair Value model.")

    frame = pd.concat(
        [
            pd.DataFrame(numeric_rows, columns=list(NUMERIC_FEATURES)),
            pd.DataFrame(categorical_rows, columns=list(CATEGORICAL_FEATURES)),
        ],
        axis=1,
    )
    return frame, pd.Series(targets, name="log_market_value_eur")


def make_pipeline(alpha: float) -> Pipeline:
    numeric = Pipeline(
        [
            ("impute", SimpleImputer(strategy="median", keep_empty_features=True)),
            ("scale", StandardScaler()),
        ]
    )
    categorical = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    return Pipeline(
        [
            (
                "preprocess",
                ColumnTransformer(
                    [
                        ("numeric", numeric, list(NUMERIC_FEATURES)),
                        ("categorical", categorical, list(CATEGORICAL_FEATURES)),
                    ],
                    remainder="drop",
                ),
            ),
            ("model", Ridge(alpha=alpha)),
        ]
    )


def cross_validate(frame: pd.DataFrame, target: pd.Series, *, alpha: float, folds: int) -> dict[str, float]:
    n_splits = max(2, min(folds, len(frame)))
    predictions = np.zeros(len(frame), dtype=float)
    splitter = KFold(n_splits=n_splits, shuffle=True, random_state=42)
    for train_index, test_index in splitter.split(frame):
        pipeline = make_pipeline(alpha)
        pipeline.fit(frame.iloc[train_index], target.iloc[train_index])
        predictions[test_index] = pipeline.predict(frame.iloc[test_index])

    actual_euros = np.exp(target.to_numpy())
    predicted_euros = np.exp(predictions)
    relative_error = np.abs(predicted_euros - actual_euros) / actual_euros
    return {
        "folds": int(n_splits),
        "log_mae": round(float(mean_absolute_error(target, predictions)), 4),
        "log_rmse": round(float(math.sqrt(mean_squared_error(target, predictions))), 4),
        "log_r2": round(float(r2_score(target, predictions)), 4),
        "median_abs_percentage_error": round(float(np.median(relative_error)), 4),
        "within_20_percent": round(float(np.mean(relative_error <= 0.20)), 4),
    }


def fit_artifact(frame: pd.DataFrame, target: pd.Series, *, alpha: float) -> dict[str, Any]:
    pipeline = make_pipeline(alpha)
    pipeline.fit(frame, target)
    preprocessor: ColumnTransformer = pipeline.named_steps["preprocess"]
    numeric_pipeline: Pipeline = preprocessor.named_transformers_["numeric"]
    encoder: OneHotEncoder = preprocessor.named_transformers_["categorical"]
    model: Ridge = pipeline.named_steps["model"]

    imputer: SimpleImputer = numeric_pipeline.named_steps["impute"]
    scaler: StandardScaler = numeric_pipeline.named_steps["scale"]
    numeric_count = len(NUMERIC_FEATURES)
    numeric_coefficients = [float(value) for value in model.coef_[:numeric_count]]
    categorical_coefficients = model.coef_[numeric_count:]

    categories: dict[str, list[str]] = {}
    coefficients: dict[str, list[float]] = {}
    offset = 0
    for feature, raw_categories in zip(CATEGORICAL_FEATURES, encoder.categories_):
        values = [str(value) for value in raw_categories]
        width = len(values)
        categories[feature] = values
        coefficients[feature] = [
            float(value) for value in categorical_coefficients[offset : offset + width]
        ]
        offset += width

    return {
        "model_version": MODEL_VERSION,
        "intercept": float(model.intercept_),
        "numeric": {
            "features": list(NUMERIC_FEATURES),
            "coefficients": numeric_coefficients,
            "medians": {
                feature: float(value) for feature, value in zip(NUMERIC_FEATURES, imputer.statistics_)
            },
            "means": {
                feature: float(value) for feature, value in zip(NUMERIC_FEATURES, scaler.mean_)
            },
            "scales": {
                feature: float(value) for feature, value in zip(NUMERIC_FEATURES, scaler.scale_)
            },
        },
        "categorical": {
            "features": list(CATEGORICAL_FEATURES),
            "categories": categories,
            "coefficients": coefficients,
        },
    }


def parse_reference_date(value: str | None) -> date:
    if value is None:
        return datetime.now(timezone.utc).date()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise argparse.ArgumentTypeError("reference date must use YYYY-MM-DD")
    return date.fromisoformat(value)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        default=ML_ROOT / "data" / "processed" / "players.csv",
        help="prepared players.csv produced by the preparation notebook",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=default_model_path(),
        help="destination JSON artifact (default: ml/models/value-v1.json)",
    )
    parser.add_argument("--alpha", type=float, default=1.0, help="ridge regularization strength")
    parser.add_argument("--folds", type=int, default=5, help="cross-validation folds")
    parser.add_argument(
        "--reference-date",
        type=parse_reference_date,
        default=None,
        help="date used to derive age and contract term (default: today UTC)",
    )
    args = parser.parse_args()

    if not math.isfinite(args.alpha) or args.alpha <= 0:
        parser.error("--alpha must be a positive finite number")
    if args.folds < 2:
        parser.error("--folds must be at least 2")

    reference = args.reference_date or parse_reference_date(None)
    players = pd.read_csv(args.input)
    frame, target = build_training_frame(players, reference)
    metrics = cross_validate(frame, target, alpha=args.alpha, folds=args.folds)
    artifact = fit_artifact(frame, target, alpha=args.alpha)
    artifact.update(
        {
            "trained_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
            "reference_date": reference.isoformat(),
            "training_rows": int(len(frame)),
            "features": {
                "numeric": list(NUMERIC_FEATURES),
                "categorical": list(CATEGORICAL_FEATURES),
            },
            "metrics": metrics,
        }
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(artifact, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {args.output} ({args.output.stat().st_size} bytes)")
    print(f"Training rows: {len(frame)} · reference date: {reference.isoformat()}")
    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
