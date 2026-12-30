#!/usr/bin/env python
"""Compare the ``value-v1`` ridge regression with other estimators.

Every model gets the same players, the same features and the same five folds as
``train_value_model.py``, so that the figures can be read side by side.

Usage (from ``ml/``)::

    pip install xgboost
    python scripts/compare_value_models.py --input data/processed/players.csv --output reports/value_model_comparison.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold
from sklearn.pipeline import Pipeline

sys.path.insert(0, str(Path(__file__).resolve().parent))

from train_value_model import build_training_frame, make_pipeline, parse_reference_date  # noqa: E402


def candidates() -> dict[str, object]:
    models: dict[str, object] = {
        "median": DummyRegressor(strategy="median"),
        "ridge": Ridge(alpha=1.0),
        "random_forest": RandomForestRegressor(n_estimators=400, min_samples_leaf=2, max_features=0.4, n_jobs=-1, random_state=42),
        "gradient_boosting": GradientBoostingRegressor(n_estimators=500, learning_rate=0.04, max_depth=4, subsample=0.8, random_state=42),
    }
    try:
        from xgboost import XGBRegressor
    except ImportError:
        print("xgboost is not installed: skipped", file=sys.stderr)
    else:
        models["xgboost"] = XGBRegressor(n_estimators=600, learning_rate=0.03, max_depth=4, subsample=0.8, colsample_bytree=0.6, reg_lambda=2.0, random_state=42)
    return models


def evaluate(pipeline: Pipeline, frame: pd.DataFrame, target: pd.Series, folds: int) -> dict[str, float]:
    predictions, per_fold = np.zeros(len(frame)), []
    for train, test in KFold(n_splits=folds, shuffle=True, random_state=42).split(frame):
        fitted = clone(pipeline).fit(frame.iloc[train], target.iloc[train])
        predictions[test] = fitted.predict(frame.iloc[test])
        per_fold.append(r2_score(target.iloc[test], predictions[test]))
    actual, predicted = np.exp(target.to_numpy()), np.exp(predictions)
    relative = np.abs(predicted - actual) / actual
    ratio = predicted / actual
    return {
        "log_mae": round(float(mean_absolute_error(target, predictions)), 4),
        "log_rmse": round(float(math.sqrt(mean_squared_error(target, predictions))), 4),
        "log_r2": round(float(r2_score(target, predictions)), 4),
        "log_r2_fold_std": round(float(np.std(per_fold)), 4),
        "median_abs_percentage_error": round(float(np.median(relative)), 4),
        "within_20_percent": round(float(np.mean(relative <= 0.20)), 4),
        # how often the published range, from half to twice the estimate, holds the market value
        "within_factor_2": round(float(np.mean((ratio >= 0.5) & (ratio <= 2))), 4),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--folds", type=int, default=5)
    parser.add_argument("--reference-date", type=parse_reference_date, default="2026-12-28")
    args = parser.parse_args()

    frame, target = build_training_frame(pd.read_csv(args.input), args.reference_date)
    results = {}
    for name, model in candidates().items():
        pipeline = make_pipeline(1.0)
        pipeline.steps[-1] = ("model", model)
        results[name] = evaluate(pipeline, frame, target, args.folds)
        print(f"{name:18}", results[name])
    if args.output:
        report = {"rows": len(frame), "folds": args.folds, "reference_date": args.reference_date.isoformat(), "models": results}
        args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
