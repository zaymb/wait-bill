// Checks that the browser-side model reproduces the Python model on the same rows.
//
//   node web/test/parity.mjs [model dir] [parity.json]
//
// Defaults: web/model/model.json (the real export) against model/out/parity.json.
// The parity rows are raw data and live outside web/ so they are never deployed.
// Exits non-zero on any mismatch.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { distribution, expectedDays, featurize, hazards } from "../js/model.js";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? join(here, "..", "model"));
const parityPath = resolve(process.argv[3] ?? join(here, "..", "..", "model", "out", "parity.json"));
const model = JSON.parse(readFileSync(join(dir, "model.json"), "utf8"));
const rows = JSON.parse(readFileSync(parityPath, "utf8"));

const TOL = 1e-9;
let worstFeature = 0, worstDist = 0, worstDays = 0, failures = 0;

rows.forEach((row, i) => {
  const f = featurize(row.raw, model);
  const d = distribution(hazards(f, model));
  const days = expectedDays(d, model);
  const df = Math.max(...f.map((v, j) => Math.abs(v - row.features[j])));
  const dd = Math.max(...d.map((v, j) => Math.abs(v - row.dist[j])));
  const dy = Math.abs(days - row.days);
  worstFeature = Math.max(worstFeature, df);
  worstDist = Math.max(worstDist, dd);
  worstDays = Math.max(worstDays, dy);
  if (df > TOL || dd > TOL || dy > 1e-6) {
    failures++;
    if (failures <= 5) console.error(`row ${i}: feature diff ${df}, dist diff ${dd}, days diff ${dy}`);
  }
});

console.log(`${rows.length} rows from ${dir}`);
console.log(`max abs diff  features ${worstFeature}  distribution ${worstDist}  days ${worstDays}`);
if (failures) {
  console.error(`FAIL: ${failures} rows differ between Python and JS`);
  process.exit(1);
}
console.log("OK: browser model matches Python");
