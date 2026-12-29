"""Two-pass loudnorm, true peak protection and independent decoded EBU QC."""
import json
import re
import numpy as np
from common import BEAT, RATE, BLACKOUT, ENCORE, ff, decode, wav


def blackout_envelope(x):
    x[BLACKOUT-240:BLACKOUT] *= np.linspace(1, 0, 240)[:, None]
    x[BLACKOUT:ENCORE] = 0
    x[ENCORE:ENCORE+96] *= np.linspace(0, 1, 96)[:, None]


def check_blackout(path):
    x = decode(path)
    if np.any(x[BLACKOUT:ENCORE]) or np.max(abs(x[ENCORE:ENCORE+BEAT])) < .02:
        raise ValueError("CRT blackout or encore downbeat failed")


def final_master(raw, dst, n):
    # Live sources already have their presence EQ. One constant gain plus
    # latency-compensated peak protection retains their dynamics and timing.
    probe = ff("-i", raw, "-af", "loudnorm=I=-16:TP=-2:print_format=json",
               "-f", "null", "-").stderr.decode(errors="replace")
    gain = -16 - float(json.loads(probe[probe.rindex("{"):probe.rindex("}")+1])["input_i"])
    for _ in range(3):
        chain = f"volume={gain}dB,alimiter=limit=0.74:attack=3:release=60:latency=1:level=0"
        ff("-i", raw, "-af", chain, "-c:a", "pcm_s16le", "-fflags", "+bitexact", dst)
        info = check(dst, n)
        if info["LUFS_I"] == -16:
            break
        gain += -16-info["LUFS_I"]
    else:
        raise ValueError("Failed to normalize FINAL")
    check_blackout(dst)
    # Vorbis lapped windows can ring into the silent bar. Protect both sides
    # in the optional lossy export only. Live playback uses the exact PCM.
    x = decode(dst)
    guard = 2048
    x[BLACKOUT-guard-240:BLACKOUT-guard] *= np.linspace(1, 0, 240)[:, None]
    x[BLACKOUT-guard:ENCORE+guard] = 0
    x[ENCORE+guard:ENCORE+guard+240] *= np.linspace(0, 1, 240)[:, None]
    guarded = raw.with_name("guarded.wav")
    # Compensate the small measured Vorbis reconstruction gain on this edit.
    wav(guarded, x * (32768/32767) * 10**(-.03/20))
    ogg = dst.with_suffix(".ogg")
    ff("-i", guarded, "-c:a", "libvorbis", "-q:a", "9", "-fflags", "+bitexact", "-flags:a", "+bitexact", ogg)
    check_blackout(ogg)
    return {dst.name: info, ogg.name: check(ogg, n)}


class PeakError(ValueError):
    """The encoded track needs more reconstruction headroom."""


def check(path, n):
    report = ff("-i", path, "-af", "ebur128=peak=true:framelog=verbose", "-f", "null", "-").stderr.decode(errors="replace")
    tail = report.split("Summary:")[-1]
    lufs = float(re.search(r"\bI:\s*([-\d.]+) LUFS", tail)[1])
    peak = float(re.search(r"Peak:\s*([-\d.]+) dBFS", tail)[1])
    frames = len(decode(path))
    print(f"{path.parent.name}/{path.name}: {frames} frames, {lufs} LUFS-I, {peak} dBTP")
    if abs(lufs+16) > 1 or frames != n:
        raise ValueError(f"{path.name} failed loudness or sample count QC")
    if peak > -1.5:
        raise PeakError(f"{path.name} exceeded -1.5 dBTP")
    return {"frames": frames, "LUFS_I": lufs, "dBTP": peak}


def master(raw, dst, n, blackout=False):
    if blackout:
        return final_master(raw, dst, n)
    # Static presence dip leaves room for the independently ducked live cues.
    chain = (f"atrim=end_sample={n},afade=t=in:ns=72,afade=t=out:ss={n-384}:ns=384,"
             "equalizer=f=2000:t=o:w=2:g=-2,loudnorm=I=-16:LRA=9:TP=-1.5")
    probe = ff("-i", raw, "-af", chain + ":print_format=json", "-f", "null", "-").stderr.decode(errors="replace")
    m = json.loads(probe[probe.rindex("{"):probe.rindex("}")+1])
    measured = ":".join(f"measured_{k}={m['input_'+k.lower()]}" for k in ("I", "TP", "LRA", "thresh"))
    # Retry from the aligned source only when the decoded true peak overshoots.
    # Keep the original limiter for all takes that already pass.
    for limit in (.7586, .69, .62):
        final = (f"{chain}:{measured}:offset={m['target_offset']}:linear=true,aresample={RATE},"
                 f"alimiter=limit={limit}:attack=3:release=60:latency=1:level=0,apad=whole_len={n},atrim=end_sample={n}")
        ff("-i", raw, "-af", final, "-ar", RATE, "-c:a", "pcm_s16le", dst)
        try:
            results = {dst.name: check(dst, n)}
            if dst.stem == "main":
                ogg = dst.with_suffix(".ogg")
                ff("-i", dst, "-c:a", "libvorbis", "-q:a", "7", "-fflags", "+bitexact", "-flags:a", "+bitexact", ogg)
                results[ogg.name] = check(ogg, n)
            return results
        except PeakError:
            if limit == .62:
                raise
