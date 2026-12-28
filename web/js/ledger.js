// The money path: who pays, where the money sits, when it reaches the shelter.
// Plain functions over a plain state object, so the page and web/test/ledger.mjs
// run the same code. Everything is counted in whole days of care and whole sen.
//
// The rules in one place:
//   - A donor buys days of care for one animal at a fixed rate. The payment fee is
//     added on top, so the full amount goes to care.
//   - A sponsor pool matches donor days one for one, only on the animals with the
//     longest predicted waits, while the pool lasts.
//   - Days are held and paid to the shelter in arrears, only for days the animal
//     actually spent in care.
//   - When an animal goes home with unused days, up to two weeks of them go with it
//     as a going-home grant and the rest moves to whoever is now waiting longest.
//
// Where the figures come from is on web/how.html.

export const RULES = {
  rateSen: 300, // care cost per animal per day
  feeBps: 150, // payment fee in hundredths of a percent, charged on top
  payoutEveryDays: 7,
  grantMaxDays: 14,
  matchShare: 1 / 3, // share of the roster, longest waits first, that is matched
  poolSen: 60000, // sponsor matching pool at the start
};

export function fresh(rules = RULES) {
  return { v: 2, day: 0, poolSen: rules.poolSen, generalDays: 0, animals: {}, events: [] };
}

function record(state, id) {
  return (state.animals[id] ??= { pledged: 0, released: 0, grant: 0, adoptedOn: null });
}

export function view(state, id) {
  return state.animals[id] ?? { pledged: 0, released: 0, grant: 0, adoptedOn: null };
}

const isOpen = (state, id) => view(state, id).adoptedOn === null;

// Days this animal's bill runs to. An animal that outlasts its prediction always
// has the next payout period open for cover.
export function target(state, animal, rules = RULES) {
  const r = view(state, animal.id);
  if (r.adoptedOn !== null) return r.released + r.grant;
  return Math.max(animal.days, state.day + rules.payoutEveryDays);
}

export function uncovered(state, animal, rules = RULES) {
  if (!isOpen(state, animal.id)) return 0;
  return Math.max(0, target(state, animal, rules) - view(state, animal.id).pledged);
}

// Days in care so far that nobody has covered: the shelter paid for these itself.
export function arrears(state, animal) {
  const r = view(state, animal.id);
  const elapsed = r.adoptedOn ?? state.day;
  return Math.max(0, elapsed - r.pledged);
}

// `animals` is always the roster sorted longest predicted wait first.
export function matchedIds(state, animals, rules = RULES) {
  const open = animals.filter((a) => isOpen(state, a.id));
  return new Set(open.slice(0, Math.ceil(open.length * rules.matchShare)).map((a) => a.id));
}

// What a payment of `days` for one animal would do, without doing it.
export function quote(state, animals, id, days, rules = RULES) {
  const animal = animals.find((a) => a.id === id);
  const left = animal ? uncovered(state, animal, rules) : 0;
  const d = Math.max(0, Math.min(Math.floor(days), left));
  const fromPool = Math.floor(state.poolSen / rules.rateSen);
  const matchDays = matchedIds(state, animals, rules).has(id) ? Math.min(d, left - d, fromPool) : 0;
  const amountSen = d * rules.rateSen;
  const feeSen = Math.ceil((amountSen * rules.feeBps) / 10000);
  return { days: d, matchDays, amountSen, feeSen, totalSen: amountSen + feeSen };
}

export function donate(state, animals, id, days, rules = RULES) {
  const q = quote(state, animals, id, days, rules);
  if (q.days === 0) return q;
  record(state, id).pledged += q.days + q.matchDays;
  state.poolSen -= q.matchDays * rules.rateSen;
  state.events.push({ type: "donate", day: state.day, id, days: q.days, matchDays: q.matchDays, sen: q.amountSen });
  return q;
}

// Pay the shelter for every covered day spent in care that has not been paid yet.
function settle(state, id, upTo) {
  const r = record(state, id);
  const due = Math.max(0, Math.min(r.pledged, upTo) - r.released);
  r.released += due;
  return due;
}

export function advance(state, animals, days = RULES.payoutEveryDays, rules = RULES) {
  state.day += days;
  let paidDays = 0;
  for (const a of animals) if (isOpen(state, a.id)) paidDays += settle(state, a.id, state.day);
  const unpaidDays = animals.reduce((sum, a) => sum + (isOpen(state, a.id) ? arrears(state, a) : 0), 0);
  state.events.push({ type: "payout", day: state.day, days: paidDays, sen: paidDays * rules.rateSen, unpaidDays });
  return paidDays;
}

export function adopt(state, animals, id, rules = RULES) {
  if (!isOpen(state, id)) return null;
  const r = record(state, id);
  const paidDays = settle(state, id, state.day);
  const leftover = r.pledged - r.released;
  const grantDays = Math.min(leftover, rules.grantMaxDays);
  let toMove = leftover - grantDays;
  r.grant = grantDays;
  r.pledged = r.released + grantDays;
  r.adoptedOn = state.day;

  const moved = [];
  for (const a of animals) {
    if (toMove === 0) break;
    const give = Math.min(toMove, uncovered(state, a, rules));
    if (give === 0) continue;
    record(state, a.id).pledged += give;
    moved.push({ id: a.id, days: give });
    toMove -= give;
  }
  state.generalDays += toMove;

  const event = { type: "adopted", day: state.day, id, paidDays, grantDays, moved, generalDays: toMove };
  state.events.push(event);
  return event;
}

export function totals(state, animals, rules = RULES) {
  let held = state.generalDays, paid = 0, covered = 0, expected = 0, unpaid = 0;
  for (const a of animals) {
    const r = view(state, a.id);
    held += r.pledged - r.released - r.grant;
    paid += r.released + r.grant;
    covered += r.pledged;
    expected += target(state, a, rules);
    unpaid += arrears(state, a);
  }
  const given = state.events.reduce((sum, e) => sum + (e.type === "donate" ? e.days : 0), 0);
  const matched = state.events.reduce((sum, e) => sum + (e.type === "donate" ? e.matchDays : 0), 0);
  return {
    expectedDays: expected,
    coveredDays: covered + state.generalDays,
    unpaidDays: unpaid,
    heldSen: held * rules.rateSen,
    paidSen: paid * rules.rateSen,
    givenSen: given * rules.rateSen,
    matchedSen: matched * rules.rateSen,
    poolSen: state.poolSen,
  };
}
