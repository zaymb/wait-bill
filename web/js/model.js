// Wait-time model, evaluated entirely in the browser. No server, no API calls.
//
// Mirrors model/features.py and model/hazard.py. test/parity.mjs checks that this
// file and the Python code agree on the same rows; change them together.

const WORD = /[^ \t\n\r]+/g;

const text = (v) => (v === null || v === undefined || Number.isNaN(v) ? "" : String(v));

// Python's len() counts code points; JS .length counts UTF-16 units.
const codePoints = (s) => Array.from(s).length;

export function featurize(pet, model) {
  const { lookups, mixed_breed_code: MIXED } = model;
  const name = text(pet.Name).trim();
  const desc = text(pet.Description);
  const breed1 = Math.trunc(pet.Breed1);
  const breed2 = Math.trunc(pet.Breed2);
  const colors = [pet.Color1, pet.Color2, pet.Color3].map((c) => Math.trunc(c));
  const mixed = breed1 === MIXED || (breed2 !== 0 && breed2 !== breed1);
  return [
    +pet.Type,
    +pet.Age,
    +pet.Gender,
    +pet.MaturitySize,
    +pet.FurLength,
    +pet.Vaccinated,
    +pet.Dewormed,
    +pet.Sterilized,
    +pet.Health,
    +pet.Quantity,
    +pet.Fee,
    +pet.PhotoAmt,
    +pet.VideoAmt,
    colors[0],
    colors.filter((c) => c !== 0).length,
    mixed ? 1 : 0,
    lookups.breed1_freq[String(breed1)] ?? 0,
    lookups.state_freq[String(Math.trunc(pet.State))] ?? 0,
    name ? 1 : 0,
    codePoints(desc),
    (desc.match(WORD) ?? []).length,
  ];
}

function treeValue(tree, x) {
  let i = 0;
  while (!tree.leaf[i]) {
    i = x[tree.feature[i]] <= tree.threshold[i] ? tree.left[i] : tree.right[i];
  }
  return tree.value[i];
}

// P(adopted in interval k | still waiting at k), for k = 0..n_intervals-1.
export function hazards(features, model) {
  const out = [];
  for (let k = 0; k < model.n_intervals; k++) {
    const x = [...features, k];
    let raw = model.baseline;
    for (const tree of model.trees) raw += treeValue(tree, x);
    out.push(1 / (1 + Math.exp(-raw)));
  }
  return out;
}

// P(AdoptionSpeed = c) for c = 0..4; the last entry is "still waiting after 100 days".
export function distribution(h) {
  const dist = [];
  let waiting = 1;
  for (const hk of h) {
    dist.push(waiting * hk);
    waiting *= 1 - hk;
  }
  dist.push(waiting);
  return dist;
}

// Expected days in care within the first `horizon_days` after listing.
export function expectedDays(dist, model) {
  const days = [...model.interval_mid_days, model.horizon_days];
  return dist.reduce((sum, p, c) => sum + p * days[c], 0);
}

export function predict(pet, model) {
  const dist = distribution(hazards(featurize(pet, model), model));
  return { dist, stillWaitingAt100: dist[dist.length - 1], days: expectedDays(dist, model) };
}
