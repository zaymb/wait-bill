# The Wait Bill

Entry for the Kaggle hackathon [PetFinder.my - AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good)
($50,000; final submission 28 Feb 2027 23:59 UTC).

The brief: build a working digital fundraising system for PetFinder.my, shelters and
individual rescuers, with real data science behind it, cheap enough for them to keep
running.

## The idea

A lone "Donate now" button gives a donor nothing to hold on to, and the animals that
get shared are the ones that would be adopted quickly anyway. This project turns a
listing into a specific, sized request:

1. A model estimates how long each listed animal is likely to wait for adoption.
2. Waiting time times a shelter's daily care cost is that animal's "wait bill".
3. Donors cover days of the bill for one animal, starting with the ones predicted to
   wait longest, which are the ones a popularity-ranked page hides.

The model runs in the visitor's browser from a static file, so hosting is a static
site and inference costs nothing. That is aimed at the main track and at the Budget
Deployment Award.

## Status (28 Dec 2026)

- The two starter tables go in `data/` and are never committed (see `data/README.md`).
- First real model, 14,993 profiles, 5-fold cross-validation grouped by rescuer:

  | Out-of-fold measure | Model | Class-prior baseline |
  |---|---|---|
  | Log loss over the five waiting bands | 1.359 | 1.467 |
  | Brier score, "still waiting at 100 days" | 0.169 | 0.202 |
  | Mean absolute error, days in care (first 100) | 31.0 | 35.5 |
  | Quadratic weighted kappa (argmax) | 0.334 | 0 |

  The predicted chance of still waiting at 100 days is well calibrated: in every
  tenth of predicted probability holding at least 180 animals, the observed rate is
  within 0.04 of the prediction. The gain over the baseline is modest; this is a
  tabular-only first pass with no photo, text-content or rescuer features.
- The browser evaluator reproduces Python on 300 real rows (largest difference
  1e-16 in probability), and the prototype page runs on the real model.
- The shelter page (`web/index.html`) lists a demo shelter of 16 invented animals,
  longest predicted wait first. Each has a portrait from DiceBear's Dogs and Cats
  avatar sets (CC0 1.0), with coat colour, ears, muzzle, eyes and markings picked
  per animal in `tools/fetch_portraits.py` and saved to `web/img/pets/`, so the
  site makes no request to DiceBear. Each also has a tear-off calendar page
  with its predicted days (red, green once every day is covered), its bill, a
  progress bar and a simulated checkout for a day, a week or a month. The first
  animal is the page's opening picture. The single-animal estimator for rescuers
  is `web/calculator.html`.
- Look and feel: a
  pale green wall, white paper, and the Malaysian tear-off day calendar as the one
  loud element. System fonts only (Avenir Next, a condensed heavy face for
  numerals), so the page makes no third-party requests. No text under 14 px.
  Checked at 375 px and 1280 px.
- The money path is designed, coded and tested (`web/js/ledger.js`,
  `node web/test/ledger.mjs`) and explained on `web/how.html`:
  - a day of care is RM 3, fixed per shelter, with the 1.5% DuitNow QR fee on top;
  - a sponsor pool matches donor days one for one on the third of the roster
    predicted to wait longest;
  - gifts are held and paid to the shelter weekly, only for days actually spent
    in care, and late cover pays for days the shelter already carried;
  - when an animal goes home early, up to 14 unused days go along as a going-home
    grant and the rest moves to the animal now waiting longest;
  - an animal past its predicted wait keeps a week of bill open.

  The page has a demo clock ("Advance a week") and a "Went home" control per card,
  a strip of held / paid / pool / unfunded figures, and a public ledger. State
  persists in the browser.
- The notebook (`notebook/wait_bill.py`, built into `wait_bill.ipynb`) runs end to
  end locally in about 70 seconds with no errors. It holds the analysis, the
  rescuer-held-out validation, three baselines, calibration, ranking and
  bill-accuracy tests, error analysis, a feature-group ablation, the cost and funds
  estimate, and the export with an in-notebook check that the exported trees
  reproduce scikit-learn. Headline out-of-fold results:

  | Model | Log loss | AUC, waiting at 100 days | Days MAE |
  |---|---|---|---|
  | Class prior | 1.467 | 0.50 | 35.5 |
  | Multinomial logistic | 1.391 | 0.71 | 32.2 |
  | Boosted trees, five classes | 1.387 | 0.75 | 30.8 |
  | Boosted trees, hazard | 1.359 | 0.75 | 31.0 |

  The longest-ranked third is still waiting at 100 days 50% of the time against
  11% for the shortest third. A random 16-animal roster's bill is off by 13% at the
  median; a held-out rescuer's (20+ profiles, 85 of them) by 21%, with fast-placing
  rescuers overestimated two to five times. One correction factor per shelter was
  tested two ways (notebook 6.4 and 6.5). Learned from finished adoptions on a
  random half of a rescuer's profiles, it takes the median error on the other half
  from 23% to 17% after ten adoptions; about three rescuers in ten get slightly
  worse. Run forward in simulated time (the data has no dates, so arrival order is
  simulated and only what is visible "today" is used), learning from finished
  adoptions alone makes bills 8% to 20% too small, while counting days in care so
  far against the model's expectation for the same window takes the median error
  from 24% to 23% after two months of listing, 17% after a year and 15% after
  three, and the 90th percentile from 97% to 90%, 66% and 60%. Not applied in the
  demo. The Pawpularity table shares no key
  with the profiles and its attributes have a cross-validated R2 of zero against
  its score, so it is not used.
