# Fair Value model (`value-v1`)

`POST /value/predict` implements the internal contract in `docs/api/ml-service.yaml`.
The endpoint scores up to 100 players per request; the Spring Boot backend calls it
best-effort and derives the `UNDERVALUED` / `FAIR` / `OVERVALUED` signal from the
prediction and the player's current Transfermarkt value.

## Approach

- **Target**: `log(market_value_eur)`, trained on the 1 702 rows of
  `ml/data/processed/players.csv` that have complete FBref per-90 statistics.
  Rows without complete age/playing-time/stat inputs are skipped at training and omitted
  from predictions at serving time instead of being imputed with synthetic values.
- **Inputs**: `age`, `height_cm`, remaining `contract_days` (clipped at 0) and
  `has_contract`, `minutes`, eight per-90 statistics (`goals`, `assists`, `xg`,
  `prog_passes`, `prog_carries`, `tackles`, `interceptions`, `dribbles`),
  plus `position`, `sub_position`, `foot`, `league` and `club_id`.
  `market_value_eur` is never sent by the backend and is never a feature, which avoids
  target leakage.
- **Preprocessing**: median imputation and standardisation for numeric features,
  one-hot encoding for categorical features (missing values use a dedicated
  `__missing__` category; unseen categories receive a zero contribution).
- **Estimator**: ridge regression (`alpha = 1.0`) on standardised features.
  The artifact is plain JSON (`ml/models/value-v1.json`) so inference is pure Python,
  deterministic, and auditable without pickles.
- **Reference date**: age and contract term are derived from a reference date matching
  the serving clock (UTC). Retrain the artifact when the player snapshot or date changes
  materially.

## Training and evaluation

From `ml/`:

```bash
python scripts/train_value_model.py \
  --input data/processed/players.csv \
  --output models/value-v1.json
```

The current committed artifact was trained with reference date `2026-12-28` on
1 702 players. Five-fold shuffled cross-validation (`random_state = 42`) gives:

| Metric | Value |
| --- | ---: |
| Log MAE | 0.4086 |
| Log RMSE | 0.5148 |
| Log R² | 0.8286 |
| Median absolute percentage error (€) | 33.31 % |
| Predictions within ±20 % | 29.79 % |

These are baseline indicators, not a claim of exact transfer valuations. The model is
typically wrong by a third, so the backend reads its estimate as a range, from half to twice
the value (`FAIR_VALUE_MARGIN = 2`), and only speaks when the market value is outside it. Players
without complete features stay unenriched (`fairValue` / `signal` omitted).

## Serving behavior

- Predictions are returned with `model_version: value-v1`; unknown response fields are
  ignored by the backend.
- If the artifact is missing or invalid, the endpoint returns `503` and the backend
  keeps serving players without Fair Value fields.
- Invalid payloads return `422`; non-finite, negative or overflowing model outputs are
  omitted.
