from common import RATE, track_bpm, track_frames, decode, fade, ff, wav
from analyze import analyze


def align(raw, track, work):
    target = track_bpm(track)
    info = analyze(raw, target)
    ratio = target / info["bpm"]
    if abs(info["bpm"] / target - 1) > .02500001:
        raise ValueError(f'{track} measured {info["bpm"]} BPM. Drift exceeds ±2.5%. Re-roll this track.')
    frame = info["onsetFrame"]
    trim = f"atrim=start_sample={frame}" if frame >= 0 else f"adelay={-frame}S:all=1"
    chain = f"aresample={RATE},{trim},asetpts=PTS-STARTPTS"
    if abs(ratio - 1) > .00001:
        chain += f",rubberband=tempo={ratio:.10f}:pitch=1:transients=crisp"
    dst = work / f"{track}-aligned.wav"
    ff("-i", raw, "-af", chain, "-ac", 2, dst)
    x = decode(dst)
    n = track_frames(track)
    if len(x) < n - int(.08 * RATE):
        raise ValueError(f"{track} ends early. Re-roll for the full guide duration.")
    ff("-i", dst, "-af", f"apad=whole_len={n},atrim=end_sample={n}", work / "crop.wav")
    wav(dst, fade(decode(work / "crop.wav")))
    return dst, info
