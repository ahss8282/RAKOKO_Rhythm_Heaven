"""Compare the live shrine with its backup. --repair edits the bridge of the backup only."""
import argparse
import json
import shutil
import tempfile
from pathlib import Path

from common import AUDIO, BAR, PUBLIC, decode, digest, ff, save, wav
from build import sound_lists
from guide import bridge_pockets, masking_db
from master import check

BACKUP = AUDIO / "backup_m15/ch02"
LIVE = PUBLIC / "ch02"


def report(folder):
    path = folder / "main.wav"
    metrics = check(path, 32*BAR)
    probe = ff("-i", path, "-af", "loudnorm=I=-16:TP=-1.5:print_format=json", "-f", "null", "-")
    text = probe.stderr.decode(errors="replace")
    exact = json.loads(text[text.rindex("{"):text.rindex("}")+1])
    metrics["LUFS_I"] = float(exact["input_i"])
    metrics["dBTP"] = float(exact["input_tp"])
    metrics["beat4_1_4kHz_dBFS"] = round(masking_db(path), 4)
    print(folder, metrics)
    return metrics


def repair(dst):
    original = BACKUP / "main.wav"
    samples = decode(original)
    bridge_pockets(samples)
    # Preserve every PCM value outside the bridge, including end fades.
    wav(dst / "main.wav", samples * (32768/32767))
    ff("-i", dst / "main.wav", "-c:a", "libvorbis", "-q:a", "7", dst / "main.ogg")
    meta = json.loads((BACKUP / "manifest.json").read_text(encoding="utf8"))
    for name in ("main.wav", "main.ogg"):
        path = dst / name
        meta["files"][name] = dict(**check(path, 32*BAR), sha256=digest(path))
    if masking_db(dst / "main.wav") >= masking_db(original):
        raise ValueError("Bridge masking did not improve")
    receipt = json.loads((BACKUP / "audio_provenance.json").read_text(encoding="utf8"))
    receipt.update(bridge_edit="M1.5.5 even eighth pockets", parent_sha256=digest(original))
    save(dst / "audio_provenance.json", receipt)
    meta.update(sound_lists("ch02"))
    save(dst / "manifest.json", meta)
    shutil.copy2(BACKUP / "practice.wav", dst)
    shutil.copytree(dst, LIVE, dirs_exist_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repair", action="store_true")
    args = parser.parse_args()
    before = report(BACKUP)
    if args.repair:
        with tempfile.TemporaryDirectory(dir=AUDIO) as work:
            repair(Path(work))
    after = report(LIVE)
    if after["beat4_1_4kHz_dBFS"] >= before["beat4_1_4kHz_dBFS"]:
        raise SystemExit("Bridge masking did not improve")
