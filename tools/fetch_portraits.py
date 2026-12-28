"""Fetch a portrait for each invented animal from DiceBear's Dogs and Cats styles.

    python3 tools/fetch_portraits.py

Both styles are drawn by DiceBear and released under CC0 1.0
(https://www.dicebear.com/styles/dogs/ and /styles/cats/, read 28 Dec 2026).
The options below are chosen by hand from each animal's profile: coat colour,
age, and what its description says. The files are saved to web/img/pets/ and
served as plain images, so the site never calls DiceBear at runtime.

The API ignores option names it does not know and still answers 200, so look at
the results after changing anything here.
"""
import json
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "img" / "pets"
API = "https://api.dicebear.com/11.x/{style}/svg?{query}"

# Fur colours from the two styles' own palettes, by PetFinder.my colour code.
DOG_FUR = {1: "2b2b30", 2: "79543f", 3: "e0b771", 4: "ecddb9", 5: "ecddb9", 6: "b8bec5", 7: "e9e4da"}
CAT_FUR = {1: "2b2b30", 2: "d39e74", 3: "f9b379", 4: "f0dcb1", 5: "f0dcb1", 6: "b0c0d1", 7: "e9e4da"}
# One wall colour per animal, from the page's palette.
WALLS = ["f8d3cb", "fbe2a4", "cbe4f2", "d3ebcd", "e5dbf2", "fcd8b6"]

# Hand-picked parts. Anything not listed is left to the style's seeded choice.
PARTS = {
    "Kopi": dict(earsVariant="half", muzzleVariant="short", eyesVariant="up", mouthVariant="smile", bodyVariant="plain"),
    "Uncle Lim": dict(earsVariant="drop", muzzleVariant="beard", eyesVariant="sleepy", mouthVariant="line", blazeVariant="brows", bodyVariant="chest"),
    "Biscuit": dict(earsVariant="button", muzzleVariant="round", eyesVariant="puppy", mouthVariant="tongue", blazeVariant="bib", bodyVariant="chestSocks"),
    "Jalan": dict(earsVariant="prick", muzzleVariant="long", eyesVariant="round", mouthVariant="pant", patternVariant="patch", bodyVariant="socks"),
    "Mak Cik": dict(earsVariant="long", muzzleVariant="fluffy", eyesVariant="happy", mouthVariant="smile", bodyVariant="chest"),
    "Roti": dict(earsVariant="half", muzzleVariant="round", eyesVariant="puppy", mouthVariant="lolling", bodyVariant="plain"),
    "Bulan": dict(earsVariant="drop", muzzleVariant="wide", eyesVariant="relaxed", mouthVariant="smile", hairVariant="tuft", bodyVariant="plain"),
    "Tiga": dict(earsVariant="bat", muzzleVariant="short", eyesVariant="round", mouthVariant="line", patternVariant="spots", blazeVariant="star", bodyVariant="chestSocks"),
    "Lada": dict(earsVariant="small", muzzleVariant="short", eyesVariant="round", mouthVariant="tongue", patternVariant="half", blazeVariant="stripe", bodyVariant="socks"),
    "Mantou": dict(headVariant="kitten", eyesVariant="round", mouthVariant="cat", bodyVariant="sitting"),
    "Rembulan": dict(headVariant="wide", eyesVariant="relaxed", mouthVariant="cat", patternVariant="patch", bodyVariant="chest"),
    "Tofu": dict(headVariant="tall", eyesVariant="down", mouthVariant="cat", patternVariant="spots", bodyVariant="sitting"),
    "Pandan": dict(headVariant="kitten", eyesVariant="wide", mouthVariant="open", patternVariant="stripes", bodyVariant="sitting"),
    "Sesame": dict(headVariant="pointed", eyesVariant="round", mouthVariant="smile", bodyVariant="sitting"),
    "Kaya": dict(headVariant="kitten", eyesVariant="dilated", mouthVariant="blep", patternVariant="tabbyM", bodyVariant="chest"),
    "Nasi": dict(headVariant="wide", eyesVariant="round", mouthVariant="grin", patternVariant="patch", bodyVariant="chest"),
}
OPTIONAL = ("pattern", "blaze", "hair")  # parts that only appear when asked for


def query(pet: dict, index: int) -> tuple[str, str]:
    dog = pet["Type"] == 1
    parts = PARTS[pet["Name"]]
    options = {
        "seed": pet["Name"],
        "furColor": (DOG_FUR if dog else CAT_FUR)[pet["Color1"]],
        "backgroundColor": WALLS[index % len(WALLS)],
        "sceneProbability": 0,
        "collarProbability": 0,  # shelter animals: no collars, no toys
        "toyProbability": 0,
        **parts,
    }
    for part in OPTIONAL:
        if dog or part == "pattern":
            options[f"{part}Probability"] = 100 if f"{part}Variant" in parts else 0
    return ("dogs" if dog else "cats"), urllib.parse.urlencode(options)


def main() -> None:
    roster = json.loads((ROOT / "web" / "data" / "roster.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for index, pet in enumerate(roster):
        style, q = query(pet, index)
        request = urllib.request.Request(API.format(style=style, query=q), headers={"User-Agent": "fetch-portraits"})
        with urllib.request.urlopen(request, timeout=30) as response:
            svg = response.read()
        text = svg.decode("utf-8")
        if not text.lstrip().startswith("<svg") or "<script" in text or "javascript:" in text:
            raise SystemExit(f"{pet['Name']}: unexpected content, not saved")
        (OUT / f"{pet['id']}.svg").write_bytes(svg)
        total += len(svg)
        print(f"{pet['id']} {pet['Name']:10s} {style} {len(svg):6d} bytes")
    print(f"{len(roster)} files, {total / 1024:.0f} KB -> {OUT}")


if __name__ == "__main__":
    main()