- Cost and funds: first load 142 KB compressed with the portraits, measured from the live demo, 0.425 GB per 1,000 monthly users,
  nothing on a free static host. At 1% of visitors giving, about RM 441 per 1,000
  visitors reaches shelters. The giving rate, gift mix and matched share are
  assumptions and are labelled as such.
- `docs/writeup.md` contains the submitted text (1,485 words in the Kaggle editor).
  `docs/video-script.md` is the shot list and narration for the 3-minute video.
  `tools/make_motion.mjs` renders the redesigned demo (2:46): animated cards and
  redrawn charts cut together with recordings of the real page, timed to the
  narration. `tools/make_voice.py` asks ElevenLabs for a narration clip per caption
  (a stock voice) and an instrumental backing track. `tools/make_video.mjs` is the
  earlier plain screen recording. Output goes to `tmp/video/`, not committed.
  The video is at <https://youtu.be/V2B6voa1x3Y>.
- [The Wait Bill](https://www.kaggle.com/competitions/petfinder-ai-fur-good/writeups/the-wait-bill)
  was submitted on 28 Dec 2026 and updated on 29 Dec with the redesigned demo,
  video and public Kaggle notebook. The saved Kaggle run (2 min 44 s) predates
  the redesign. Its hosting example uses the previous 140 KB page. The source
  here uses the current 141,525-byte compressed payload.
- `docs/media/` holds the writeup's card image (`card.png`, 1120x560, the cover padded to 2:1), the cover image (`cover.png`, 1280x720; `make_cover.mjs`
  writes `cover.html` from the roster and headless Chrome renders it) and six demo
  screenshots in the current look.
- Live demo: <https://zaymb.github.io/wait-bill/>, deployed from `web/` by
  `.github/workflows/pages.yml` on every push. Checked live on 29 Dec 2026: 16 animals and
  portraits load, no third-party requests, 142 KB transferred. The notebook is at
  <https://www.kaggle.com/code/oldfungus/the-wait-bill-how-long-a-shelter-animal-waits-an>.
- Described on `how.html` but not built: a real gateway, held account, payouts,
  photo check-ins, donor messages, per-payer caps, refunds.

## Numbers the design rests on

Read 28 Dec 2026. "Checked" means the page was re-read after the first search.

