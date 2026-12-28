# Shelter edition · 2:46

Run `node tools/make_motion.mjs` on macOS with Node 22+, Chrome, Python 3, ffmpeg
(libx264), ffprobe and the original 34 voice clips, manifest and music in
`tmp/voice/`. Use the revised reads in `tmp/video/voice-fix/` for clips 10
(`10-petfinder-dot-my.mp3`), 31 and 32 (`31-shelter-v3.mp3`, `32-shelter-v3.mp3`), and 34 (`34-closing-falling.mp3`). Use `--proof` to review one frame per spoken line.
The output is `tmp/video/wait-bill-motion-v3.mp4`. Keep a copy outside that
directory before using the legacy recorder, which clears the directory.

| Start | Picture |
|---|---|
| 0:00 | Five portraits reverse order. Uncle Lim’s 77 days become RM 231. |
| 0:20 | The full roster reveals two 77-day waits and Kaya at 29 days. Cut to the shelter homepage. |
| 0:37 | Five time bands, grouped validation, calibration and the day-100 comparison. The four log losses come from the local executed notebook, as in the writeup. |
| 1:01 | Median bill error before and after shelter correction, simulated year. |
| 1:10 | Real demo checkout. Follow the care, match, fee and total, then simulate both gifts. |
| 1:34 | Hold on Roti’s confirmation. Leave 2.55 seconds between voice clips. |
| 1:38 | One click starts the weekly timeline. The shelter receives RM 42 each week, RM 21 for each pet. Show both weekly receipts. Show Uncle Lim’s 14 paid days and 46 held days. |
| 1:52 | Roti goes home. Days 15–28 go with him (RM 42). Days 29–30 move to Uncle Lim (RM 6). |
| 2:07 | Highlight the corresponding entries in the browser ledger. |
| 2:21 | First load, free and metered hosting costs and illustrative gifts. |
| 2:40 | Demo and source URLs. |

### Local first load

Chrome measured 141,518 bytes of compressed content across 24 requests
on the redesigned shelter page, including the 16 portraits. The recording
server uses Python gzip level 5, excluding headers and browser favicon probes.
At three cold visits per user this gives 0.424554 GB per 1,000 users.
At USD 0.13/GB, USD 0.05519 rounds to six cents. The published site may
use a different compression configuration.

The revised voice takes use the same Matilda settings as the original.

- 31. The model runs in your browser. The first load is about a hundred and forty-two kilobytes.
- 32. On free static hosting, a thousand visitors cost nothing to serve. There’s no inference bill.

## Original recording notes

# Demo video: shot list and narration

*Limit 3 minutes. Narration below is about 390 words, roughly 2:45 at an even pace.
Entries are first cut to 100 on this video, so the first 20 seconds carry the idea.*

The video is made by `node tools/make_video.mjs`: it drives the real page in headless
Chrome through the scenario below with captions on screen, and writes
`tmp/video/wait-bill-demo.mp4` (1920x1080, 2:46). `python3 tools/make_voice.py --music`
first generates a narration clip for each caption and a backing track with ElevenLabs
(needs `ELEVEN_API_KEY`); the recorder then times each scene to its clip and mixes the
voice over the music. Without those files the video is silent. The captions in that script are the
narration of record; they follow this table, shortened in places, with one line added
after 0:55 on the per-shelter correction (notebook 6.5). The 2:30 shot is a card listing
what the browser downloads, measured from the files, in place of a dev tools panel.

Recording notes: screen capture of the live demo at 1280x720 or larger, browser chrome
hidden, state reset before recording. Narration is a synthetic voice or on-screen
captions; no face, no personal name, no account names on screen. Every figure spoken
is on screen at the moment it is spoken.

| Time | On screen | Narration |
|---|---|---|
| 0:00 | Title card: "The Wait Bill". Then the shelter page: Uncle Lim's face and the red calendar page reading 77. | Most adoption pages show you the animals most likely to find a home. This one is sorted the other way. |
| 0:10 | Hold on the first animal, then scroll slowly over the next three: 77, 75, 75 days. | Every animal here has a predicted wait and a bill for it. Uncle Lim, an old guard dog, is expected to spend 77 days in care. At three ringgit a day, that is his bill. |
| 0:25 | Scroll to the bottom of the list: Kaya, a kitten, at 29 days. Back to top. | A one-month-old kitten: 29 days. The animals nobody shares are the ones that cost a shelter most, and they are at the top. |
| 0:40 | Notebook: the band chart, then the model comparison table. | The predictions come from a hazard model trained on fifteen thousand PetFinder.my profiles, validated with every rescuer held out whole. It beats three baselines. |
| 0:55 | Notebook: reliability plot, then the thirds table. | When it says sixty percent chance of still waiting at a hundred days, about sixty percent are. The third it ranks longest are still waiting half the time; the shortest third, one in nine. |
| 1:10 | Shelter page. Click "A month, RM 90" on Uncle Lim. Checkout dialog. | Cover a month for Uncle Lim. Ninety ringgit of care. A sponsor matches it, because he is in the third predicted to wait longest. The payment fee is one percent and a half, on top, so all ninety goes to care. |
| 1:30 | Press Pay. The bar fills. The totals update. Then cover a month for Roti, further down, with no match. | Nothing is charged in this demo. The gift is held, not handed over. |
| 1:38 | Click "Advance a week" twice. Point at "paid to the shelter". | Each week the shelter is paid for the days each animal was really there. Two weeks on, it has been paid for fourteen days of Uncle Lim. The rest is still held. |
| 1:55 | Click "Went home" under Roti. Gone-home line appears; ledger scrolls into view. | Now Roti is adopted, sixteen paid days early. Fourteen go with him as a going-home grant for vaccination and neutering. Two move to whoever is now waiting longest. The donor is told who. |
| 2:15 | "How the money moves" page, the abuse table. | Payouts follow real days, never predicted ones. So a wrong prediction cannot overpay a shelter, a lister cannot inflate a bill, and a shelter is never better off keeping an animal. |
| 2:30 | Browser dev tools network panel: 140 KB transferred, no API calls. Then the cost table in the notebook. | The model runs in your browser. The whole page is a hundred and forty kilobytes. There is no server and no inference bill: a thousand visitors cost nothing to serve. |
| 2:45 | The funds table, then back to the top of the shelter page. | If one visitor in a hundred gives, a thousand visitors send about four hundred and forty ringgit to shelters. The longest waits, paid for first. |
| 2:57 | End card: demo, notebook and code links. | |
