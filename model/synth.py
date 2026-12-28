"""Stand-in rows with the same columns as PetFinder.my's train.csv.

For exercising the pipeline before the real competition data is available. The
relationships below are invented, so any score computed on these rows is meaningless
and must never be quoted.

    uv run python model/synth.py            # writes model/out-synth/train.csv
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).parent / "out-synth"

_WORDS = (
    "friendly playful rescued healthy loving shy needs home vaccinated found street "
    "kitten puppy calm active good with kids please adopt contact sweet gentle"
).split()


def make(n: int = 6000, seed: int = 7) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    type_ = rng.choice([1, 2], n)
    age = np.minimum(rng.gamma(1.2, 9.0, n).astype(int), 180)
    breed1 = np.where(rng.random(n) < 0.6, 307, rng.integers(1, 306, n))
    breed2 = np.where(rng.random(n) < 0.25, rng.integers(1, 306, n), 0)
    health = rng.choice([1, 2, 3], n, p=[0.9, 0.08, 0.02])
    photos = rng.poisson(3.5, n)
    words = rng.poisson(45, n)
    desc = [" ".join(rng.choice(_WORDS, w)) for w in words]
    # A made-up latent "slow to adopt" score, cut into the five speed classes.
    slow = (
        0.035 * age + 0.5 * (breed1 == 307) + 0.7 * (health - 1)
        - 0.12 * np.minimum(photos, 8) - 0.004 * np.minimum(words, 120)
        + rng.normal(0, 1.2, n)
    )
    speed = np.digitize(slow, np.quantile(slow, [0.03, 0.24, 0.51, 0.73]))
    return pd.DataFrame({
        "Type": type_,
        "Name": np.where(rng.random(n) < 0.9, "Pet", ""),
        "Age": age,
        "Breed1": breed1,
        "Breed2": breed2,
        "Gender": rng.choice([1, 2, 3], n, p=[0.37, 0.48, 0.15]),
        "Color1": rng.integers(1, 8, n),
        "Color2": rng.choice([0, 2, 5, 7], n),
        "Color3": rng.choice([0, 0, 0, 7], n),
        "MaturitySize": rng.choice([1, 2, 3, 4], n, p=[0.23, 0.68, 0.085, 0.005]),
        "FurLength": rng.choice([1, 2, 3], n, p=[0.59, 0.36, 0.05]),
        "Vaccinated": rng.choice([1, 2, 3], n, p=[0.39, 0.48, 0.13]),
        "Dewormed": rng.choice([1, 2, 3], n, p=[0.56, 0.32, 0.12]),
        "Sterilized": rng.choice([1, 2, 3], n, p=[0.21, 0.67, 0.12]),
        "Health": health,
        "Quantity": np.where(rng.random(n) < 0.77, 1, rng.integers(2, 8, n)),
        "Fee": np.where(rng.random(n) < 0.84, 0, rng.integers(10, 400, n)),
        "State": rng.choice([41326, 41401, 41327, 41336, 41330], n),
        "RescuerID": [f"r{rng.integers(0, 1500):04d}" for _ in range(n)],
        "VideoAmt": rng.choice([0, 0, 0, 0, 1], n),
        "Description": desc,
        "PetID": [f"s{i:05d}" for i in range(n)],
        "PhotoAmt": photos.astype(float),
        "AdoptionSpeed": speed,
    })


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make().to_csv(OUT / "train.csv", index=False)
    print(f"wrote {OUT / 'train.csv'} (synthetic stand-in, not competition data)")