| Figure | Source | Checked |
|---|---|---|
| Seberang Perai SPCA: 1,400 dogs + 350 cats, up to RM 120,000 a month (RM 2.29 per animal per day), food about RM 75,000 | [FMT, 27 Jul 2026](https://www.freemalaysiatoday.com/category/nation/2026/07/27/how-penang-animal-shelter-with-no-kill-policy-cares-for-1700-strays) | yes |
| New Life Animal Shelter: 250 dogs + 30 cats, RM 25,000 a month (RM 2.98) | [retailer campaign post, 17 Apr 2026](https://www.boneappetitmalaysia.com/blogs/social-charity-event/monthly-operating-cost-a-true-love-to-a-commitment) | yes |
| Billplz free plan: FPX RM 1.25 a payment, DuitNow QR 1.5%, e-wallets 1.5%, cards 1.8%; QR and wallets need a separate application | [Billplz pricing](https://main.billplz.com/pricing) | yes |
| toyyibPay: FPX RM 1, RM 0 for non-profits | [toyyibPay pricing](https://www.toyyibpay.com/pricing-plans/) | no |
| A match raised response from 1.8% to 2.2% and revenue per letter by 19%; 2:1 and 3:1 did no better | Karlan and List, AER 2007 | no |
| Identified individuals and concrete requests raise giving (Small, Loewenstein and Slovic 2007; Cryder, Loewenstein and Scheines 2013) | papers, not re-read | no |
| Sponsorship prices in the field: MDDB RM 100 a month per dog; WHEIF sells days of food for a chosen dog | [Yahoo News, 3 Mar 2023](https://malaysia.news.yahoo.com/animal-welfare-group-mddb-starts-074523173.html), [wheif.org](https://www.wheif.org/) | no |
| SPCA Selangor adoption fee: cat RM 280, dog RM 350, including vaccination and neutering | [pgh.my, updated 18 Oct 2026](https://www.pgh.my/blog/adopt-pet-selangor-kl-tax-relief/) | no |
| Donation-page completion 11% desktop, 8% mobile (US nonprofits, 2025 data) | [M+R Benchmarks 2026](https://mrbenchmarks.com/website-performance/) | no |
| PetFinder.my scale: 200,000+ animals featured, 71,000 adopted | [Malaysiakini, 28 Jan 2024](https://www.malaysiakini.com/news/694545) | no |
| Cloudflare Pages: static requests free and unlimited | [Cloudflare docs](https://developers.cloudflare.com/pages/functions/pricing/) | no |

Not found: PetFinder.my monthly visitors, an average online gift in RM, audited
per-animal costs, a dog against cat cost split.

## Layout

    model/features.py   feature construction (mirrored in web/js/model.js)
    model/hazard.py     discrete-time hazard model of waiting time
    model/train.py      grouped cross-validation, final fit, export to model.json
    model/synth.py      stand-in rows for pipeline checks only
    model/make_roster.py  writes the demo shelter's invented animals
    notebook/wait_bill.py  the Kaggle notebook's source, cells marked with "# %%"
    notebook/build.py   writes wait_bill.ipynb; --execute runs it into notebook/out/
    docs/writeup.md     draft of the Kaggle writeup
    docs/video-script.md  shot list and narration for the demo video
    docs/media/         cover image and demo screenshots
    web/index.html      shelter page: longest waits first, cover days
    web/how.html        how the money moves, safeguards, what is simulated
    web/calculator.html estimate the wait for one animal
    web/js/model.js     the same model, evaluated in the browser
    web/js/ledger.js    the money path as plain functions
    web/img/pets/       portraits, DiceBear Dogs and Cats, CC0 1.0
    tools/fetch_portraits.py  picks each portrait's parts and fetches it
    web/test/parity.mjs asserts Python and browser agree
    web/test/ledger.mjs asserts the money path's rules
    data/               competition data, never committed (see data/README.md)
    tmp/                scratch, ignored

## Running it

    uv sync
    node web/test/ledger.mjs
    uv run python model/train.py --synthetic && node web/test/parity.mjs model/out-synth model/out-synth/parity.json

    # once the real data is in data/:
    uv run python model/train.py --data data/petfinder-adoption-prediction/train/train.csv
    node web/test/parity.mjs
    uv run python notebook/build.py --execute

## How the model works

PetFinder.my's `AdoptionSpeed` label is waiting time in five bands: same day, days
1-7, 8-30, 31-90, and not adopted after 100 days. Each animal is expanded into one row
per band it was still waiting in, and one gradient-boosted classifier learns the
chance of adoption in a band given the animal was still waiting. Chaining those
chances gives the probability of each band and the expected days of care within the
first 100 days.

Validation is 5-fold grouped by rescuer, so one rescuer's look-alike listings never
sit on both sides of a split.

## Rules that constrain the build

From the official rules and overview, read 26-28 Dec 2026:

- Never scrape or query the live PetFinder.my site or app. Demo on our own page with
  the starter data or synthetic profiles.
- Competition data is for the competition and non-commercial use only and must not be
  passed to anyone who has not accepted the rules. It stays out of git and out of the
  deployed site.
- Purely digital fundraising. Payments are sandboxed or simulated.
- Required: a writeup of up to 1,500 words, a public Kaggle notebook that runs end to
  end, a live demo kept online through judging, a YouTube video of 3 minutes or less,
  and hosting plus inference cost per 1,000 users against expected funds raised.
- Scoring: data science 30, impact and viability 30, functionality and UX 20,
  operating cost 10, writeup and video 10. Entries are first cut to 100 on the video.
- Coding assistants are allowed; the entrant must be able to explain the code.
- Winners release code under an OSI licence and the writeup under CC BY 4.0.
- Submitting requires Kaggle's selfie identity verification on the entrant's account.

## Licence

Code is under the MIT licence (`LICENSE`). The pet portraits in `web/img/pets/` are
from DiceBear's [Dogs](https://www.dicebear.com/styles/dogs/) and
[Cats](https://www.dicebear.com/styles/cats/) sets, CC0 1.0. The highlight
edition reuses these portraits and adds original charts and screen captures
of this demo. The video's narration and music were
generated with ElevenLabs under a paid plan; the audio files are not in this repository. The competition data is not in this
repository and is not covered by either.

The wait model in `web/model/` was trained on adoption records from
[PetFinder.my](https://www.petfinder.my/), provided for the AI Fur Good competition.
Only the trained trees and two frequency tables are published here.
