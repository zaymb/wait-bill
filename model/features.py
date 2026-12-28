"""Feature construction for the wait-time model.

Every feature here is recomputed in the browser by web/js/model.js, so each one is
kept simple enough to reproduce exactly in JavaScript. web/test/parity.mjs checks
that the two implementations agree on real rows; change them together.
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd

# Breed1 code PetFinder.my uses for "Mixed Breed".
MIXED_BREED = 307

# Words are runs of anything except these four ASCII characters. Python's and
# JavaScript's ideas of Unicode whitespace differ, so the definition is ASCII-only.
_WORD = re.compile(r"[^ \t\n\r]+")

FEATURES = [
    "type",
    "age",
    "gender",
    "maturity_size",
    "fur_length",
    "vaccinated",
    "dewormed",
    "sterilized",
    "health",
    "quantity",
    "fee",
    "photo_amt",
    "video_amt",
    "color1",
    "n_colors",
    "mixed_breed",
    "breed1_freq",
    "state_freq",
    "has_name",
    "desc_chars",
    "desc_words",
]

RAW_COLUMNS = [
    "Type", "Name", "Age", "Breed1", "Breed2", "Gender", "Color1", "Color2",
    "Color3", "MaturitySize", "FurLength", "Vaccinated", "Dewormed", "Sterilized",
    "Health", "Quantity", "Fee", "State", "VideoAmt", "PhotoAmt", "Description",
]


def _text(value) -> str:
    return "" if value is None or (isinstance(value, float) and np.isnan(value)) else str(value)


def fit_lookups(df: pd.DataFrame) -> dict:
    """Frequency tables learned from training rows only."""
    n = len(df)
    return {
        "breed1_freq": {str(int(k)): v / n for k, v in df["Breed1"].value_counts().items()},
        "state_freq": {str(int(k)): v / n for k, v in df["State"].value_counts().items()},
    }


def featurize_row(row: dict, lookups: dict) -> list[float]:
    name = _text(row.get("Name")).strip()
    desc = _text(row.get("Description"))
    breed1, breed2 = int(row["Breed1"]), int(row["Breed2"])
    colors = [int(row["Color1"]), int(row["Color2"]), int(row["Color3"])]
    mixed = breed1 == MIXED_BREED or (breed2 != 0 and breed2 != breed1)
    return [
        float(row["Type"]),
        float(row["Age"]),
        float(row["Gender"]),
        float(row["MaturitySize"]),
        float(row["FurLength"]),
        float(row["Vaccinated"]),
        float(row["Dewormed"]),
        float(row["Sterilized"]),
        float(row["Health"]),
        float(row["Quantity"]),
        float(row["Fee"]),
        float(row["PhotoAmt"]),
        float(row["VideoAmt"]),
        float(colors[0]),
        float(sum(1 for c in colors if c != 0)),
        1.0 if mixed else 0.0,
        float(lookups["breed1_freq"].get(str(breed1), 0.0)),
        float(lookups["state_freq"].get(str(int(row["State"])), 0.0)),
        1.0 if name else 0.0,
        float(len(desc)),
        float(len(_WORD.findall(desc))),
    ]


def featurize(df: pd.DataFrame, lookups: dict) -> np.ndarray:
    rows = df[RAW_COLUMNS].to_dict("records")
    return np.asarray([featurize_row(r, lookups) for r in rows], dtype=np.float64)
