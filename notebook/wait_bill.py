# %% [markdown]
# # The wait bill: predicting how long a shelter animal waits, and what that costs
#
# This notebook is the data science behind a fundraising page for PetFinder.my shelters
# and rescuers. The page turns each listed animal into a sized request: a predicted
# number of days in care, a daily cost, and a bill donors can cover a day, a week or a
# month at a time. Animals are sorted longest predicted wait first.
#
# What the notebook does, in order:
#
# 1. Reads the adoption profiles and looks at what goes with long waits.
# 2. Builds a discrete-time hazard model of waiting time and validates it with every
#    rescuer held out whole.
# 3. Compares it with three baselines.
# 4. Tests the three things the product needs from it: calibrated probabilities, a
#    ranking that finds the long waits, and bills that add up over a shelter.
# 5. Shows where it is wrong.
# 6. Estimates funds raised and running cost per 1,000 visitors.
# 7. Exports the model as a JSON file a browser can evaluate, and checks the export.
#
# What it finds, with every rescuer held out whole:
#
# - Log loss over the five waiting bands is 1.359 against 1.467 for the class prior,
#   and the model separates "still waiting at 100 days" with an AUC of 0.75.
# - Its probabilities are calibrated: in every tenth of predicted probability with 100
#   or more animals, the observed rate is within 0.04 of the prediction.
# - The third of animals it ranks longest are still waiting at 100 days half the time.
#   In the third it ranks shortest, one in nine is.
# - The bill for a random roster of 16 animals is off by 13% at the median. For a real
#   rescuer the model has never seen it is off by 21% at the median and far more for
#   some, which is why the product pays for real days and never for predicted ones.
#   A correction learned from the days a shelter's own animals have spent in care
#   brings it to 17% after a simulated year of listing, and does nothing in the first
#   two months.
# - Running cost is zero. At one giver per hundred visitors, 1,000 visitors send about
#   RM 440 to shelters.
#
# No raw profile rows are printed. Everything shown is an aggregate.
#
# The figures quoted in the text are from the run that trained the model shipped in the
# demo (scikit-learn 1.10.0). Under another scikit-learn version the trees come out
# slightly different, so a table below can differ from the sentence beside it in the
# third decimal. The first code cell prints the versions this run used.

# %%
import json
import re
import time
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import cohen_kappa_score, log_loss, roc_auc_score
from sklearn.model_selection import GroupKFold, KFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

T0 = time.time()
import sklearn
print(f"scikit-learn {sklearn.__version__}, numpy {np.__version__}, pandas {pd.__version__}")
pd.set_option("display.float_format", lambda v: f"{v:,.3f}")
plt.rcParams.update({"figure.figsize": (7, 3.6), "axes.spines.top": False, "axes.spines.right": False,
                     "axes.grid": True, "grid.alpha": 0.25, "font.size": 10})
INK, ACCENT, SOFT = "#1d2a3a", "#b5452c", "#9aa3ad"


def find(relative: str) -> Path:
    """Locate a competition file on Kaggle or in a local checkout."""
    # Fixed depths only: a recursive search of the mounted competition folder walks tens
    # of thousands of image files and takes ten minutes.
    for root in (Path("/kaggle/input"), Path("../data"), Path("data")):
        if root.exists():
            for depth in range(4):
                hits = sorted(root.glob("*/" * depth + relative))
                if hits:
                    return hits[0]
    raise FileNotFoundError(relative)


df = pd.read_csv(find("petfinder-adoption-prediction/train/train.csv"))
speed = df["AdoptionSpeed"].to_numpy()
print(f"{len(df):,} profiles, {df['RescuerID'].nunique():,} rescuers")

# %% [markdown]
# ## 1. The label is a waiting time
#
# `AdoptionSpeed` is how long the animal waited, cut into five bands:
#
# | Value | Meaning |
# |---|---|
# | 0 | adopted the day it was listed |
# | 1 | adopted in days 1 to 7 |
# | 2 | adopted in days 8 to 30 |
# | 3 | adopted in days 31 to 90 |
# | 4 | not adopted after 100 days |
#
# Band 4 is censored: we know the animal was still waiting at 100 days and nothing
# after that. So every number of days below is days of care within the first 100.
# An animal in band 4 counts as 100, which is a floor on what it really cost.

# %%
BANDS = ["same day", "days 1-7", "days 8-30", "days 31-90", "waiting at 100"]
MID_DAYS = [0.0, 4.0, 19.0, 60.5]  # a representative day inside each of the first four bands
HORIZON = 100.0
DAYS = np.array(MID_DAYS + [HORIZON])
actual_days = DAYS[speed]

share = np.bincount(speed, minlength=5) / len(df)
fig, ax = plt.subplots()
ax.bar(BANDS, share, color=[INK] * 4 + [ACCENT])
for i, v in enumerate(share):
    ax.text(i, v + 0.005, f"{v:.0%}", ha="center")
ax.set_ylabel("share of profiles")
ax.set_title("How long animals waited")
plt.show()
print(f"mean days in care within the first 100: {actual_days.mean():.1f}")

# %% [markdown]
# More than a quarter of animals are still waiting at 100 days. Those are the ones a
# page sorted by popularity never shows, and the ones this product puts first.
#
# ## 2. What goes with a long wait
#
# Share still waiting at 100 days, by a few things a rescuer controls and a few they
# do not.

