// Checks the money path in web/js/ledger.js.
//
//   node web/test/ledger.mjs
//
// Exits non-zero on the first failed assertion.
import assert from "node:assert/strict";
import { RULES, adopt, advance, arrears, donate, fresh, matchedIds, quote, target, totals, uncovered, view } from "../js/ledger.js";

// Six animals, longest predicted wait first. With matchShare 1/3 the first two are matched.
const roster = () => [80, 70, 60, 40, 30, 10].map((days, i) => ({ id: `t${i}`, days }));

// Every day a donor or the sponsor paid for is held, paid out, or in the general fund.
function conserved(state, animals) {
  const t = totals(state, animals);
  assert.equal(t.givenSen + t.matchedSen, t.heldSen + t.paidSen, "days are conserved");
  assert.equal(t.matchedSen, RULES.poolSen - state.poolSen, "pool spend equals matched days");
  assert.ok(state.poolSen >= 0, "pool never goes negative");
  for (const a of animals) {
    const r = view(state, a.id);
    assert.ok(r.released <= Math.min(r.pledged, r.adoptedOn ?? state.day), "never paid for a day not yet spent in care");
  }
}

{
  const animals = roster(), state = fresh();
  assert.deepEqual([...matchedIds(state, animals)], ["t0", "t1"]);

  // A matched animal: 7 donor days bring 7 sponsor days, and the 1.5% fee sits on top.
  const q = donate(state, animals, "t0", 7);
  assert.deepEqual(q, { days: 7, matchDays: 7, amountSen: 2100, feeSen: 32, totalSen: 2132 });
  assert.equal(view(state, "t0").pledged, 14);
  assert.equal(state.poolSen, RULES.poolSen - 2100);

  // An unmatched animal gets exactly what the donor paid for.
  assert.equal(donate(state, animals, "t3", 30).matchDays, 0);
  assert.equal(view(state, "t3").pledged, 30);

  // Cover never exceeds the bill, and the match only fills what is left.
  assert.deepEqual(quote(state, animals, "t5", 30), { days: 10, matchDays: 0, amountSen: 3000, feeSen: 45, totalSen: 3045 });
  donate(state, animals, "t1", 30);
  donate(state, animals, "t1", 30);
  assert.equal(view(state, "t1").pledged, 70);
  assert.equal(uncovered(state, animals[1]), 0);
  assert.equal(quote(state, animals, "t1", 7).totalSen, 0);
  conserved(state, animals);

  // Nothing reaches the shelter until days are spent in care.
  assert.equal(totals(state, animals).paidSen, 0);
  assert.equal(advance(state, animals), 7 + 7 + 7); // t0, t1, t3 each had a covered week
  assert.equal(totals(state, animals).paidSen, 21 * RULES.rateSen);
  assert.equal(arrears(state, animals[2]), 7); // t2 has no cover: the shelter paid that week
  conserved(state, animals);

  // Cover bought late still pays for days already spent.
  donate(state, animals, "t2", 7);
  assert.equal(arrears(state, animals[2]), 0);
  assert.equal(advance(state, animals), 7 + 7 + 7 + 7); // t0, t1, t3 and t2's back week
  conserved(state, animals);

  // t3 goes home on day 14 with 16 unused days: 14 go along, 2 move to the longest wait.
  const event = adopt(state, animals, "t3");
  assert.equal(event.grantDays, 14);
  assert.deepEqual(event.moved, [{ id: "t0", days: 2 }]);
  assert.equal(view(state, "t3").pledged, 14 + 14);
  assert.equal(view(state, "t0").pledged, 14 + 2);
  assert.equal(uncovered(state, animals[3]), 0);
  assert.equal(adopt(state, animals, "t3"), null);
  assert.equal(donate(state, animals, "t3", 7).days, 0);
  assert.deepEqual([...matchedIds(state, animals)], ["t0", "t1"]); // five open animals, top two matched
  conserved(state, animals);
}

{
  // The pool runs dry: the match stops at what is left, the donor's days still count.
  const animals = roster(), state = fresh({ ...RULES, poolSen: 3 * RULES.rateSen });
  const q = donate(state, animals, "t0", 7);
  assert.equal(q.matchDays, 3);
  assert.equal(state.poolSen, 0);
  assert.equal(donate(state, animals, "t0", 7).matchDays, 0);
}

{
  // An animal that outlasts its prediction keeps a payout period open for cover.
  const animals = roster(), state = fresh();
  donate(state, animals, "t5", 30);
  assert.equal(uncovered(state, animals[5]), 0);
  advance(state, animals, 14);
  assert.equal(target(state, animals[5]), 21);
  assert.equal(uncovered(state, animals[5]), 11);
  assert.equal(view(state, "t5").released, 10);
  assert.equal(arrears(state, animals[5]), 4);
}

{
  // Leftover days with nowhere to go wait in the shelter's general fund.
  const animals = [{ id: "only", days: 30 }], state = fresh();
  donate(state, animals, "only", 30);
  donate(state, animals, "only", 30);
  const event = adopt(state, animals, "only");
  assert.equal(event.grantDays, 14);
  assert.equal(event.generalDays, 16);
  assert.equal(state.generalDays, 16);
  conserved(state, animals);
}

console.log("OK: ledger rules hold");
