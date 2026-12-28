# FIXLOG

Fixes, newest first: date, what was wrong, what changed.

## 2026-12-28

- `model/train.py` wrote `parity.json` (300 raw competition rows, with names and
  descriptions) next to `model.json` inside `web/`, the folder that gets deployed.
  Rules B.4 forbid redistributing competition data. Caught before any commit or
  deploy. Parity rows now go to `model/out/`, which is ignored, and
  `web/test/parity.mjs` takes the path separately.