# %%
def waiting_rate(key: pd.Series, title: str, ax) -> None:
    table = pd.DataFrame({"key": key, "waiting": speed == 4}).groupby("key", observed=True)["waiting"].agg(["mean", "size"])
    ax.bar(table.index.astype(str), table["mean"], color=INK)
    for i, (m, n) in enumerate(zip(table["mean"], table["size"])):
        ax.text(i, m + 0.01, f"{m:.0%}\nn={n:,}", ha="center", fontsize=8)
    ax.set_ylim(0, 0.75)
    ax.set_title(title, fontsize=10)


age_band = pd.cut(df["Age"], [-1, 2, 6, 12, 36, 1000], labels=["0-2 mo", "3-6 mo", "7-12 mo", "1-3 yr", "3 yr+"])
photo_band = pd.cut(df["PhotoAmt"], [-1, 0, 2, 5, 100], labels=["none", "1-2", "3-5", "6+"])
fig, axes = plt.subplots(2, 3, figsize=(12, 6.2), sharey=True)
waiting_rate(df["Type"].map({1: "dog", 2: "cat"}), "Species", axes[0, 0])
waiting_rate(age_band, "Age when listed", axes[0, 1])
waiting_rate(photo_band, "Photos on the profile", axes[0, 2])
waiting_rate(df["Health"].map({1: "healthy", 2: "minor injury", 3: "serious injury"}), "Health", axes[1, 0])
waiting_rate(df["Sterilized"].map({1: "yes", 2: "no", 3: "not sure"}), "Sterilised", axes[1, 1])
waiting_rate(df["MaturitySize"].map({1: "small", 2: "medium", 3: "large", 4: "extra large"}), "Size at maturity", axes[1, 2])
axes[0, 0].set_ylabel("still waiting at 100 days")
axes[1, 0].set_ylabel("still waiting at 100 days")
plt.tight_layout()
plt.show()

# %% [markdown]
# Age and photos move the rate most. A profile with no photo waits far longer than one
# with three or more. Sterilised animals wait longer, and not only because they are
# older: the gap holds inside every age band. It may run backwards, with animals that
# stay long enough being the ones that get sterilised.
#
# ## 3. Features
#
# Twenty-one columns, all computable from a profile form in a few lines of JavaScript,
# because the same features are rebuilt in the visitor's browser. That rules out
# anything that needs a server: image embeddings, language models, rescuer history.
# The two frequency columns are learned from training rows only.

# %%
MIXED_BREED = 307  # PetFinder.my's Breed1 code for "Mixed Breed"
WORD = re.compile(r"[^ \t\n\r]+")
FEATURES = ["type", "age", "gender", "maturity_size", "fur_length", "vaccinated", "dewormed", "sterilized",
            "health", "quantity", "fee", "photo_amt", "video_amt", "color1", "n_colors", "mixed_breed",
            "breed1_freq", "state_freq", "has_name", "desc_chars", "desc_words"]
RAW = ["Type", "Name", "Age", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3", "MaturitySize",
       "FurLength", "Vaccinated", "Dewormed", "Sterilized", "Health", "Quantity", "Fee", "State", "VideoAmt",
       "PhotoAmt", "Description"]


def text(value) -> str:
    return "" if value is None or (isinstance(value, float) and np.isnan(value)) else str(value)


def fit_lookups(frame: pd.DataFrame) -> dict:
    n = len(frame)
    return {"breed1_freq": {str(int(k)): v / n for k, v in frame["Breed1"].value_counts().items()},
            "state_freq": {str(int(k)): v / n for k, v in frame["State"].value_counts().items()}}


def featurize_row(row: dict, lookups: dict) -> list:
    name, desc = text(row.get("Name")).strip(), text(row.get("Description"))
    breed1, breed2 = int(row["Breed1"]), int(row["Breed2"])
    colors = [int(row["Color1"]), int(row["Color2"]), int(row["Color3"])]
    mixed = breed1 == MIXED_BREED or (breed2 != 0 and breed2 != breed1)
    return [float(row["Type"]), float(row["Age"]), float(row["Gender"]), float(row["MaturitySize"]),
            float(row["FurLength"]), float(row["Vaccinated"]), float(row["Dewormed"]), float(row["Sterilized"]),
            float(row["Health"]), float(row["Quantity"]), float(row["Fee"]), float(row["PhotoAmt"]),
            float(row["VideoAmt"]), float(colors[0]), float(sum(c != 0 for c in colors)), float(mixed),
            lookups["breed1_freq"].get(str(breed1), 0.0), lookups["state_freq"].get(str(int(row["State"])), 0.0),
            float(bool(name)), float(len(desc)), float(len(WORD.findall(desc)))]


def featurize(frame: pd.DataFrame, lookups: dict) -> np.ndarray:
    return np.asarray([featurize_row(r, lookups) for r in frame[RAW].to_dict("records")], dtype=np.float64)

