"""Legacy M7 edit for the archived 16-bar recording only. Unused by the current build."""
import json
import shutil
import tempfile
from pathlib import Path

import numpy as np

from common import BEAT, PUBLIC, RATE, ROOT, STUDIO, decode, digest, ff, save, wav
from master import check

ARCHIVE = ROOT / ".work/m7-ch06-archive"
LIVE = PUBLIC / "ch06"
WALK = list(range(5, 12))
# Measured on this particular archived pair. Compensate in the tails only,
# preserving both the attack PCM and the full 3 dB cut at the eighth note.
MAKEUP_DB = {"main.wav": .34, "practice.wav": .18}
VORBIS_DB = -.03
CROSSOVER = 1500
DUCK_DB = -3.0


def polish(samples, makeup_db):
    """Zero-phase high shelf, linked across stereo. No edits outside local beats 5–11."""
    if STUDIO["bpm"] * BEAT != 60 * RATE or len(samples) % (STUDIO["length"] * BEAT):
        raise ValueError("Unexpected studio grid")
    # Odd symmetric FIR, evaluated at its center. The complementary low band
    # and high band sum to the dry sample without a crossover delay.
    radius = RATE // 200
    n = np.arange(-radius, radius+1)
    low = np.sinc(2 * CROSSOVER / RATE * n) * np.kaiser(len(n), 9)
    high = -low / low.sum()
    high[radius] += 1
    distance = np.abs(np.arange(BEAT) - BEAT//2) / (RATE/1000)

    def window(flat, edge):
        phase = np.clip((distance-flat)/(edge-flat), 0, 1)
        return .5 + .5*np.cos(np.pi*phase)

    duck = window(50, 95)
    cut = (10**(DUCK_DB/20)-1) * duck
    gain = 1 + (10**(makeup_db/20)-1) * (window(95, 145)-duck)
    out = samples.astype(np.float64)
    for i, beat in enumerate(out.reshape(-1, BEAT, 2)):
        if i % STUDIO["length"] in WALK:
            for channel in beat.T:
                channel += np.convolve(channel, high, "same") * cut
            beat *= gain[:, None]
    return out


def render(dst):
    meta = json.loads((ARCHIVE / "manifest.json").read_text(encoding="utf8"))
    receipt = json.loads((ARCHIVE / "audio_provenance.json").read_text(encoding="utf8"))
    if receipt["track"] != "ch06" or "parent_sha256" in receipt or meta["bars"] != 16:
        raise ValueError("Expected the pre-polish studio master and walking pattern")
    for name, info in meta["files"].items():
        if digest(ARCHIVE / name) != info["sha256"]:
            raise ValueError(f"Archive mismatch: {name}")
    for name, makeup in MAKEUP_DB.items():
        edited = polish(decode(ARCHIVE / name), makeup)
        # common.wav scales by 32767. Round-trip the dry PCM16 exactly.
        wav(dst / name, edited * (32768/32767))
    ff("-i", dst / "main.wav", "-af", f"volume={VORBIS_DB}dB", "-c:a", "libvorbis",
       "-q:a", "7", "-fflags", "+bitexact", "-flags:a", "+bitexact", dst / "main.ogg")
    receipt.update(parent_sha256=digest(ARCHIVE / "main.wav"), post_processing={
        "edit": "CH.03 walking count-in and taps, stereo-linked zero-phase FIR high shelf",
        "practice_parent_sha256": digest(ARCHIVE / "practice.wav"),
        "cycleBeats": STUDIO["length"], "localBeats": WALK, "centerMs": 200,
        "crossoverHz": CROSSOVER, "gainDb": DUCK_DB,
        "envelope": "Raised cosine, full cut within 50 ms of center, dry shelf at 95 ms",
        "tailMakeupDb": MAKEUP_DB, "dryDownbeatRadiusMs": 55,
        "vorbisTrimDb": VORBIS_DB, "targetLUFS_I": -16.0,
    })
    for name, old in meta["files"].items():
        path = dst / name
        info = check(path, old["frames"])
        if info["LUFS_I"] != -16:
            raise ValueError(f"{name} missed the studio loudness target")
        meta["files"][name] = dict(**info, sha256=digest(path))
    save(dst / "audio_provenance.json", receipt)
    save(dst / "manifest.json", meta)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ARCHIVE.parent) as work:
        stage = Path(work)
        render(stage)
        files = [*MAKEUP_DB, "main.ogg", "audio_provenance.json", "manifest.json"]
        for name in files:
            if digest(LIVE / name) not in (digest(ARCHIVE / name), digest(stage / name)):
                raise ValueError(f"Refusing to replace a different live revision of {name}")
        # A rename out of TemporaryDirectory would retain its owner-only
        # Windows permissions. Inherit the live directory ACL, manifest last.
        for name in files:
            with tempfile.NamedTemporaryFile(dir=LIVE, delete=False) as temp:
                tmp = Path(temp.name)
            try:
                shutil.copyfile(stage / name, tmp)
                tmp.replace(LIVE / name)
            finally:
                tmp.unlink(missing_ok=True)
