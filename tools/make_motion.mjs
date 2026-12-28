// Motion edition. Run from the project root with Node 22+ on macOS.
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import {
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, "tmp", "video");
const FPS = 30;
const W = 1280,
  H = 720,
  SCALE = 1.5;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
import { once } from "node:events";
import { basename } from "node:path";
const clips = Object.entries(
  JSON.parse(readFileSync(join(ROOT, "tmp/voice/manifest.json"))),
);
const music = join(ROOT, "tmp/voice/music.mp3");
for (const [bin, arg] of [
  [CHROME, "--version"],
  ["ffmpeg", "-version"],
  ["ffprobe", "-version"],
])
  if (spawnSync(bin, [arg]).status !== 0) throw Error(bin);
const replacements = new Map([
  [10, "10-petfinder-dot-my.mp3"],
  [34, "34-closing-falling.mp3"],
]);
// Allow the payment confirmation and the second weekly settlement to read.
const holds = new Map([
  [21, 2.55],
  [22, 2.87],
]);
let length = 0.38;
const cues = clips.map(([line, { file, seconds }], i) => {
  file = join(ROOT, "tmp/voice", basename(file));
  if (replacements.has(i + 1)) {
    file = join(OUT, "voice-fix", replacements.get(i + 1));
    const probe = spawnSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        file,
      ],
      { encoding: "utf8" },
    );
    if (probe.status || !(Number(probe.stdout) > 0))
      throw Error("Missing voice edit: " + basename(file));
    seconds = Number(probe.stdout);
  }
  const start = length;
  console.log(i + 1, start.toFixed(3), basename(file));
  length +=
    seconds +
    (holds.get(i + 1) ?? ([9, 14, 23, 30, 33].includes(i + 1) ? 0.55 : 0.24));
  return { line, file, start, seconds };
});
length = Math.ceil(length + 3.3);
if (length > 180 || cues.length !== 34) throw Error("Check narration");
for (const file of [...cues.map((c) => c.file), music])
  if (!existsSync(file)) throw Error(basename(file));
mkdirSync(OUT, { recursive: true });
const STAGE = '<canvas width="1920" height="1080"></canvas>';
// ---------- static server ----------
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const send = (body, type = "text/html; charset=utf-8") => {
    res.writeHead(200, { "content-type": type });
    res.end(body);
  };
  if (path === "/__stage") return send(STAGE);
  if (!path.startsWith("/web/")) {
    res.writeHead(404);
    return res.end();
  }
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  let body = readFileSync(file);
  send(body, TYPES[extname(file)] ?? "application/octet-stream");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ---------- Chrome over the DevTools socket ----------
const profile = join(OUT, "motion-" + process.pid);
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    "--hide-scrollbars",
    "--no-first-run",
    "--disable-extensions",
    "--mute-audio",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
const wsBrowser = await new Promise((ok, bad) => {
  let buf = "";
  chrome.stderr.on("data", (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) ok(m[1]);
  });
  setTimeout(() => bad(new Error("Chrome did not start")), 15000);
});
const port = new URL(wsBrowser).port;
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(
  targets.find((t) => t.type === "page").webSocketDebuggerUrl,
);
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) {
    waiting.get(m.id)(m);
    waiting.delete(m.id);
  }
};
const cdp = (method, params = {}) =>
  new Promise((ok, bad) => {
    const id = ++seq;
    waiting.set(id, (m) =>
      m.error ? bad(new Error(`${method}: ${m.error.message}`)) : ok(m.result),
    );
    ws.send(JSON.stringify({ id, method, params }));
  });
