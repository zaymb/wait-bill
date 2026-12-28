import { loadModel, showNotice, SYNTHETIC_NOTICE } from "./load.js";
import { predict } from "./model.js";
import { RULES, adopt, advance, arrears, donate, fresh, matchedIds, quote, target, totals, uncovered, view } from "./ledger.js";

const STORE = "waitbill.state.v2";
const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

let animals = [];
let state = fresh();
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (saved?.v === 2) state = saved;
} catch { /* start fresh */ }
localStorage.removeItem("waitbill.covered.v1");
const save = () => localStorage.setItem(STORE, JSON.stringify(state));

const money = (sen, digits) => `RM ${(sen / 100).toLocaleString("en-MY", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
const rm = (sen) => money(sen, sen % 100 ? 2 : 0);
const rm2 = (sen) => money(sen, 2);
const ageText = (months) => {
  const n = months < 12 ? months : Math.floor(months / 12);
  return `${n} ${months < 12 ? "month" : "year"}${n === 1 ? "" : "s"} old`;
};
const plural = (n) => `${n} ${n === 1 ? "day" : "days"}`;
const nameOf = (id) => animals.find((a) => a.id === id)?.Name ?? id;

function calendar(days, covered) {
  const cal = el("div", covered ? "cal covered" : "cal");
  cal.append(el("b", null, String(days)), el("span", null, "days expected in care"));
  return cal;
}

function row(animal, matched, lead) {
  const r = view(state, animal.id);
  const bill = target(state, animal);
  const left = uncovered(state, animal);
  const unpaid = arrears(state, animal);
  const li = el("li", lead ? "pet lead" : "pet");

  const face = el("div", "face");
  const img = el("img");
  img.src = `img/pets/${animal.id}.svg`; // DiceBear Dogs and Cats, CC0 1.0; see tools/fetch_portraits.py
  img.alt = "";
  img.width = img.height = 120;
  face.append(img);

  const words = el("div", "words");
  words.append(
    el("h2", null, animal.Name),
    el("p", "meta", `${animal.Type === 1 ? "Dog" : "Cat"}, ${ageText(animal.Age)}. ${Math.round(animal.still * 100)}% chance of still waiting at 100 days.`),
    el("p", "desc", animal.Description),
  );
  if (lead) {
    words.append(el("p", "why", `${animal.Name} is first because no one here is expected to wait longer. ` +
      `A page sorted by popularity would show ${animal.Name} last.`));
  }
  if (matched) words.append(el("p", "badge", "A sponsor doubles each day you cover"));

  const money = el("div", "money");
  const leftLine = el("p", "left");
  if (left) leftLine.append(el("span", null, rm(left * RULES.rateSen)), ` still uncovered. ${r.pledged} of ${bill} days covered.`);
  else leftLine.append(el("span", null, `All ${bill} days`), " are covered.");
  const meter = el("div", "meter");
  const paidFill = el("div", "meter-fill paid");
  paidFill.style.width = `${(r.released / bill) * 100}%`;
  const heldFill = el("div", "meter-fill");
  heldFill.style.width = `${((r.pledged - r.released) / bill) * 100}%`;
  meter.append(paidFill, heldFill);
  meter.setAttribute("role", "img");
  meter.setAttribute("aria-label", `${r.pledged} of ${bill} days covered, ${r.released} already paid to the shelter`);

  const notes = [];
  if (state.day > 0) notes.push(`Day ${state.day} in care, ${plural(r.released)} paid to the shelter.`);
  if (unpaid) notes.push(`${plural(unpaid)} so far came out of the shelter's own pocket.`);
  if (state.day >= animal.days) notes.push("Past the predicted wait. The bill now runs a week ahead.");

  const actions = el("div", "actions");
  for (const days of [1, 7, 30]) {
    const give = Math.min(days, left);
    const label = days === 1 ? "A day" : days === 7 ? "A week" : "A month";
    const button = el("button", null, lead && give ? `${label}, ${rm(give * RULES.rateSen)}` : label);
    button.type = "button";
    button.disabled = left === 0;
    button.addEventListener("click", () => checkout(animal, days));
    actions.append(button);
  }
  const home = el("button", "link went-home", "Went home (demo)");
  home.type = "button";
  home.addEventListener("click", () => { adopt(state, animals, animal.id); save(); render(); });

  money.append(leftLine, meter);
  if (notes.length) money.append(el("p", "small", notes.join(" ")));
  money.append(actions, home);

  li.append(face, words, calendar(animal.days, left === 0), money);
  return li;
}

function movedText(moved, generalDays) {
  const parts = moved.map((m) => `${plural(m.days)} moved to ${nameOf(m.id)}`);
  if (generalDays) parts.push(`${plural(generalDays)} wait in the shelter's general care fund`);
  return parts;
}

