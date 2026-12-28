import { loadModel, showNotice, SYNTHETIC_NOTICE } from "./load.js";
import { predict } from "./model.js";

const BANDS = ["Same day", "Days 1–7", "Days 8–30", "Days 31–90", "Still waiting at 100 days"];

// Fields the form does not ask for yet, with neutral values.
const DEFAULTS = { Breed2: 0, Color1: 1, Color2: 0, Color3: 0, FurLength: 1, Quantity: 1, Fee: 0, State: 41326, VideoAmt: 0 };

const $ = (id) => document.getElementById(id);
const form = $("pet");
let model = null;
let coveredDays = 0;

function readPet() {
  const pet = { ...DEFAULTS };
  for (const [key, value] of new FormData(form)) {
    pet[key] = key === "Name" || key === "Description" ? value : Number(value);
  }
  return pet;
}

function render() {
  if (!model) return;
  const { dist, stillWaitingAt100, days } = predict(readPet(), model);
  const total = Math.max(1, Math.round(days));
  const cost = Math.max(0, Number($("cost").value) || 0);
  coveredDays = Math.min(coveredDays, total);

  $("days").textContent = total;
  $("still").textContent = `${Math.round(stillWaitingAt100 * 100)}%`;
  $("bill").textContent = Math.round(total * cost).toLocaleString("en-MY");
  $("totalDays").textContent = total;
  $("coveredDays").textContent = coveredDays;
  $("covered").style.width = `${(coveredDays / total) * 100}%`;

  let last = 0;
  for (const button of document.querySelectorAll("button[data-days]")) {
    const n = Math.min(total - coveredDays, Number(button.dataset.days));
    button.hidden = n === last;
    button.textContent = n === 1 ? "A day" : n === 7 ? "A week" : n === 30 ? "A month" : `${n} days`;
    last = n;
  }
  $("bands").replaceChildren(
    ...dist.map((p, i) => {
      const li = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = BANDS[i];
      const bar = document.createElement("span");
      bar.className = "bar";
      const fill = document.createElement("i");
      fill.style.width = `${p * 100}%`;
      bar.append(fill);
      const pct = document.createElement("span");
      pct.className = "pct";
      pct.textContent = `${Math.round(p * 100)}%`;
      li.append(label, bar, pct);
      return li;
    }),
  );
}

form.addEventListener("input", () => { coveredDays = 0; render(); });
$("cost").addEventListener("input", render);
document.querySelectorAll("button[data-days]").forEach((button) =>
  button.addEventListener("click", () => { coveredDays += Number(button.dataset.days); render(); }),
);

try {
  const loaded = await loadModel();
  model = loaded.model;
  if (loaded.synthetic) showNotice(SYNTHETIC_NOTICE);
  render();
} catch (error) {
  showNotice(`Could not load the model: ${error.message}`);
}