const js = async (expression) => {
  const r = await cdp("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails)
    throw new Error(
      r.exceptionDetails.exception?.description ?? r.exceptionDetails.text,
    );
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await cdp("Emulation.setDeviceMetricsOverride", {
  width: W,
  height: H,
  deviceScaleFactor: SCALE,
  mobile: false,
});
try {
  await cdp("Page.navigate", { url: BASE + "/web/index.html" });
  await sleep(650);
  const shots = {};
  const roster = await js(
    `[...document.querySelectorAll('.pet')].map(p=>[p.querySelector('h2').innerText,+p.querySelector('.cal b').innerText,p.querySelector('img').getAttribute('src')])`,
  );
  console.log(
    roster.map((r) => r.slice(0, 2)),
    length,
  );
  if (roster.length !== 16 || roster[0][1] !== 77 || roster.at(-1)[1] !== 29)
    throw Error("Roster changed");
  await js(
    `window.q=s=>document.querySelector(s);window.roti=()=>[...document.querySelectorAll('.pet')].find(p=>p.querySelector('h2').innerText==='Roti');1`,
  );
  async function capture(key, expr, fields) {
    const rects = await js(`(()=>{
 const root=${expr};if(!root.matches('dialog'))root.scrollIntoView({block:'center',behavior:'instant'});
 const box=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
 return [box(root),...${JSON.stringify(fields)}.map(s=>{
   const el=root.querySelector(s);
   if(s!=='.left')return box(el);
   const range=document.createRange();
   range.selectNodeContents(el);
   return box(range);
 })];
 })()`);
    await sleep(230);
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    shots[key] = { rects, src: "data:image/png;base64," + data };
    console.log(key, rects[0]);
  }
  async function click(expr) {
    await js(expr + ".click()");
    await sleep(220);
  }
  const lead = "q('.lead')",
    month = ".actions button:nth-child(3)",
    pay = "button[value=pay]";
  for (const [k, p] of [
    ["lim", lead],
    ["roti", "roti()"],
  ]) {
    await capture(k, p, [month, ".meter", ".went-home"]);
    await click(p + ".querySelector('" + month + "')");
    await capture(k + "Bill", "q('dialog')", [
      "#coCare",
      "#coMatchRow",
      "#coFee",
      "#coTotal",
      pay,
    ]);
    await click("q('" + pay + "')");
    await capture(k + "Paid", p, [".left", ".meter"]);
  }
  for (let i = 0; i < 3; i++) {
    await capture("week" + i, "q('.demo')", ["#advance", "#clock"]);
    if (i < 2) await click("q('#advance')");
  }
  await capture("home", "roti()", [".went-home"]);
  await click("roti().querySelector('.went-home')");
  await capture("log", "q('#ledgerSection')", ["li"]);
  console.log(await js("q('#ledger').innerText"));
  if (
    !(await js("q('#ledger').innerText.includes('2 days moved to Uncle Lim')"))
  )
    throw Error("Check transfer");
  await cdp("Page.navigate", { url: BASE + "/__stage" });
  await sleep(250);
  await js(
    "window.shots=" +
      JSON.stringify(shots) +
      ";window.roster=" +
      JSON.stringify(roster) +
      ";window.cues=" +
      JSON.stringify(
        cues.map(({ line, start, seconds }) => ({ line, start, seconds })),
      ) +
      ";1",
  );
  await js(readFileSync(join(ROOT, "tools/motion.js"), "utf8"));
  const frame = async (t) =>
    Buffer.from(await js("render(" + t + ")"), "base64");
  if (process.argv.includes("--proof")) {
    for (const [i, c] of cues.entries())
      writeFileSync(
        join(OUT, "proof" + String(i + 1).padStart(2, "0") + ".jpg"),
        await frame(c.start + c.seconds * 0.72),
      );
  } else {
    const args = [
      "-y",
      "-v",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(FPS),
      "-c:v",
      "mjpeg",
      "-i",
      "-",
    ];
    for (const c of cues) args.push("-i", c.file);
    args.push("-i", music);
    const delays = cues.map(
      (c, i) =>
        "[" +
        (i + 1) +
        ":a]adelay=" +
        Math.round(c.start * 1000) +
        ":all=1[v" +
        i +
        "]",
    );
    const mix =
      cues.map((_, i) => "[v" + i + "]").join("") +
      "amix=inputs=34:normalize=0[vo];[35:a]atrim=0:" +
      length +
      ",volume=0.155,afade=t=in:d=0.6,afade=t=out:st=" +
      (length - 3) +
      ":d=3[m];[vo][m]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aformat=channel_layouts=stereo[a]";
    const output = join(OUT, "wait-bill-motion-v2.mp4");
    args.push(
      "-filter_complex",
      [...delays, mix].join(";"),
      "-map",
      "0:v",
      "-map",
      "[a]",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "16",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      output,
    );
    const enc = spawn("ffmpeg", args, {
      stdio: ["pipe", "inherit", "inherit"],
    });
    const finished = once(enc, "exit");
    for (let f = 0; f < length * FPS; f++) {
      if (f % 300 === 0) console.log(f / FPS);
      if (!enc.stdin.write(await frame(f / FPS)))
        await once(enc.stdin, "drain");
    }
    enc.stdin.end();
    if ((await finished)[0]) throw Error("Encode failed");
    if (
      spawnSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "stream=codec_name,width,height,duration",
          output,
        ],
        { stdio: "inherit" },
      ).status
    )
      throw Error("Probe failed");
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await sleep(350);
  rmSync(profile, { recursive: true, force: true });
}
