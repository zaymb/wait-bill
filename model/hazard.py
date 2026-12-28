"""Discrete-time hazard model of how long a listed pet waits for adoption.

PetFinder.my's AdoptionSpeed label is interval-censored waiting time:

    0  adopted the day it was listed
    1  adopted in days 1-7
    2  adopted in days 8-30
    3  adopted in days 31-90
    4  still not adopted after 100 days

Instead of treating that as five unordered classes, each pet is expanded into one
row per interval it was still waiting in, and a single binary model learns the
hazard: the chance of being adopted in interval k given it was not adopted before.
Multiplying the hazards back out gives a survival curve, and from that the number
of days of care the pet is expected to need.
"""
from __future__ import annotations

import numpy as np

N_INTERVALS = 4  # hazards are modelled for intervals 0..3; class 4 is "survived all four"

# Representative day within each interval, and the horizon for class 4. Used only
# to turn the distribution into expected days of care within the first 100 days.
INTERVAL_MID_DAYS = [0.0, 4.0, 19.0, 60.5]
HORIZON_DAYS = 100.0


def expand(X: np.ndarray, speed: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Person-period expansion. Returns (X with interval column, y, source row index)."""
    rows, ys, src = [], [], []
    for i, s in enumerate(speed):
        last = min(int(s), N_INTERVALS - 1)
        for k in range(last + 1):
            rows.append(np.append(X[i], float(k)))
            ys.append(1 if (k == s and s < N_INTERVALS) else 0)
            src.append(i)
    return np.asarray(rows, dtype=np.float64), np.asarray(ys), np.asarray(src)


def with_interval(X: np.ndarray, k: int) -> np.ndarray:
    return np.hstack([X, np.full((len(X), 1), float(k))])


def hazards(model, X: np.ndarray) -> np.ndarray:
    """(n, 4) matrix of P(adopted in interval k | still waiting at k)."""
    return np.column_stack(
        [model.predict_proba(with_interval(X, k))[:, 1] for k in range(N_INTERVALS)]
    )


def distribution(h: np.ndarray) -> np.ndarray:
    """(n, 5) matrix of P(AdoptionSpeed = c) from an (n, 4) hazard matrix."""
    surv = np.cumprod(1.0 - h, axis=1)
    before = np.hstack([np.ones((len(h), 1)), surv[:, :-1]])
    return np.hstack([before * h, surv[:, -1:]])


def expected_days(p: np.ndarray) -> np.ndarray:
    """Expected days in care within the first HORIZON_DAYS days after listing."""
    days = np.asarray(INTERVAL_MID_DAYS + [HORIZON_DAYS])
    return p @ days