# %% [markdown]
# ## 4. The model: a hazard per band
#
# The five bands are ordered and the last one is censored. Treating them as five
# unrelated classes throws both facts away. Instead each animal becomes one row per
# band it was still waiting in, and one binary classifier learns the hazard: the chance
# of being adopted in band *k* given it had not been adopted before *k*. The band index
# is just another feature.
#
# Multiplying the hazards back out gives the probability of each band, the chance of
# still waiting at 100 days, and the expected days in care. An animal still waiting at
# 100 days contributes to all four hazards as "not adopted", which is exactly what we
# know about it.

# %%
N_INTERVALS = 4
PARAMS = dict(max_iter=150, learning_rate=0.06, max_leaf_nodes=24, min_samples_leaf=40,
              l2_regularization=1.0, early_stopping=False, random_state=0)


def expand(X: np.ndarray, y: np.ndarray):
    """One row per (animal, band it was still waiting in)."""
    rows, target = [], []
    for i, s in enumerate(y):
        for k in range(min(int(s), N_INTERVALS - 1) + 1):
            rows.append(np.append(X[i], float(k)))
            target.append(int(k == s and s < N_INTERVALS))
    return np.asarray(rows), np.asarray(target)


def hazards(model, X: np.ndarray) -> np.ndarray:
    return np.column_stack([model.predict_proba(np.hstack([X, np.full((len(X), 1), float(k))]))[:, 1]
                            for k in range(N_INTERVALS)])


def distribution(h: np.ndarray) -> np.ndarray:
    survive = np.cumprod(1.0 - h, axis=1)
    before = np.hstack([np.ones((len(h), 1)), survive[:, :-1]])
    return np.hstack([before * h, survive[:, -1:]])


def fit_hazard(X: np.ndarray, y: np.ndarray):
    Xe, ye = expand(X, y)
    model = HistGradientBoostingClassifier(**PARAMS).fit(Xe, ye)
    return lambda Xv: distribution(hazards(model, Xv))

# %% [markdown]
# ## 5. Validation: hold out whole rescuers
#
# One rescuer lists many animals, written the same way, from the same place, with the
# same camera. If their listings sit on both sides of a split the model is partly
# tested on rescuers it has already seen. A new shelter joining the product is a
# rescuer the model has never seen, so that is the case to measure.

# %%
per_rescuer = df["RescuerID"].value_counts()
print(f"{(per_rescuer >= 10).sum():,} of {len(per_rescuer):,} rescuers have 10 or more profiles; "
      f"they account for {per_rescuer[per_rescuer >= 10].sum() / len(df):.0%} of all profiles")
print(f"the 20 largest rescuers account for {per_rescuer.head(20).sum() / len(df):.0%}")


def fit_prior(X, y):
    p = np.bincount(y, minlength=5) / len(y)
    return lambda Xv: np.tile(p, (len(Xv), 1))


def fit_logistic(X, y):
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(np.log1p(X), y)
    return lambda Xv: model.predict_proba(np.log1p(Xv))


def fit_multiclass(X, y):
    return HistGradientBoostingClassifier(**PARAMS).fit(X, y).predict_proba


def out_of_fold(fitters: dict, splitter, groups=None, columns=None) -> dict:
    """Out-of-fold band probabilities for each fitter. Lookups are refit inside each fold."""
    oof = {name: np.zeros((len(df), 5)) for name in fitters}
    for train, valid in splitter.split(df, speed, groups):
        lookups = fit_lookups(df.iloc[train])
        Xt, Xv = featurize(df.iloc[train], lookups), featurize(df.iloc[valid], lookups)
        if columns is not None:
            Xt, Xv = Xt[:, columns], Xv[:, columns]
        for name, fitter in fitters.items():
            oof[name][valid] = fitter(Xt, speed[train])(Xv)
    return oof


def score(p: np.ndarray) -> dict:
    waiting = (speed == 4).astype(float)
    return {"log loss": log_loss(speed, p, labels=list(range(5))),
            "Brier, waiting at 100": np.mean((p[:, 4] - waiting) ** 2),
            "AUC, waiting at 100": roc_auc_score(waiting, p[:, 4]) if p[:, 4].std() > 0 else 0.5,
            "days MAE": np.mean(np.abs(p @ DAYS - actual_days)),
            "QWK": cohen_kappa_score(speed, p.argmax(1), weights="quadratic")}


grouped = GroupKFold(n_splits=5)
oof = out_of_fold({"class prior": fit_prior, "multinomial logistic": fit_logistic,
                   "boosted trees, 5 classes": fit_multiclass, "boosted trees, hazard": fit_hazard},
                  grouped, df["RescuerID"])
results = pd.DataFrame({name: score(p) for name, p in oof.items()}).T
# The class prior gives every animal in a fold the same answer, so it cannot rank or pick a band.
results.loc["class prior", ["AUC, waiting at 100", "QWK"]] = [0.5, 0.0]
results

# %% [markdown]
# Lower is better for log loss, Brier and days MAE; higher for AUC and QWK. QWK takes
# the single most likely band, which is not how the product uses the model, and is
# shown because it was the metric of the original PetFinder.my adoption competition.
#
# The hazard model and the plain five-class model use the same trees and the same
# features, so the difference between them is what modelling the bands as time buys.
# It shows in log loss, the measure of the whole five-band distribution. On the single
# question of who is still waiting at 100 days the two are tied.
#
# How much would a random split have flattered the model?

