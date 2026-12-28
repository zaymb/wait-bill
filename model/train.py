"""Train, validate and export the wait-time model.

    uv run python model/train.py --data data/petfinder-adoption-prediction/train/train.csv
    uv run python model/train.py --synthetic        # pipeline check on stand-in rows

Validation is 5-fold grouped by RescuerID: one rescuer's listings look alike, so
letting them straddle train and validation folds would flatter the model.

The export (model.json) holds the tree structure and two frequency tables and no
training rows. It is evaluated in the browser by web/js/model.js.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import cohen_kappa_score, log_loss
from sklearn.model_selection import GroupKFold

import features as F
import hazard as H

ROOT = Path(__file__).resolve().parent.parent
PARAMS = dict(max_iter=150, learning_rate=0.06, max_leaf_nodes=24, min_samples_leaf=40,
              l2_regularization=1.0, early_stopping=False, random_state=0)


def fit(X: np.ndarray, speed: np.ndarray) -> HistGradientBoostingClassifier:
    Xe, ye, _ = H.expand(X, speed)
    return HistGradientBoostingClassifier(**PARAMS).fit(Xe, ye)


def cross_validate(df: pd.DataFrame) -> dict:
    speed = df["AdoptionSpeed"].to_numpy()
    oof = np.zeros((len(df), 5))
    prior = np.zeros((len(df), 5))
    for tr, va in GroupKFold(n_splits=5).split(df, speed, df["RescuerID"]):
        lookups = F.fit_lookups(df.iloc[tr])
        model = fit(F.featurize(df.iloc[tr], lookups), speed[tr])
        oof[va] = H.distribution(H.hazards(model, F.featurize(df.iloc[va], lookups)))
        prior[va] = np.bincount(speed[tr], minlength=5) / len(tr)

    labels = list(range(5))
    not_adopted = (speed == 4).astype(float)
    bins = np.clip((oof[:, 4] * 10).astype(int), 0, 9)
    reliability = [
        {"bin": f"{b / 10:.1f}-{(b + 1) / 10:.1f}", "n": int((bins == b).sum()),
         "predicted": float(oof[bins == b, 4].mean()), "observed": float(not_adopted[bins == b].mean())}
        for b in range(10) if (bins == b).any()
    ]
    actual_days = np.asarray(H.INTERVAL_MID_DAYS + [H.HORIZON_DAYS])[speed]
    return {
        "n": int(len(df)),
        "log_loss": float(log_loss(speed, oof, labels=labels)),
        "log_loss_class_prior": float(log_loss(speed, prior, labels=labels)),
        "qwk_argmax": float(cohen_kappa_score(speed, oof.argmax(1), weights="quadratic")),
        "brier_not_adopted_100d": float(np.mean((oof[:, 4] - not_adopted) ** 2)),
        "brier_not_adopted_100d_prior": float(np.mean((prior[:, 4] - not_adopted) ** 2)),
        "days_mae": float(np.mean(np.abs(H.expected_days(oof) - actual_days))),
        "days_mae_prior": float(np.mean(np.abs(H.expected_days(prior) - actual_days))),
        "reliability_not_adopted_100d": reliability,
    }


def export(model: HistGradientBoostingClassifier, lookups: dict, metrics: dict, source: str) -> dict:
    """Flatten sklearn's trees into plain arrays a 40-line JS loop can walk."""
    trees = []
    for (predictor,) in model._predictors:
        n = predictor.nodes
        if n["is_categorical"].any():
            raise ValueError("categorical splits are not supported by the JS evaluator")
        trees.append({
            "feature": n["feature_idx"].astype(int).tolist(),
            "threshold": n["num_threshold"].astype(float).tolist(),
            "left": n["left"].astype(int).tolist(),
            "right": n["right"].astype(int).tolist(),
            "leaf": n["is_leaf"].astype(int).tolist(),
            "value": n["value"].astype(float).tolist(),
        })
    return {
        "source": source,
        "features": F.FEATURES + ["interval"],
        "mixed_breed_code": F.MIXED_BREED,
        "n_intervals": H.N_INTERVALS,
        "interval_mid_days": H.INTERVAL_MID_DAYS,
        "horizon_days": H.HORIZON_DAYS,
        "baseline": float(np.ravel(model._baseline_prediction)[0]),
        "trees": trees,
        "lookups": lookups,
        "cv": metrics,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path)
    ap.add_argument("--synthetic", action="store_true")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()

    if args.synthetic:
        import synth
        df, source = synth.make(), "SYNTHETIC stand-in rows: scores are meaningless"
        out = args.out or ROOT / "model" / "out-synth"
        parity_dir = ROOT / "model" / "out-synth"
    else:
        if not args.data:
            ap.error("pass --data <train.csv> or --synthetic")
        df, source = pd.read_csv(args.data), "PetFinder.my Adoption Prediction train.csv"
        out = args.out or ROOT / "web" / "model"
        # Parity rows are raw competition rows: they stay in an ignored folder and
        # never go next to the deployed model.
        parity_dir = ROOT / "model" / "out"
    out.mkdir(parents=True, exist_ok=True)
    parity_dir.mkdir(parents=True, exist_ok=True)

    metrics = cross_validate(df)
    lookups = F.fit_lookups(df)
    X = F.featurize(df, lookups)
    model = fit(X, df["AdoptionSpeed"].to_numpy())
    (out / "model.json").write_text(json.dumps(export(model, lookups, metrics, source)))

    # Rows for the JS parity check: raw inputs plus what Python computed for them.
    sample = df.sample(min(300, len(df)), random_state=1)
    Xs = F.featurize(sample, lookups)
    p = H.distribution(H.hazards(model, Xs))
    parity = [
        {"raw": {k: (None if pd.isna(v) else v) for k, v in row.items()},
         "features": Xs[i].tolist(), "dist": p[i].tolist(), "days": float(H.expected_days(p[i:i + 1])[0])}
        for i, row in enumerate(sample[F.RAW_COLUMNS].to_dict("records"))
    ]
    (parity_dir / "parity.json").write_text(json.dumps(parity, default=lambda o: o.item()))

    print(source)
    print(json.dumps({k: v for k, v in metrics.items() if not isinstance(v, list)}, indent=2))
    size_kb = (out / "model.json").stat().st_size / 1024
    print(f"model.json {size_kb:.0f} KB, {len(model._predictors)} trees -> {out}")


if __name__ == "__main__":
    main()
