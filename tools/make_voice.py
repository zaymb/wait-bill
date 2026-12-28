"""Narration for the demo video, one clip per caption line.

Reads the caption lines out of tools/make_video.mjs in order, asks ElevenLabs for a clip
of each, and writes tmp/voice/NN.mp3 plus tmp/voice/manifest.json (text -> file, seconds).
make_video.mjs then times each scene to its clip.

    ELEVEN_API_KEY=... python3 tools/make_voice.py            # all lines
    ELEVEN_API_KEY=... python3 tools/make_voice.py --music    # also a backing track
    ELEVEN_API_KEY=... python3 tools/make_voice.py --music-only

The key is read from the environment and never written anywhere. Needs ffprobe.
"""

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tmp" / "voice"
API = "https://api.elevenlabs.io/v1"
VOICE = os.environ.get("ELEVEN_VOICE", "XrExE9yKIg1WjnnlVkGX")   # "Matilda", a stock ElevenLabs voice
MODEL = "eleven_multilingual_v2"
SPEED = float(os.environ.get("ELEVEN_SPEED", "1.0"))
MUSIC_PROMPT = ("Cheerful, light instrumental for a product demo about shelter pets: ukulele and acoustic guitar, "
                "hand claps, soft glockenspiel, gentle upbeat rhythm around 110 bpm. Warm and optimistic, "
                "no vocals, no dramatic build, steady so it can sit quietly under narration.")


def lines() -> list[str]:
    source = (ROOT / "tools" / "make_video.mjs").read_text()
    film = source[source.index("async function film()"):]
    found = re.findall(r'await (?:say|caption)\(\s*"((?:[^"\\]|\\.)+)"', film)
    return [json.loads(f'"{text}"') for text in found]


def post(path: str, body: dict) -> bytes:
    request = urllib.request.Request(
        f"{API}{path}", data=json.dumps(body).encode(),
        headers={"xi-api-key": os.environ["ELEVEN_API_KEY"], "content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{path}: HTTP {error.code} {error.read()[:400].decode(errors='replace')}")


def seconds(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    script = lines() if "--music-only" not in sys.argv else []
    spoken = [line.replace("PetFinder.my", "PetFinder dot my") for line in script]
    manifest = {}
    for i, text in enumerate(script):
        clip = OUT / f"{i + 1:02d}.mp3"
        audio = post(f"/text-to-speech/{VOICE}?output_format=mp3_44100_128", {
            "text": spoken[i],
            "model_id": MODEL,
            "voice_settings": {"stability": 0.45, "similarity_boost": 0.75, "style": 0.25,
                               "use_speaker_boost": True, "speed": SPEED},
            "previous_text": " ".join(spoken[max(0, i - 2):i]) or None,
            "next_text": " ".join(spoken[i + 1:i + 2]) or None,
            "seed": 7,
        })
        clip.write_bytes(audio)
        manifest[text] = {"file": str(clip), "seconds": round(seconds(clip), 3)}
        print(f"{i + 1:02d}  {manifest[text]['seconds']:5.2f}s  {text[:70]}")
    if script:
        (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
        total = sum(v["seconds"] for v in manifest.values())
        print(f"{len(manifest)} clips, {total:.1f} s of speech, {sum(map(len, script))} characters")

    if "--music" in sys.argv or "--music-only" in sys.argv:
        track = OUT / "music.mp3"
        track.write_bytes(post("/music?output_format=mp3_44100_128",
                               {"prompt": MUSIC_PROMPT, "music_length_ms": 185000, "model_id": "music_v1"}))
        print(f"music: {seconds(track):.1f} s -> {track}")


if __name__ == "__main__":
    main()