# %%
shuffled = out_of_fold({"hazard": fit_hazard}, KFold(n_splits=5, shuffle=True, random_state=0))
leak = pd.DataFrame({"rescuers held out whole": score(oof["boosted trees, hazard"]),
                     "random split": score(shuffled["hazard"])}).T
leak

# %% [markdown]
# The random split scores better on every measure, for no reason a new shelter would
# ever benefit from. All numbers from here on are from the rescuer-held-out folds.
#
# ## 6. Three things the product needs
#
# ### 6.1 Probabilities that mean what they say
#
# The page prints "62% chance of still waiting at 100 days" on a card. Of the animals
# given a number near 62%, about 62% should still be waiting.

# %%
p = oof["boosted trees, hazard"]
predicted_days = p @ DAYS
waiting = speed == 4

bins = np.clip((p[:, 4] * 10).astype(int), 0, 9)
reliability = pd.DataFrame({"predicted": p[:, 4], "observed": waiting, "bin": bins}).groupby("bin").agg(
    n=("observed", "size"), predicted=("predicted", "mean"), observed=("observed", "mean"))
reliability.index = [f"{b / 10:.1f}-{(b + 1) / 10:.1f}" for b in reliability.index]

fig, ax = plt.subplots(figsize=(4.6, 4.4))
ax.plot([0, 1], [0, 1], color=SOFT, lw=1)
big = reliability["n"] >= 100
ax.plot(reliability.loc[big, "predicted"], reliability.loc[big, "observed"], "o-", color=ACCENT)
ax.set_xlabel("predicted chance of still waiting at 100 days")
ax.set_ylabel("observed share")
ax.set_title("Reliability, bins of 100 or more animals")
plt.show()
reliability

# %% [markdown]
# ### 6.2 A ranking that finds the long waits
#
# The page is sorted by predicted days. Split the held-out animals into tenths by
# prediction and look at what actually happened in each.

# %%
decile = pd.qcut(predicted_days, 10, labels=False, duplicates="drop")
by_decile = pd.DataFrame({"decile": decile + 1, "predicted days": predicted_days, "actual days": actual_days,
                          "still waiting at 100": waiting}).groupby("decile").mean()

fig, ax = plt.subplots()
ax.plot(by_decile.index, by_decile["predicted days"], "o-", color=SOFT, label="predicted")
ax.plot(by_decile.index, by_decile["actual days"], "o-", color=ACCENT, label="actual")
ax.set_xlabel("tenth of animals, shortest predicted wait to longest")
ax.set_ylabel("days in care, first 100")
ax.legend(frameon=False)
plt.show()

third = pd.qcut(predicted_days, 3, labels=["shortest third", "middle third", "longest third"])
ranking = pd.DataFrame({"third": third, "actual days": actual_days, "still waiting at 100": waiting}).groupby(
    "third", observed=True).mean()
ranking

# %% [markdown]
# ### 6.3 Bills that add up over a shelter
#
# One animal's wait is hard to predict and the model does not pretend otherwise. But a
# shelter's bill is a sum, and errors on single animals partly cancel. Two tests:
#
# - Random rosters of 16 held-out animals, the size of the demo shelter.
# - Real rescuers with 20 or more profiles, each predicted by a model that never saw
#   that rescuer. This is the harder test, because one rescuer's animals share whatever
#   the model cannot see.

# %%
rng = np.random.default_rng(0)
draws = rng.integers(0, len(df), size=(5000, 16))
roster_error = predicted_days[draws].sum(1) / actual_days[draws].sum(1) - 1

by_rescuer = pd.DataFrame({"rescuer": df["RescuerID"], "predicted": predicted_days, "actual": actual_days}).groupby(
    "rescuer").agg(n=("actual", "size"), predicted=("predicted", "sum"), actual=("actual", "sum"))
large = by_rescuer[by_rescuer["n"] >= 20]
rescuer_error = large["predicted"] / large["actual"] - 1

fig, axes = plt.subplots(1, 2, figsize=(11, 3.8))
axes[0].hist(roster_error * 100, bins=40, color=INK)
axes[0].set_xlabel("error in a 16-animal roster's bill, %")
axes[0].set_title("Random rosters")
axes[1].scatter(large["actual"], large["predicted"], s=np.sqrt(large["n"]) * 4, color=ACCENT, alpha=0.6)
top = max(large["actual"].max(), large["predicted"].max())
axes[1].plot([0, top], [0, top], color=SOFT, lw=1)
axes[1].set_xscale("log"); axes[1].set_yscale("log")
axes[1].set_xlabel("actual animal-days"); axes[1].set_ylabel("predicted animal-days")
axes[1].set_title(f"{len(large)} held-out rescuers with 20+ profiles")
plt.tight_layout()
plt.show()

pd.DataFrame({
    "random rosters of 16": {"median absolute error": np.median(np.abs(roster_error)),
                             "90th percentile": np.quantile(np.abs(roster_error), 0.9),
                             "all bills together": predicted_days[draws].sum() / actual_days[draws].sum() - 1},
    "held-out rescuers, 20+": {"median absolute error": np.median(np.abs(rescuer_error)),
                               "90th percentile": np.quantile(np.abs(rescuer_error), 0.9),
                               "all bills together": large["predicted"].sum() / large["actual"].sum() - 1},
}).T

