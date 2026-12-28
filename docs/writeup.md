# The Wait Bill

*Text of the Kaggle Writeup. Limit 1,500 words; Kaggle's counter reads 1,498 for the body below the links.*

**Subtitle:** Predict how long each shelter animal will wait, price the wait, and let donors pay it down, longest wait first.

[Live demo](https://zaymb.github.io/wait-bill/), [notebook](https://www.kaggle.com/code/oldfungus/the-wait-bill-how-long-a-shelter-animal-waits-an), [code](https://github.com/zaymb/wait-bill), [video](https://youtu.be/QX-aHk1CC2U)

## The problem with "Donate now"

A donate button asks for an amount and promises nothing in particular. The animals that do get attention are the ones a popularity-ranked page shows first, and those are the ones that would have been adopted soon anyway. In the PetFinder.my adoption data, 28% of animals are still waiting 100 days after listing. Their care is the bill shelters and rescuers actually struggle with, and no page shows it.

## The idea

Turn every listing into a specific, sized request.

1. A model estimates how many days the animal is likely to stay in care.
2. Days times the shelter's daily cost of care is that animal's wait bill.
3. The page lists animals with the longest predicted wait first. A donor covers a day, a week or a month of one animal's bill.

The ask is concrete (one named animal, one counted day, RM 3), which is the form of request the giving literature finds people respond to. And the sort order sends money where a popularity ranking never would.

## The model

`AdoptionSpeed` is a waiting time cut into five bands, and the last band is censored: the animal was still waiting at 100 days and nothing more is known. We model it as time. Each animal becomes one row per band it was still waiting in, and a single gradient-boosted classifier learns the hazard, the chance of adoption in a band given no adoption before it. Chaining the hazards gives the probability of each band, the chance of still waiting at 100 days and the expected days in care.

There are 21 features, all computable from a listing form in a few lines of JavaScript: age, species, size, health and vet care, photo and video counts, breed and state frequency, fee, description length. Nothing needs a server.

**Validation holds out whole rescuers.** One rescuer's listings look alike, and a new shelter is by definition a rescuer the model has not seen. Five-fold, grouped by rescuer, on 14,993 profiles:

| | Log loss | AUC, waiting at 100 days | Days MAE |
|---|---|---|---|
| Class prior | 1.467 | 0.50 | 35.5 |
| Multinomial logistic | 1.391 | 0.71 | 32.2 |
| Boosted trees, five classes | 1.387 | 0.75 | 30.8 |
| **Boosted trees, hazard** | **1.359** | **0.75** | 31.0 |

A random split would have reported 1.334. We report the honest number.

The product needs three things from the model, and the notebook tests each.

- **Probabilities that mean what they say.** Cards print "65% chance of still waiting at 100 days". In every tenth of predicted probability holding 100 or more animals, the observed rate is within 0.04 of the prediction.
- **A ranking that finds the long waits.** In the third of animals ranked longest, 50% are still waiting at 100 days. In the third ranked shortest, 11% are.
- **Bills that add up.** One animal's date is hard to call and the mean error is about a month. A bill is a sum, though. For random rosters of 16 held-out animals, the predicted bill is off by 13% at the median.

**Where it fails.** For real rescuers the model has never seen, the bill is off by 21% at the median and by much more for some: rescuers who place nearly everything within weeks are overestimated two to five times. Animals with no photo and injured animals are underestimated. The model counts photos and description characters without looking at either. The starter Pawpularity table shares no key with the adoption profiles, and its photo attributes explain none of its score (cross-validated R² of zero), so we left it out.

We designed the money so that none of this can hurt a shelter or a donor.

## How the money moves

**Who pays.** Donors and one sponsor. Shelters, rescuers and adopters pay nothing, and nothing is taken out of a gift.

**What a gift buys.** A day of care at RM 3. Malaysian shelters that publish costs report RM 2.3 to RM 3.0 per animal per day. The rate is set per shelter by the platform; whoever writes a listing cannot type a price.

**How it is paid.** DuitNow QR, with the 1.5% fee added on top and shown. The usual FPX button costs a flat RM 1.25, which is 42% of a one-day gift.

**Where it sits.** Gifts are held and paid to the shelter weekly, only for days the animal actually spent in care. Cover bought late still pays for days the shelter already carried.

**When an animal goes home early.** Up to 14 unused days go with it as a going-home grant towards vaccination and neutering. The rest moves to the animal now predicted to wait longest, and the donor is told who.

**When an animal outlasts its prediction.** The bill keeps running a week ahead.

**What the sponsor does.** A matching pool doubles donor days on the third of the roster predicted to wait longest. One for one is enough: in Karlan and List's field experiment a match raised response from 1.8% to 2.2% and richer ratios did no better.

The prediction sizes the request and sets the order. It never decides a payout. That is why a 21% error on an unseen rescuer is survivable: a bill that was too large is simply not spent and moves on, and one that was too small keeps running.

**Abuse.** A lister cannot inflate a bill, because the rate is fixed and payouts follow real days. A listing for an animal that is not there earns at most a few weeks before a missed photo check-in pauses it. A shelter is never better off keeping an animal, because the rate covers cost only and adoption pays the grant. There is no card form to test stolen cards on. Draining the sponsor pool with fake gifts costs the same amount again, paid to shelters.

## The demo

A demo shelter of 16 invented animals, sorted longest wait first. Each has a portrait matched to its profile (DiceBear's CC0 Dogs and Cats sets) and a tear-off calendar page showing its predicted days, red until every day is covered. Checkout itemises care, sponsor match and fee. A demo clock advances a week and runs the payout; "Went home" marks an adoption and shows the unused days move. Every movement appears in a public ledger on the page. A second page lets a rescuer enter an animal and see its predicted wait, and a third states the rules, the sources and what is simulated.

Simulated: payment (nothing is charged), the passage of time, adoptions, the sponsor pool, the animals. Real: the model, running in the browser, and the money rules, which are tested code. Not built: a gateway, a held account, payouts, photo check-ins, donor messages, refunds. Holding donor money is regulated and a launch would need a licensed payment partner.

The demo never contacts PetFinder.my and ships no competition data, only tree structure and two frequency tables.

## Cost and funds

The model is a 307 KB file, 100 KB compressed, evaluated in the visitor's browser; the exported trees reproduce scikit-learn exactly. The whole first load, portraits included, is 140 KB. There is no server and no inference cost.

Per 1,000 monthly active users at three uncached visits each, the site transfers 0.4 GB. On a free static host that costs nothing. At a paid rate of USD 0.13 per GB it costs five cents.

Funds depend on how many visitors give, which this data cannot tell us, so it is a stated assumption. With gifts split 30% a day, 50% a week and 20% a month (mean RM 29.40) and half of gifts landing on matched animals:

| Visitors who give | Donor money | Sponsor match | Reaches shelters | Animal-days |
|---|---|---|---|---|
| 0.5% | RM 147 | RM 74 | RM 221 | 74 |
| 1% | RM 294 | RM 147 | RM 441 | 147 |
| 2% | RM 588 | RM 294 | RM 882 | 294 |

At 1%, a thousand visitors cover a fifth of a 16-animal shelter's predicted bill. The platform keeps none of it.

## Limits and next steps

The model's edge over the prior is real and modest. Days stop at 100 because the label does, so the longest bills are underestimates. A per-shelter correction learned from days in care cuts median bill error from 24% to 17% within a simulated year. The giving rates are assumptions until the page is in front of real donors, and a sandboxed gateway pilot with one shelter is the test that matters next.

## Sources

Free Malaysia Today, 27 Jul 2026 (Seberang Perai SPCA costs). Bone Appetit Malaysia, 17 Apr 2026 (New Life Animal Shelter costs; a retailer's post). Billplz published pricing, read 28 Dec 2026. Karlan and List, American Economic Review, 2007. Small, Loewenstein and Slovic, 2007, and Cryder, Loewenstein and Scheines, 2013 (named, concrete requests). Cloudflare Pages and Netlify published pricing, Dec 2026.