function eventText(e) {
  if (e.type === "donate") {
    const match = e.matchDays ? ` The sponsor matched ${plural(e.matchDays)} more.` : "";
    return `A donor covered ${plural(e.days)} for ${nameOf(e.id)} (${rm(e.sen)}).${match}`;
  }
  if (e.type === "payout") {
    const gap = e.unpaidDays ? ` ${plural(e.unpaidDays)} of care to date have no cover.` : "";
    return `Weekly payout: ${rm(e.sen)} to the shelter for ${plural(e.days)} of care actually given.${gap}`;
  }
  const parts = [];
  if (e.paidDays) parts.push(`${plural(e.paidDays)} of care paid`);
  if (e.grantDays) parts.push(`${plural(e.grantDays)} went along as a going-home grant`);
  parts.push(...movedText(e.moved, e.generalDays));
  return `${nameOf(e.id)} went home.${parts.length ? ` ${parts.join(", ")}.` : " No unused days were left."}`;
}

function homeText(animal) {
  const r = view(state, animal.id);
  const e = state.events.find((x) => x.type === "adopted" && x.id === animal.id);
  const parts = [`${plural(r.released)} of care paid for by donors`];
  if (r.grant) parts.push(`${plural(r.grant)} went along as a going-home grant (${rm(r.grant * RULES.rateSen)})`);
  parts.push(...movedText(e.moved, e.generalDays));
  const self = arrears(state, animal);
  if (self) parts.push(`${plural(self)} out of the shelter's own pocket`);
  return `${animal.Name} went home on day ${r.adoptedOn}; the prediction was ${animal.days}. ${parts.join(", ")}.`;
}

function render() {
  const open = animals.filter((a) => view(state, a.id).adoptedOn === null);
  const gone = animals.filter((a) => view(state, a.id).adoptedOn !== null);
  const matched = matchedIds(state, animals);
  const t = totals(state, animals);

  const rows = open.map((a, i) => row(a, matched.has(a.id), i === 0));
  $("roster").replaceChildren(...rows.slice(0, 1));
  $("rest").replaceChildren(...rows.slice(1));
  $("rate").textContent = rm(RULES.rateSen);
  $("sumDays").textContent = t.expectedDays.toLocaleString("en-MY");
  $("sumCovered").textContent = t.coveredDays.toLocaleString("en-MY");
  $("sumHeld").textContent = rm(t.heldSen);
  $("sumPaid").textContent = rm(t.paidSen);
  $("sumPool").textContent = rm(t.poolSen);
  $("sumUnpaid").textContent = t.unpaidDays.toLocaleString("en-MY");
  $("clock").textContent = state.day;

  $("homeSection").hidden = gone.length === 0;
  $("home").replaceChildren(...gone.map((a) => el("li", null, homeText(a))));

  $("ledgerSection").hidden = state.events.length === 0;
  $("ledger").replaceChildren(...[...state.events].reverse().map((e) => {
    const li = el("li");
    li.append(el("span", "when", `Day ${e.day}`), eventText(e));
    return li;
  }));
}

function checkout(animal, days) {
  const dialog = $("checkout");
  const q = quote(state, animals, animal.id, days);
  $("coDays").textContent = plural(q.days);
  $("coName").textContent = animal.Name;
  $("coCareLabel").textContent = `Care, ${plural(q.days)} at ${rm(RULES.rateSen)}`;
  $("coCare").textContent = rm2(q.amountSen);
  $("coMatchRow").hidden = q.matchDays === 0;
  $("coMatchLabel").textContent = `Sponsor match, ${plural(q.matchDays)} more`;
  $("coFee").textContent = rm2(q.feeSen);
  $("coTotal").textContent = rm2(q.totalSen);
  $("coPromise").textContent =
    `All ${rm2(q.amountSen)} goes to ${animal.Name}'s care. It is held and paid to the shelter weekly, only for days ` +
    `${animal.Name} is actually there. If ${animal.Name} goes home early, up to two weeks of unused days go along as a ` +
    "going-home grant and the rest moves to the animal waiting longest.";
  dialog.onclose = () => {
    if (dialog.returnValue !== "pay") return;
    donate(state, animals, animal.id, days);
    save();
    render();
  };
  dialog.returnValue = "";
  dialog.showModal();
}

$("advance").addEventListener("click", () => { advance(state, animals); save(); render(); });
$("reset").addEventListener("click", () => {
  state = fresh();
  localStorage.removeItem(STORE);
  render();
});

try {
  const [{ model, synthetic }, roster] = await Promise.all([
    loadModel(),
    fetch("data/roster.json").then((res) => res.json()),
  ]);
  if (synthetic) showNotice(SYNTHETIC_NOTICE);
  animals = roster
    .map((pet) => {
      const { days, stillWaitingAt100 } = predict(pet, model);
      return { ...pet, days: Math.max(1, Math.round(days)), still: stillWaitingAt100 };
    })
    .sort((a, b) => b.days - a.days || b.still - a.still);
  render();
} catch (error) {
  showNotice(`Could not load the shelter: ${error.message}`);
}