# %% [markdown]
# Errors are fractions of the true bill. "All bills together" is total predicted days
# over total actual days, less one.
#
# The gap between the two rows is the rescuer effect: some rescuers place animals much
# faster or slower than their profiles suggest, and a model that has never seen them
# cannot know. One large rescuer in five is overestimated by more than half. The worst
# misses are rescuers who place nearly everything within a few weeks, whose bills come
# out two to five times too high. Rescuers whose animals almost all pass 100 days are
# underestimated by up to half. The product handles this on the money side, not the model side. Shelters
# are paid for days actually spent in care, never for predicted days, and a bill that
# was too small keeps running a week ahead. The prediction sizes the request and sets
# the order. It never decides a payout.
#
# ### 6.4 Would a shelter's own record fix it?
#
# A shelter that has used the page for a while has something the model lacks: its own
# adoptions. The simplest use of them is one number per shelter, the ratio of days its
# animals actually waited to days the model predicted, multiplied into every new
# prediction. With little history the ratio is noisy, so it is pulled towards 1 by
# adding the same prior weight to both sides:
#
# `factor = (actual days so far + prior) / (predicted days so far + prior)`
#
# The test: for each of the held-out rescuers above, shuffle their profiles, set half
# aside as the future, and learn the factor from the other half (or from only the first
# 5, 10 or 20 of it). The split is random, not by date, because the data has no dates.
# A real shelter's history is older than its future, so this is the favourable case.

# %%
MEAN_DAYS = predicted_days.mean()
groups = [np.flatnonzero((df["RescuerID"] == r).to_numpy()) for r in large.index]


def correction_trial(history, prior_animals, seed):
    """One random history/future split per rescuer. Returns bill errors before and after."""
    shuffle = np.random.default_rng(seed)
    prior = prior_animals * MEAN_DAYS
    rows = []
    for idx in groups:
        idx = shuffle.permutation(idx)
        half = len(idx) // 2
        past, future = idx[:half], idx[half:]
        if history is not None:
            if len(past) < history:
                continue
            past = past[:history]
        factor = (actual_days[past].sum() + prior) / (predicted_days[past].sum() + prior)
        truth = actual_days[future].sum()
        plain = predicted_days[future].sum()
        fixed = np.minimum(predicted_days[future] * factor, HORIZON).sum()
        rows.append((plain / truth - 1, fixed / truth - 1))
    return np.abs(np.array(rows))


def correction_summary(history, prior_animals, trials=200):
    stats = []
    for seed in range(trials):
        err = correction_trial(history, prior_animals, seed)
        stats.append((len(err), np.median(err[:, 0]), np.median(err[:, 1]),
                      np.quantile(err[:, 0], 0.9), np.quantile(err[:, 1], 0.9),
                      (err[:, 1] < err[:, 0]).mean()))
    n, m0, m1, q0, q1, better = np.mean(stats, axis=0)
    return {"rescuers": int(round(n)), "median error, model only": m0, "median error, corrected": m1,
            "90th percentile, model only": q0, "90th percentile, corrected": q1,
            "share of rescuers improved": better}


by_history = pd.DataFrame({
    "5 past animals": correction_summary(5, 10),
    "10 past animals": correction_summary(10, 10),
    "20 past animals": correction_summary(20, 10),
    "half of all profiles": correction_summary(None, 10),
}).T
by_history

# %%
by_prior = pd.DataFrame({
    f"prior worth {k} animals": correction_summary(None, k) for k in (0, 5, 10, 20, 40)
}).T
by_prior

# %% [markdown]
# Both tables are averages over 200 random splits. Errors are measured on the future
# half only, so "model only" is higher here than in 6.3: each bill is now half as many
# animals.
#
# The first table fixes the prior at ten average animals and varies how much history
# the shelter has. Five past adoptions already move the median error from 23% to 19%
# and the 90th percentile from 96% to 75%. Ten bring it to 17% and 64%. With half of
# the rescuer's profiles as history it is 15% and 57%. Only 31 rescuers have enough
# profiles to learn from 20; for them the median goes from 17% to 12% and the 90th
# percentile from 58% to 34%.
#
# Three things keep this honest:
#
# - It does not help everyone. About three rescuers in ten get a worse bill after the
#   correction, because the half they were judged on differed from the half they
#   learned from.
# - The prior is a real choice, shown in the second table. No prior at all fixes the
#   worst bills fastest (90th percentile 47%) but improves fewer rescuers (65%). A
#   heavy prior improves more of them (75%) and leaves the worst bills nearly as bad
#   (76%).
# - The tail stays long, and finished stories are kinder than real time. Section 6.5
#   runs the same idea forward.

# %% [markdown]
# ### 6.5 The same correction, run forward in time
#
# The test above lets a shelter learn from finished stories. A real shelter never has
# that. On any given day some of its animals have gone home and the rest are still
# waiting, and the ones still waiting are the slow ones. A factor learned only from
# the animals that have already left is learned from the fast half.
#
# The profiles carry no dates. Row order and `PetID` were checked against age, speed,
# state and rescuer and are unrelated to all of them, so the true order cannot be
# recovered. What can be simulated is the part of time that matters here: arrival
# order and unfinished waits. For each held-out rescuer:
#
# - its profiles arrive at random moments over a span of days;
# - "today" is the moment the second half starts arriving;
# - only what is visible today is used: for each earlier animal, the days it has spent
#   in care so far, whether or not it has left;
# - the animals arriving after today are the bill to be predicted.
#
# Two ways to learn the factor from what is visible:
#
# - **Finished only.** Actual over predicted days, on the animals already gone home.
# - **Days so far.** Days every earlier animal has spent in care so far, over the days
#   the model expected it to spend in that same window. The hazard model gives that
#   expectation directly, because it predicts when an animal leaves and not only
#   whether.

