"""Find a pulse train near 150 BPM without assuming its period or leading silence."""
import numpy as np

from common import RATE, decode


def analyze(path):
    audio = decode(path).mean(axis=1)
    hop = 96  # 2 ms
    if len(audio) < 8 * RATE:
        raise ValueError("Insufficient audio for beat analysis. Re-roll this track.")
    frames = np.lib.stride_tricks.sliding_window_view(audio, 960)[::hop]
    window = np.hanning(960).astype("f")
    energy = np.concatenate([np.abs(np.fft.rfft(batch * window))[:, :180]
                             for batch in np.array_split(frames, max(1, len(frames)//800))])
    flux = np.maximum(0, np.diff(np.log1p(energy), axis=0)).sum(axis=1)
    if np.max(flux) < .005:
        raise ValueError("Silent recording. Re-roll this track.")
    flux = np.minimum(flux, np.percentile(flux, 99.7))
    flux -= flux.mean()
    # Sum correlations at several multiples for sub-frame period resolution.
    size = 1 << (2 * len(flux)).bit_length()
    ac = np.fft.irfft(np.abs(np.fft.rfft(flux, size))**2)
    periods = np.arange(171, 232, .025)
    scores = sum(np.interp(periods * k, np.arange(len(ac)), ac) for k in (1, 2, 4, 8, 12, 16))
    period = periods[scores.argmax()]
    if scores.max() < .16 * ac[0]:
        raise ValueError("No reliable 150 BPM pulse. Re-roll this track.")
    phase = np.arange(round(period))
    train = phase[:, None] + np.arange(int(len(flux) / period) - 1) * period
    strength = np.interp(train, np.arange(len(flux)), flux).sum(axis=1)
    # Prefer the first audible onset on the pulse grid. The guide starts on one.
    first = int(np.argmax(np.abs(audio) > np.max(np.abs(audio)) * .04))
    offset = (int(strength.argmax()) * hop + 384)
    step = period * hop
    offset += round((first - offset) / step) * step
    # A bright offbeat shaker can dominate broadband flux. If the very first
    # attack is half a beat away, compare low-frequency energy on both grids
    # before trimming away a potential downbeat.
    if abs(abs(offset-first)-step/2) < .025*RATE and first+16*step+2400<len(audio):
        def low_pulse(start):
            indices=np.rint(start+np.arange(16)*step).astype(int)
            attacks=audio[indices[:,None]+np.arange(2400)]
            return np.median(np.sum(abs(np.fft.rfft(attacks))[:,2:9]**2,axis=1))
        if low_pulse(first)>2*low_pulse(round(first+step/2)):
            offset=first
    if abs(offset - first) < .025 * RATE:
        offset = first
    return {"bpm": round(float(60 * RATE / step), 5), "onsetFrame": round(float(offset))}
