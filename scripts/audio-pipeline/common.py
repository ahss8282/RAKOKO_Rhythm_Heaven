"""All edit boundaries are in stereo 48 kHz PCM frames."""
import hashlib
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / "audio"
REMIX_SOURCES_150 = AUDIO / "remix-sources-150"
PUBLIC = ROOT / "public/audio"
RATE = 48000
SUPPORTED_BPMS = (100, 120, 125, 128, 144, 150, 160, 180)
# Fixed edit grid for the remixes and QA splice.
BEAT = 19200
BAR = BEAT * 4
PART3 = ("bongpang", "ch10", "ch11", "signoff")
NEW_GRIDS = {track: json.loads((ROOT / f"src/stages/{track}_patterns.json").read_text(encoding="utf8"))
             for track in ("ch01", "ch04", "ch07", "ch05", "ch03", "sebae", *PART3)}
SPELL = json.loads((ROOT / "src/stages/ch02_patterns.json").read_text(encoding="utf8"))
STUDIO = json.loads((ROOT / "src/stages/ch06_patterns.json").read_text(encoding="utf8"))
STUDIO_BARS = len(STUDIO["sections"]) * STUDIO["length"] // 4
BARS = {"ch02": 32, "ch06": STUDIO_BARS, "m1-transition": 4 + STUDIO_BARS,
        **{t: len(grid["sections"]) * grid["length"] // 4 for t, grid in NEW_GRIDS.items()}}
BANKS = json.loads((ROOT / "src/engine/banks.json").read_text(encoding="utf8"))
FINAL = json.loads((ROOT / "src/stages/final_patterns.json").read_text(encoding="utf8"))
CHUNK_FRAMES = FINAL["sectionBars"] * BAR
BLACKOUT = FINAL["closing"]["blackout"] * BEAT
ENCORE = FINAL["closing"]["cover"] * BEAT
FINAL_SOURCES = tuple(dict.fromkeys(s["channel"] for s in FINAL["sections"] if s["channel"] != "fever"))
FINAL_CUES = [key for ch in FINAL_SOURCES for key in BANKS[ch]] + [
    "sfx_ch12_crt_off", "cue_ch12_mic_click", "hit_ch12_encore"]
REMIX1 = json.loads((ROOT / "src/stages/remix1_patterns.json").read_text(encoding="utf8"))
REMIX2 = json.loads((ROOT / "src/stages/remix2_patterns.json").read_text(encoding="utf8"))
MEDLEYS = {"remix-1": REMIX1, "remix-2": REMIX2, "final-remix": FINAL}
BARS.update({name: grid["bars"] for name, grid in MEDLEYS.items()})
GRIDS = {"ch02": SPELL, "ch06": STUDIO, **NEW_GRIDS, **MEDLEYS}
CHAPTER_CUES = BANKS["ch02"] + BANKS["ch06"]
# FINAL and the standalone signoff share the same recorded stamp.
CUES = list(dict.fromkeys(name for bank in BANKS.values() for name in bank))


def track_bpm(track):
    bpm = 150 if track == "m1-transition" else GRIDS[track]["bpm"]
    if type(bpm) is not int or bpm not in SUPPORTED_BPMS or (track in MEDLEYS and bpm != 150):
        raise ValueError(f"{track}: unsupported BPM {bpm}")
    return bpm


def beat_frames(track):
    frames, remainder = divmod(RATE * 60, track_bpm(track))
    if remainder:
        raise ValueError(f"{track}: fractional frames per beat")
    return frames


def bar_frames(track):
    return 4 * beat_frames(track)


def track_frames(track):
    return BARS[track] * bar_frames(track)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf8")


def ff(*args):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, args)], capture_output=True)
    if p.returncode:
        raise ValueError(p.stderr.decode(errors="replace")[-1500:])
    return p


def decode(path):
    data = ff("-i", path, "-ar", RATE, "-ac", 2, "-f", "f32le", "-").stdout
    return np.frombuffer(data, "<f4").reshape(-1, 2).copy()


def wav(path, samples):
    with wave.open(str(path), "wb") as writer:
        writer.setparams((2, 2, RATE, 0, "NONE", "PCM"))
        writer.writeframes(np.rint(samples.clip(-1, 1) * 32767).astype("<i2").tobytes())


def fade(samples, n=192):
    ramp = np.linspace(0, 1, n)[:, None]
    samples[:n] *= ramp
    samples[-n:] *= ramp[::-1]
    return samples