# %%
def forward_trial(span, prior_animals, seed):
    clock = np.random.default_rng(seed)
    prior = prior_animals * MEAN_DAYS
    rows = []
    for idx in groups:
        arrive = clock.uniform(0, span, len(idx))
        order = np.argsort(arrive)
        idx, arrive = idx[order], arrive[order]
        half = len(idx) // 2
        past, future = idx[:half], idx[half:]
        listed = arrive[half] - arrive[:half]          # days each earlier animal has been listed

        gone = actual_days[past] < np.minimum(listed, HORIZON)
        finished = (actual_days[past][gone].sum() + prior) / (predicted_days[past][gone].sum() + prior)

        so_far = np.minimum(actual_days[past], listed).sum()
        expected = (p[past] * np.minimum(DAYS[None, :], listed[:, None])).sum()
        days_so_far = (so_far + prior) / (expected + prior)

        truth = actual_days[future].sum()
        plain = predicted_days[future].sum()
        rows.append((plain / truth - 1,
                     np.minimum(predicted_days[future] * finished, HORIZON).sum() / truth - 1,
                     np.minimum(predicted_days[future] * days_so_far, HORIZON).sum() / truth - 1,
                     gone.mean()))
    return np.array(rows)


def forward_summary(span, prior_animals=10, trials=200):
    stats = []
    for seed in range(trials):
        r = forward_trial(span, prior_animals, seed)
        err = np.abs(r[:, :3])
        stats.append(list(np.median(err, axis=0)) + list(np.quantile(err, 0.9, axis=0))
                     + [np.median(r[:, 1]), np.median(r[:, 2]), r[:, 3].mean()])
    m = np.mean(stats, axis=0)
    return {"earlier animals already gone home": m[8],
            "median error, model only": m[0], "finished only": m[1], "days so far": m[2],
            "90th percentile, model only": m[3], "90th, finished only": m[4], "90th, days so far": m[5],
            "median signed error, finished only": m[6], "median signed error, days so far": m[7]}


forward = pd.DataFrame({f"profiles arrive over {span} days": forward_summary(span)
                        for span in (60, 120, 365, 1095)}).T
forward

# %% [markdown]
# Averages over 200 simulated arrival orders, with a prior worth ten average animals.
#
# Learning from finished adoptions alone is worse than not correcting at all. When a
# rescuer's profiles arrive within four months, fewer than half of the earlier animals
# have gone home. The factor is learned from the quick ones, the median bill comes out
# 17% to 20% too small, and the median error rises from 24% to between 26% and 28%.
# With three years of history the bills are still 8% low, because an animal still
# waiting at 100 days never counts as finished.
#
# Counting days so far against the days the model expected in the same window does not
# have that problem. How much it helps depends on how long the shelter has been
# listing:
#
# - over two months, nothing at the median (23%) and little for the worst bills (97%
#   to 90% at the 90th percentile);
# - over four months, 22% and 82%;
# - over a year, 17% and 66%;
# - over three years, 15% and 60%, close to what finished stories promised in 6.4.
#
# What this still leaves untested: seasons, a change in the kind of animal a shelter
# takes in, a shelter getting better at rehoming. The arrival times are simulated, so
# they are independent of everything else about the animal, and real ones are not.
#
# So the correction is worth building, it has to count days in care and not finished
# adoptions, and a shelter should expect it to matter after months, not weeks. The demo
# does not apply it. Its ledger already holds the one input it needs, the days each
# animal has been in care.

# %% [markdown]
# ## 7. Where the model is wrong

# %%
def by_group(key: pd.Series) -> pd.DataFrame:
    frame = pd.DataFrame({"group": key, "predicted days": predicted_days, "actual days": actual_days,
                          "abs error": np.abs(predicted_days - actual_days)})
    out = frame.groupby("group", observed=True).agg(n=("abs error", "size"), predicted=("predicted days", "mean"),
                                                     actual=("actual days", "mean"), mae=("abs error", "mean"))
    out["bias"] = out["predicted"] - out["actual"]
    return out


pd.concat({"species": by_group(df["Type"].map({1: "dog", 2: "cat"})), "age": by_group(age_band),
           "photos": by_group(photo_band),
           "health": by_group(df["Health"].map({1: "healthy", 2: "minor injury", 3: "serious injury"})),
           "listed as": by_group(pd.cut(df["Quantity"], [0, 1, 3, 100], labels=["single", "2-3", "4 or more"]))})

# %% [markdown]
# `bias` is mean predicted minus mean actual days. Group means are within two days
# everywhere except the smallest and hardest groups: animals with no photo and injured
# animals are underestimated, the seriously injured by eight days on 34 animals. Those
# are the animals the page exists for, and their bills err low.
#
# Single animals are another matter. The mean absolute error is about a month in every
# group, and it could hardly be less: the outcome is mostly either "a few weeks" or
# "100", and the model's honest answer for most animals is somewhere between.
#
# Which inputs carry the signal? Drop one group of features at a time and refit.

