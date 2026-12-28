// Records the demo video: drives the real page in headless Chrome, frame by frame,
// with on-screen captions, then hands the frames to ffmpeg.
//
//   node tools/make_video.mjs            writes tmp/video/wait-bill-demo.mp4
//   node tools/make_video.mjs --quick    first scenes only, for checking the look
//
// If tmp/voice/manifest.json exists (python3 tools/make_voice.py), each caption is timed to
// its narration clip and the clips are mixed in; tmp/voice/music.mp3, if present, goes
// underneath. Without them the video is silent and captions are timed for reading.
//
// Needs Google Chrome and ffmpeg. The notebook scenes read notebook/out/wait_bill.html
// (uv run python notebook/build.py --execute, then
//  uv run jupyter nbconvert --to html notebook/out/wait_bill.executed.ipynb --output wait_bill.html).
// No dependencies: Chrome is driven over its DevTools socket.

import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "tmp", "video");
const FRAMES = join(OUT, "frames");
const FPS = 30;
const W = 1280, H = 720, SCALE = 1.5;
const QUICK = process.argv.includes("--quick");
const LINKS = process.env.VIDEO_LINKS ?? "Demo, notebook and code: links in the description";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// ---------- what the browser downloads, measured ----------
function pageWeight() {
  // gzip level 5 reproduces what the demo's host (GitHub Pages) sends: 140,398 bytes here against 140,406 measured live.
  const py = `
import gzip, glob, json
files = ["index.html", "css/style.css", "js/shelter.js", "js/model.js", "js/load.js", "js/ledger.js", "model/model.json", "data/roster.json"]
size = lambda f: len(gzip.compress(open(f, "rb").read(), 5))
pets = sorted(glob.glob("img/pets/*.svg"))
print(json.dumps([[f, size(f)] for f in files] + [[f"img/pets ({len(pets)} portraits)", sum(map(size, pets))]]))`;
  const run = spawnSync("python3", ["-I", "-c", py], { cwd: join(ROOT, "web"), encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout);
}

const CARD_CSS = `
  html,body{margin:0;height:100%;background:#e3efe8;color:#17302b;font-family:"Avenir Next","Avenir",system-ui,sans-serif}
  main{box-sizing:border-box;height:100%;padding:70px 110px 150px;display:flex;flex-direction:column;justify-content:center}
  h1{font:800 64px/1.05 "Avenir Next Condensed","Avenir Next",sans-serif;margin:0 0 22px}
  p{font-size:26px;line-height:1.4;margin:0 0 12px;max-width:26em}
  table{border-collapse:collapse;font-size:22px;background:#fff;width:760px}
  td,th{padding:7px 18px;text-align:left;border-bottom:1px solid #d5e3db} td:last-child,th:last-child{text-align:right;font-variant-numeric:tabular-nums}
  tfoot th{font-size:26px;border-bottom:0;color:#d42a20}`;

function weightCard() {
  const rows = pageWeight();
  const total = rows.reduce((n, r) => n + r[1], 0);
  const kb = (n) => (n / 1000).toFixed(1) + " KB";
  return `<!doctype html><meta charset="utf-8"><style>${CARD_CSS}</style><main>
    <h1>What your browser downloads</h1>
    <table><tbody>${rows.map(([f, n]) => `<tr><td>${f}</td><td>${kb(n)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><th>Whole page, compressed</th><th>${Math.round(total / 1000)} KB</th></tr>
    <tr><th>Calls to a server after that</th><th>0</th></tr></tfoot></table></main>`;
}

function endCard() {
  return `<!doctype html><meta charset="utf-8"><style>${CARD_CSS} main{align-items:flex-start}</style><main>
    <h1>The Wait Bill</h1><p>The longest waits, paid for first.</p><p>${LINKS}</p></main>`;
}

const STAGE = `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#e3efe8}
  iframe{position:absolute;left:0;top:0;width:${W}px;height:${H}px;border:0;background:#e3efe8}
  #cap{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;padding:18px 90px 22px;background:rgba(23,48,43,.94);
       color:#fff;font:600 27px/1.32 "Avenir Next","Avenir",system-ui,sans-serif;text-align:center;display:none}
  #cur{position:absolute;left:0;top:0;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;
       background:rgba(255,207,74,.6);border:3px solid #17302b;box-sizing:border-box;display:none;pointer-events:none}
</style><iframe id="v"></iframe><div id="cur"></div><div id="cap"></div>`;

// ---------- static server ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const send = (body, type = "text/html; charset=utf-8") => { res.writeHead(200, { "content-type": type }); res.end(body); };
  if (path === "/__stage") return send(STAGE);
  if (path === "/__weight") return send(weightCard());
  if (path === "/__end") return send(endCard());
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  let body = readFileSync(file);
  if (path.endsWith("wait_bill.html")) {   // keep the recording offline: drop the two CDN scripts nbconvert adds
    body = body.toString().replace(/<script[^>]*src="https?:[^"]*"[^>]*><\/script>/g, "");
  }
  send(body, TYPES[extname(file)] ?? "application/octet-stream");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ---------- Chrome over the DevTools socket ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
const profile = join(OUT, "profile");
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`, "--hide-scrollbars", "--no-first-run", "--disable-extensions", "--mute-audio", "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"] });
const wsBrowser = await new Promise((ok, bad) => {
  let buf = "";
  chrome.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); });
  setTimeout(() => bad(new Error("Chrome did not start")), 15000);
});
const port = new URL(wsBrowser).port;
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const cdp = (method, params = {}) => new Promise((ok, bad) => {
  const id = ++seq;
  waiting.set(id, (m) => (m.error ? bad(new Error(`${method}: ${m.error.message}`)) : ok(m.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const js = async (expression) => {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
await cdp("Page.navigate", { url: `${BASE}/__stage` });
await sleep(400);

// ---------- recording primitives ----------
const list = [];            // [file, seconds]
let n = 0, clock = 0;
const VOICE = existsSync(join(ROOT, "tmp/voice/manifest.json"))
  ? JSON.parse(readFileSync(join(ROOT, "tmp/voice/manifest.json"), "utf8")) : null;
const MUSIC = join(ROOT, "tmp/voice/music.mp3");
const GAP = 0.3;            // silence between two narration lines
const spoken = [];          // [clip, start second]
let voiceEnd = 0;
async function snap(seconds) {
  const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 93 });
  const file = join(FRAMES, `f${String(++n).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  list.push([file, seconds]);
  clock += seconds;
}
const hold = (seconds) => snap(seconds);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const DOC = `document.getElementById("v").contentDocument`;
const WIN = `document.getElementById("v").contentWindow`;

async function go(path, zoom = 1) {
  await js(`new Promise((ok) => { const f = document.getElementById("v"); f.onload = () => ok(1); f.src = ${JSON.stringify(BASE + path)}; })`);
  await sleep(700);
  await js(`(() => { const d = ${DOC}; const s = d.createElement("style");
    s.textContent = "*{transition:none!important;animation:none!important;scroll-behavior:auto!important}dialog#checkout{margin-top:34px}" + ${JSON.stringify(zoom === 1 ? "" : `html{zoom:${zoom}}`)};
    d.head.append(s); return 1; })()`);
  await sleep(150);
}
async function caption(text) {
  if (clock < voiceEnd + GAP && clock > 0) await hold(voiceEnd + GAP - clock);   // let the last line finish
  await js(`(() => { const c = document.getElementById("cap"); c.textContent = ${JSON.stringify(text ?? "")}; c.style.display = ${text ? '"block"' : '"none"'}; return 1; })()`);
  const clip = text && VOICE?.[text];
  if (clip) { spoken.push([clip.file, clock]); voiceEnd = clock + clip.seconds; }
  else if (text && VOICE) throw new Error(`no narration clip for: ${text}`);
}
// Show a caption for as long as it takes to say (or, with no narration, to read).
async function say(text, extra = 0) {
  await caption(text);
  await hold((VOICE ? VOICE[text].seconds : Math.max(2.6, text.length / 15.5)) + extra);
}
// After a caption and some action: stay until the line has been said.
async function settle(reading = 3) {
  await hold(VOICE ? Math.max(voiceEnd - clock, 0) + 0.15 : reading);
}

const scrollY = () => js(`${WIN}.scrollY`);
async function scrollTo(y, seconds) {
  const from = await scrollY();
  const to = Math.max(0, Math.min(y, await js(`${DOC}.documentElement.scrollHeight * (parseFloat(getComputedStyle(${DOC}.documentElement).zoom) || 1) - ${H}`)));
  const steps = Math.max(1, Math.round(seconds * FPS));
  for (let i = 1; i <= steps; i++) {
    await js(`${WIN}.scrollTo(0, ${from + (to - from) * ease(i / steps)}), 1`);
    await snap(1 / FPS);
  }
}
// Top edge (in page coordinates) of the element an expression in the framed document returns.
const topOf = (expr) => js(`(() => { const e = (${expr}); const r = e.getBoundingClientRect(); return r.top + ${WIN}.scrollY; })()`);
const rectOf = (expr) => js(`(() => { const r = (${expr}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const scrollToEl = async (expr, seconds, offset = 90) => scrollTo((await topOf(expr)) - offset, seconds);

let cur = { x: W * 0.72, y: H * 0.45 };
async function cursorTo(x, y, seconds = 0.7) {
  await js(`document.getElementById("cur").style.display = "block", 1`);
  const from = { ...cur };
  const steps = Math.max(1, Math.round(seconds * FPS));
  for (let i = 1; i <= steps; i++) {
    const t = ease(i / steps);
    cur = { x: from.x + (x - from.x) * t, y: from.y + (y - from.y) * t };
    await js(`document.getElementById("cur").style.transform = "translate(${cur.x}px, ${cur.y}px)", 1`);
    await snap(1 / FPS);
  }
}
async function click(expr) {
  let p = await rectOf(expr);
  if (p.y > H - 190 || p.y < 70) {            // bring the target clear of the caption band
    await scrollTo((await scrollY()) + p.y - 300, 1.0);
    p = await rectOf(expr);
  }
  await cursorTo(p.x, p.y);
  for (const s of [0.72, 0.6, 0.72, 1]) {   // a small press
    await js(`document.getElementById("cur").style.transform = "translate(${p.x}px, ${p.y}px) scale(${s})", 1`);
    await snap(2 / FPS);
  }
  await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 });
  await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 });
  await sleep(120);
  await snap(0.3);
}
const hideCursor = () => js(`document.getElementById("cur").style.display = "none", 1`);

// Finders inside the framed page.
const petRow = (name) => `[...${DOC}.querySelectorAll("li.pet")].find((li) => li.querySelector("h2").textContent === ${JSON.stringify(name)})`;
const petButton = (name, label) => `[...${petRow(name)}.querySelectorAll("button")].find((b) => b.textContent.startsWith(${JSON.stringify(label)}))`;
const nbOutput = (headingId, kind, nth = 0) =>
  `(() => { const d = ${DOC}; const h = d.getElementById(${JSON.stringify(headingId)}); const all = [...d.querySelectorAll(${JSON.stringify(kind)})];
     return all.filter((e) => h.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)[${nth}]; })()`;

// ---------- the film ----------
const NB = "/notebook/out/wait_bill.html";

async function film() {
  // Title
  await go("/docs/media/cover.html");
  await hold(2.6);

  // The idea
  await go("/web/index.html");
  await say("Most adoption pages show you the animals most likely to find a home.");
  await say("This one is sorted the other way.");
  const cal = await rectOf(`${petRow("Uncle Lim")}.querySelector(".cal")`);
  await caption("Every animal here has a predicted wait, and a bill for it.");
  await cursorTo(cal.x, cal.y, 1.2);
  await settle(2.6);
  await say("Uncle Lim, an old guard dog, is expected to spend 77 days in care.");
  await say("At three ringgit a day, that is his bill.");
  await hideCursor();
  await caption("Below him, everyone else, longest predicted wait first.");
  await scrollToEl(`${DOC}.getElementById("rest")`, 2.2, 40);
  await settle(1.4);
  if (QUICK) return;

  await caption("At the far end: Kaya, a one-month-old kitten. 29 days.");
  await scrollToEl(petRow("Kaya"), 3.2, 330);
  await settle(2.6);
  await caption("The animals nobody shares are the ones that cost a shelter most.");
  await scrollTo(0, 2.6);
  await settle(1.6);
  await say("Here, they are at the top.", 0.3);

  // The data science
  await go(NB, 1.25);
  await js(`${WIN}.scrollTo(0, ${await topOf(nbOutput("1.-The-label-is-a-waiting-time", "img"))} - 110), 1`);
  await say("The predictions come from a hazard model trained on fifteen thousand PetFinder.my profiles.");
  await caption("It is validated with every rescuer held out whole, and it beats three baselines.");
  await scrollToEl(nbOutput("5.-Validation:-hold-out-whole-rescuers", "table.dataframe"), 2.0, 170);
  await settle(4.2);
  await caption("When it says 60% chance of still waiting at 100 days, about 60% are.");
  await scrollToEl(nbOutput("6.1-Probabilities-that-mean-what-they-say", "img"), 2.0, 110);
  await settle(3.6);
  await caption("The third it ranks longest are still waiting half the time. The shortest third: one in nine.");
  await scrollToEl(nbOutput("6.2-A-ranking-that-finds-the-long-waits", "table.dataframe"), 2.0, 200);
  await settle(4.6);
  await caption("And a shelter's own record sharpens it: after a year of listing, bill error falls from 24% to 17%.");
  await scrollToEl(nbOutput("6.5-The-same-correction,-run-forward-in-time", "table.dataframe"), 2.2, 150);
  await settle(4.6);

  // Giving
  await go("/web/index.html");
  await caption("Cover a month for Uncle Lim.");
  await scrollToEl(petRow("Uncle Lim"), 1.4, 30);
  await click(petButton("Uncle Lim", "A month"));
  await say("Ninety ringgit of care.");
  await say("A sponsor matches it, because he is in the third predicted to wait longest.");
  await say("The payment fee, one and a half percent, goes on top. All ninety reaches his care.");
  await caption("Nothing is charged in this demo.");
  await click(`${DOC}.querySelector('#checkout button[value="pay"]')`);
  await settle(1.8);
  await say("The gift is held, not handed over.");
  await hideCursor();
  await caption("A month for Roti too, further down. No sponsor match this time.");
  await scrollToEl(petRow("Roti"), 2.4, 200);
  await click(petButton("Roti", "A month"));
  await hold(1.0);
  await click(`${DOC}.querySelector('#checkout button[value="pay"]')`);
  await settle(1.6);

  // Time passes
  await hideCursor();
  await caption("Each week the shelter is paid for the days each animal was really there.");
  await scrollToEl(`${DOC}.querySelector(".tab")`, 2.4, 60);
  await click(`${DOC}.getElementById("advance")`);
  await hold(0.6);
  await click(`${DOC}.getElementById("advance")`);
  await settle(1.4);
  await hideCursor();
  await caption("Two weeks on, it has been paid for fourteen days of Uncle Lim. The rest is still held.");
  await scrollTo(await topOf(petRow("Uncle Lim")) - 70, 1.8);
  await settle(4.4);

  // Adoption
  await caption("Now Roti is adopted, sixteen paid days early.");
  await scrollToEl(petRow("Roti"), 2.4, 200);
  await click(`${petRow("Roti")}.querySelector(".went-home")`);
  await hideCursor();
  await scrollToEl(`${DOC}.getElementById("homeSection")`, 1.8, 120);
  await settle(1.6);
  await say("Fourteen go with him as a going-home grant, for vaccination and neutering.");
  await say("Two move to whoever is now waiting longest. The donor is told who.");
  await caption("Every movement is written down.");
  await scrollToEl(`${DOC}.getElementById("ledgerSection")`, 1.8, 60);
  await settle(2.6);
  await hold(0.6);

  // Why it is safe
  await go("/web/how.html");
  await js(`${WIN}.scrollTo(0, ${await topOf(`[...${DOC}.querySelectorAll("h2")].find((h) => h.textContent === "What stops abuse")`)} - 60), 1`);
  await say("Payouts follow real days, never predicted ones.");
  await say("So a wrong prediction cannot overpay a shelter, a lister cannot inflate a bill,");
  await say("and a shelter is never better off keeping an animal.");

  // Cost
  await go("/__weight");
  await say("The model runs in your browser. The whole page is 140 kilobytes.");
  await say("There is no server and no inference bill: a thousand visitors cost nothing to serve.");
  await go(NB, 1.25);
  await js(`${WIN}.scrollTo(0, ${await topOf(nbOutput("Funds-raised", "table.dataframe"))} - 170), 1`);
  await say("If one visitor in a hundred gives, a thousand visitors send about 440 ringgit to shelters.", 0.4);

  // Close
  await go("/web/index.html");
  await js(`${WIN}.localStorage.clear(), 1`);
  await go("/web/index.html");
  await say("The longest waits, paid for first.", 0.5);
  await caption("");
  await go("/__end");
  await hold(3.6);
}

let failed = null;
try { await film(); } catch (e) { failed = e; }
chrome.kill();
server.close();
if (failed) { console.error(failed); process.exit(1); }

// ---------- encode ----------
const concat = list.map(([f, s]) => `file '${f}'\nduration ${s.toFixed(5)}`).join("\n") + `\nfile '${list.at(-1)[0]}'\n`;
writeFileSync(join(OUT, "frames.txt"), concat);
const mp4 = join(OUT, QUICK ? "quick.mp4" : "wait-bill-demo.mp4");
const args = ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(OUT, "frames.txt")];
const video = `[0:v]fps=${FPS},scale=${W * SCALE}:${H * SCALE}:flags=lanczos,format=yuv420p[v]`;
let audio = [];
if (spoken.length && !QUICK) {
  for (const [file] of spoken) args.push("-i", file);
  const music = existsSync(MUSIC);
  if (music) args.push("-stream_loop", "-1", "-i", MUSIC);
  const delayed = spoken.map(([, at], k) => `[${k + 1}:a]adelay=${Math.round(at * 1000)}:all=1[s${k}]`);
  const voice = `${spoken.map((_, k) => `[s${k}]`).join("")}amix=inputs=${spoken.length}:normalize=0:dropout_transition=0[voice]`;
  const bed = music
    ? [`[${spoken.length + 1}:a]atrim=0:${clock.toFixed(2)},volume=0.16,afade=t=in:d=1.2,afade=t=out:st=${(clock - 3).toFixed(2)}:d=3[bed]`,
       "[voice][bed]amix=inputs=2:normalize=0:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11,aformat=channel_layouts=stereo[a]"]
    : ["[voice]loudnorm=I=-16:TP=-1.5:LRA=11,aformat=channel_layouts=stereo[a]"];
  args.push("-filter_complex", [video, ...delayed, voice, ...bed].join(";"), "-map", "[v]", "-map", "[a]",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", clock.toFixed(2));
  audio = [`${spoken.length} narration clips${music ? ", music" : ""}`];
} else {
  args.push("-filter_complex", video, "-map", "[v]");
}
args.push("-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", mp4);
const enc = spawnSync("ffmpeg", args, { stdio: "inherit" });
if (enc.status !== 0) process.exit(enc.status ?? 1);
rmSync(profile, { recursive: true, force: true });
console.log(`${mp4}  ${clock.toFixed(1)} s, ${n} frames captured${audio.length ? ", " + audio[0] : ""}`);
