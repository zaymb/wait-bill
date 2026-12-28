"""Write the demo shelter's roster: invented animals, not competition rows.

Rules B.4 forbid republishing competition data and the brief forbids copying live
listings, so the public demo runs on profiles made up here.

    uv run python model/make_roster.py      # writes web/data/roster.json
"""
import json
from pathlib import Path

MIXED = 307
# Coat colours use PetFinder.my's codes: 1 black, 2 brown, 3 golden, 4 yellow,
# 5 cream, 6 grey, 7 white. Fur length: 1 short, 2 medium, 3 long.
# name, type (1 dog, 2 cat), age in months, breed1, gender, size, health,
# vaccinated, dewormed, sterilised, photos, (colour1, colour2, colour3), fur, description
ANIMALS = [
    ("Kopi", 1, 36, MIXED, 1, 2, 1, 2, 1, 2, 2, (2, 0, 0), 1, "Found near the wet market. Shy for the first ten minutes, then follows you everywhere."),
    ("Mantou", 2, 2, 266, 2, 1, 1, 2, 1, 2, 5, (7, 0, 0), 1, "One of four kittens from under a stairwell. Eats well, plays hard, sleeps in a pile."),
    ("Uncle Lim", 1, 108, MIXED, 1, 3, 2, 1, 1, 1, 1, (1, 2, 0), 1, "An old guard dog whose factory closed. Stiff back legs, steady temper, loves a slow walk."),
    ("Biscuit", 1, 3, MIXED, 2, 2, 1, 2, 2, 2, 4, (3, 7, 0), 1, "Puppy from a construction site litter. Curious about everything, not yet about leashes."),
    ("Rembulan", 2, 60, 266, 2, 2, 1, 1, 1, 1, 3, (6, 7, 0), 2, "Calm adult cat, given up when her family moved. Prefers a quiet room and one person."),
    ("Tofu", 2, 96, 266, 1, 2, 3, 3, 3, 2, 0, (7, 6, 0), 1, "Hit by a motorbike and still healing. No photos yet because he hides. Purrs when held."),
    ("Jalan", 1, 18, MIXED, 1, 2, 1, 1, 1, 2, 6, (2, 7, 0), 1, "Young, fast and clever. Knows sit and wait. Needs a yard or a runner."),
    ("Pandan", 2, 5, 266, 2, 1, 1, 1, 1, 2, 7, (6, 0, 0), 1, "Green-eyed kitten who talks all day. Good with other cats."),
    ("Mak Cik", 1, 84, MIXED, 2, 2, 2, 3, 3, 1, 1, (2, 5, 0), 2, "Came in with a skin condition that is clearing up. Gentle with children."),
    ("Sesame", 2, 14, 266, 1, 2, 1, 1, 1, 1, 4, (1, 0, 0), 1, "Black cat, very affectionate, overlooked three adoption days in a row."),
    ("Roti", 1, 6, MIXED, 1, 2, 1, 1, 1, 2, 3, (5, 3, 0), 1, "Half-grown and all legs. Learning not to jump up. Food motivated."),
    ("Bulan", 1, 48, MIXED, 2, 3, 1, 1, 1, 1, 2, (5, 0, 0), 2, "Large quiet female. Walks well on a lead and ignores cats."),
    ("Kaya", 2, 1, 266, 2, 1, 1, 2, 2, 2, 6, (3, 7, 0), 1, "Bottle-fed kitten, now on solids. Will need a patient first home."),
    ("Tiga", 1, 72, MIXED, 1, 2, 3, 3, 1, 2, 1, (1, 2, 7), 1, "Three-legged after an old injury and gets around fine. Nervous of loud noise."),
    ("Nasi", 2, 30, 266, 1, 2, 1, 1, 1, 1, 5, (7, 3, 0), 1, "Friendly neutered male. Rides on shoulders if you let him."),
    ("Lada", 1, 24, MIXED, 2, 1, 1, 1, 1, 1, 8, (1, 7, 0), 1, "Small, bright and good in a flat. House-trained."),
]

DEFAULTS = dict(Breed2=0, Quantity=1, Fee=0, State=41326, VideoAmt=0)

roster = [
    dict(DEFAULTS, id=f"a{i:02d}", Name=n, Type=t, Age=a, Breed1=b, Gender=g, MaturitySize=s, Health=h,
         Vaccinated=v, Dewormed=d, Sterilized=st, PhotoAmt=p, Color1=c[0], Color2=c[1], Color3=c[2],
         FurLength=fur, Description=desc)
    for i, (n, t, a, b, g, s, h, v, d, st, p, c, fur, desc) in enumerate(ANIMALS, 1)
]
out = Path(__file__).resolve().parent.parent / "web" / "data" / "roster.json"
out.write_text(json.dumps(roster, ensure_ascii=False, indent=1))
print(f"wrote {len(roster)} invented animals to {out}")