# %%
GROUPS = {
    "age": ["age"],
    "photos and videos": ["photo_amt", "video_amt"],
    "description length": ["desc_chars", "desc_words"],
    "vet care and health": ["vaccinated", "dewormed", "sterilized", "health"],
    "breed": ["mixed_breed", "breed1_freq"],
    "state": ["state_freq"],
    "species, sex, size, fur, colour": ["type", "gender", "maturity_size", "fur_length", "color1", "n_colors"],
    "fee, litter size, name": ["fee", "quantity", "has_name"],
}
base = score(p)
ablation = {}
for name, dropped in GROUPS.items():
    keep = [i for i, f in enumerate(FEATURES) if f not in dropped]
    s = score(out_of_fold({"m": fit_hazard}, grouped, df["RescuerID"], columns=keep)["m"])
    ablation[name] = {"log loss without it": s["log loss"], "change": s["log loss"] - base["log loss"],
                      "AUC without it": s["AUC, waiting at 100"]}
pd.DataFrame(ablation).T.sort_values("change", ascending=False)

# %% [markdown]
# A positive change means the model got worse without that group, so the group was
# doing work.
#
# What the model cannot see, and what would most likely help:
#
# - **The photos themselves.** It counts them. It does not look at them.
# - **What the description says.** It measures length only.
# - **The rescuer.** Section 6.3 shows how much rides on who is doing the rehoming.
#   Rescuer history is deliberately left out so the model works for a shelter on its
#   first day. Sections 6.4 and 6.5 show that one correction factor per shelter,
#   learned from the days its own animals have spent in care, brings the median bill
#   error from 24% to 17% after a simulated year, with no new data source, and that
#   learning it from finished adoptions alone makes bills too small. It is tested here
#   and not yet in the demo.
# - **Anything after day 100.** The label stops there.
#
# ### The Pawpularity table
#
# The starter data also has a table of photo scores with twelve hand-labelled photo
# attributes. It has no key in common with the adoption profiles, so it cannot be
# joined to them. Could the attributes at least stand in for photo quality?

# %%
try:
    paw = pd.read_csv(find("petfinder-pawpularity-score/train.csv"))
    flags = [c for c in paw.columns if c not in ("Id", "Pawpularity")]
    r2 = cross_val_score(LinearRegression(), paw[flags], paw["Pawpularity"], cv=KFold(5, shuffle=True, random_state=0), scoring="r2")
    print(f"{len(paw):,} photos, {len(flags)} attributes")
    print(f"profile ids shared with the adoption table: {len(set(paw['Id']) & set(df['PetID']))}")
    print(f"cross-validated R2 of Pawpularity on the attributes: {r2.mean():.4f}")
except FileNotFoundError:
    print("Pawpularity table not found; skipped")

# %% [markdown]
# The attributes explain almost none of the score, so a photo-quality feature built
# from them would be noise. The table is not used.
#
# ## 8. From waiting time to money
#
# The rules the page runs on, in short:
#
# - A day of care is RM 3. Malaysian shelters that publish their costs report RM 2.3
#   to RM 3.0 per animal per day.
# - The donor pays by DuitNow QR and the 1.5% fee is added on top, so the whole gift
#   goes to care.
# - A sponsor pool matches donor days one for one on the third of the roster predicted
#   to wait longest.
# - Money is held and paid to the shelter weekly, only for days the animal was
#   actually there. Unused days on an early adoption become a going-home grant of up to
#   14 days and the rest moves to the animal now waiting longest.
#
# ### Running cost
#
# The model is a 307 KB JSON file (100 KB as the demo's host serves it) evaluated in the visitor's
# browser. There is no server and no inference bill. The whole first load of the demo
# is 142 KB compressed, portraits included, measured from the live demo.

# %%
FIRST_LOAD_BYTES = 141525  # compressed bytes of the demo's first load, measured
VISITS_PER_USER = 3       # assumption: uncached visits per monthly active user
users = 1000
transfer_gb = users * VISITS_PER_USER * FIRST_LOAD_BYTES / 1_000_000_000
cost = pd.DataFrame({
    "GitHub Pages, where the demo runs": {"monthly cost, USD": 0.0, "note": "free for public repositories; soft limit 100 GB a month"},
    "Cloudflare Pages, free plan": {"monthly cost, USD": 0.0, "note": "static requests are free and unmetered"},
    "Netlify, paid add-on rate": {"monthly cost, USD": transfer_gb * 0.13, "note": "about USD 0.13 per GB"},
    "Inference": {"monthly cost, USD": 0.0, "note": "runs in the browser"},
}).T
print(f"{transfer_gb:.3f} GB transferred per {users:,} monthly active users")
cost

# %% [markdown]
# ### Funds raised
#
# The size of a gift is fixed by the design: a day, a week or a month at RM 3 a day.
# How many visitors give is not something this data can tell us, so it is a stated
# assumption, shown at three levels. The gift mix and the share of gifts that land on
# matched animals are assumptions too.

