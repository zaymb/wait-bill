// Writes docs/media/cover.html from the demo roster, then:
//   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
//     --window-size=1280,720 --screenshot=docs/media/cover.png file://$PWD/docs/media/cover.html
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { predict } from "../../web/js/model.js";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..", "..", "web");
const model = JSON.parse(readFileSync(join(web, "model", "model.json"), "utf8"));
const roster = JSON.parse(readFileSync(join(web, "data", "roster.json"), "utf8"))
  .map((pet) => ({ ...pet, days: Math.max(1, Math.round(predict(pet, model).days)) }))
  .sort((a, b) => b.days - a.days);
const [first, ...rest] = roster;
const portrait = (pet) => `<img src="../../web/img/pets/${pet.id}.svg" alt="">`;
const queue = rest.map((pet) => `<li>${portrait(pet)}<b>${pet.days}</b></li>`).join("");

writeFileSync(join(here, "cover.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>The Wait Bill, cover</title>
<style>
  :root { --wall: #e3efe8; --paper: #fff; --ink: #17302b; --ink-soft: #4c655f; --red: #d42a20;
    --body: "Avenir Next", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    --num: "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif; }
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1280px; height: 720px; background: var(--wall); color: var(--ink); font-family: var(--body); }
  body { padding: 56px 64px 44px; display: flex; flex-direction: column; }
  .top { display: grid; grid-template-columns: 1fr 470px; gap: 48px; align-items: center; }
  h1 { margin: 0; font: 800 132px/0.92 var(--num); letter-spacing: -0.01em; }
  .lede { margin: 26px 0 0; max-width: 17em; font-size: 31px; line-height: 1.3; color: var(--ink-soft); }
  .lede b { color: var(--ink); }
  .lead { display: grid; grid-template-columns: 200px 1fr; gap: 26px; align-items: center; padding: 28px; border-radius: 34px; background: var(--paper); }
  .lead img { display: block; width: 200px; border-radius: 22%; }
  .lead p { margin: 12px 0 0; font-size: 22px; font-weight: 700; text-align: center; }
  .cal { position: relative; padding: 34px 8px 14px; border: 3px solid var(--ink); border-radius: 14px; background: var(--paper); text-align: center;
    box-shadow: 0 7px 0 -3px var(--paper), 0 7px 0 0 var(--ink), 0 14px 0 -6px var(--paper), 0 14px 0 -3px var(--ink); }
  .cal::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 24px; border-radius: 10px 10px 0 0;
    background: radial-gradient(circle at 28% 50%, #fff 4px, transparent 4.5px), radial-gradient(circle at 72% 50%, #fff 4px, transparent 4.5px), var(--red); }
  .cal b { display: block; font: 800 150px/1 var(--num); color: var(--red); }
  .cal span { display: block; font-size: 20px; color: var(--ink-soft); }
  ol { display: grid; grid-template-columns: repeat(${rest.length}, 1fr); gap: 10px; margin: auto 0 0; padding: 0; list-style: none; }
  li img { display: block; width: 100%; border-radius: 22%; }
  li b { display: block; margin-top: 4px; font: 800 24px/1 var(--num); color: var(--red); text-align: center; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <h1>The Wait Bill</h1>
      <p class="lede">Predict how long each shelter animal will wait. Price the wait. <b>Pay it down, longest first.</b></p>
    </div>
    <div class="lead">
      <div>${portrait(first)}<p>${first.Name}</p></div>
      <div class="cal"><b>${first.days}</b><span>days expected in care</span></div>
    </div>
  </div>
  <ol>${queue}</ol>
</body>
</html>
`);
console.log(`cover.html: ${first.Name} ${first.days} days, ${rest.length} more`);