# %%
RATE_RM = 3.0
GIFT_DAYS = {"a day": 1, "a week": 7, "a month": 30}
GIFT_MIX = {"a day": 0.3, "a week": 0.5, "a month": 0.2}      # assumption
MATCHED_SHARE = 0.5                                           # assumption: gifts landing on matched animals
FEE = 0.015

mean_days = sum(GIFT_DAYS[k] * GIFT_MIX[k] for k in GIFT_DAYS)
rows = {}
for label, give_rate in {"0.5% of visitors give": 0.005, "1%": 0.01, "2%": 0.02}.items():
    gifts = users * give_rate
    donor_rm = gifts * mean_days * RATE_RM
    match_rm = donor_rm * MATCHED_SHARE
    rows[label] = {"gifts": gifts, "donor money, RM": donor_rm, "sponsor match, RM": match_rm,
                   "reaches shelters, RM": donor_rm + match_rm, "animal-days of care": (donor_rm + match_rm) / RATE_RM,
                   "fees paid by donors, RM": donor_rm * FEE, "hosting and inference, RM": 0.0}
print(f"mean gift: {mean_days:.1f} days, RM {mean_days * RATE_RM:.2f}")
pd.DataFrame(rows).T

# %% [markdown]
# Per 1,000 monthly visitors, at one giver in a hundred, a few hundred ringgit reaches
# shelters against a running cost of zero. The platform keeps nothing from gifts; the
# payment fee goes to the gateway and is paid by the donor on top.
#
# How far does that go? Take the held-out predictions as a stand-in for a shelter's
# intake and ask what share of its bill 1,000 visitors would cover.

# %%
bill_per_animal = predicted_days.mean() * RATE_RM
coverage = pd.DataFrame(rows).T["reaches shelters, RM"] / (16 * bill_per_animal)
print(f"mean predicted bill per animal: RM {bill_per_animal:.0f}; a 16-animal shelter: RM {16 * bill_per_animal:,.0f}")
coverage.rename("share of a 16-animal shelter's bill covered per 1,000 visitors").to_frame()

# %% [markdown]
# ## 9. Export for the browser
#
# The final model is fitted on every profile and written as plain arrays: for each
# tree, the split feature, threshold, children and leaf values. A browser walks the
# trees with a short loop. The file holds no profile rows, only tree structure and the
# two frequency tables.
#
# The cell below also re-implements that loop in plain Python, the way the JavaScript
# does it, and checks it against scikit-learn on 500 profiles.

# %%
lookups = fit_lookups(df)
X_all = featurize(df, lookups)
Xe, ye = expand(X_all, speed)
final = HistGradientBoostingClassifier(**PARAMS).fit(Xe, ye)

trees = []
for (predictor,) in final._predictors:
    nodes = predictor.nodes
    assert not nodes["is_categorical"].any()
    trees.append({"feature": nodes["feature_idx"].astype(int).tolist(), "threshold": nodes["num_threshold"].astype(float).tolist(),
                  "left": nodes["left"].astype(int).tolist(), "right": nodes["right"].astype(int).tolist(),
                  "leaf": nodes["is_leaf"].astype(int).tolist(), "value": nodes["value"].astype(float).tolist()})
export = {"features": FEATURES + ["interval"], "mixed_breed_code": MIXED_BREED, "n_intervals": N_INTERVALS,
          "interval_mid_days": MID_DAYS, "horizon_days": HORIZON,
          "baseline": float(np.ravel(final._baseline_prediction)[0]), "trees": trees, "lookups": lookups}


def walk(model: dict, x: list) -> float:
    """What web/js/model.js does: raw score from the trees, then a sigmoid."""
    raw = model["baseline"]
    for tree in model["trees"]:
        node = 0
        while not tree["leaf"][node]:
            node = tree["left"][node] if x[tree["feature"][node]] <= tree["threshold"][node] else tree["right"][node]
        raw += tree["value"][node]
    return 1.0 / (1.0 + np.exp(-raw))


sample = rng.choice(len(df), 500, replace=False)
reference = hazards(final, X_all[sample])
rebuilt = np.array([[walk(export, list(X_all[i]) + [float(k)]) for k in range(N_INTERVALS)] for i in sample])
print(f"largest difference between scikit-learn and the exported trees: {np.abs(reference - rebuilt).max():.2e}")
assert np.abs(reference - rebuilt).max() < 1e-9

out_dir = Path("/kaggle/working") if Path("/kaggle/working").exists() else Path("out")
out_dir.mkdir(exist_ok=True)
(out_dir / "model.json").write_text(json.dumps(export))
print(f"model.json: {(out_dir / 'model.json').stat().st_size / 1024:.0f} KB, {len(trees)} trees")

# %% [markdown]
# ## 10. Limits
#
# - The gain over the class-prior baseline is real and modest. The model is good at
#   ordering animals and at group totals, and poor at any one animal's date.
# - Days are capped at 100 by the label, so bills for the longest waits are
#   underestimates.
# - The profiles are historical and from one platform in one country. The daily rate,
#   the fee and the giving rates in section 8 come from outside this data, and the
#   giving rates are assumptions.
# - The page's promise to donors does not depend on the model being right: payouts
#   follow real days in care.

# %%
print(f"ran in {time.time() - T0:.0f} s")
