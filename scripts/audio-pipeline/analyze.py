"""Find a pulse train near the requested tempo without assuming its period or leading silence."""
import numpy as np

from common import RATE, decode


def analyze(path, target_bpm=150):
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
    # Keep the exact nominal period on the search grid even at fractional hops.
    center = 60 * RATE / (hop * target_bpm)
    periods = center + .025 * np.arange(np.ceil((center/1.15-center)/.025),
                                       np.floor((center/.85-center)/.025)+1)
    scores = sum(np.interp(periods * k, np.arange(len(ac)), ac) for k in (1, 2, 4, 8, 12, 16))
    period = periods[scores.argmax()]
    if scores.max() < .16 * ac[0]:
        raise ValueError(f"No reliable {target_bpm} BPM pulse. Re-roll this track.")
    phase = np.arange(round(period))
    train = phase[:, None] + np.arange(int(len(flux) / period) - 1) * period
    strength = np.interp(train, np.arange(len(flux)), flux).sum(axis=1)
    # Prefer the first audible onset on the pulse grid. The guide starts on one.
    first = int(np.argmax(np.abs(audio) > np.max(np.abs(audio)) * .04))
    offset = (int(strength.argmax()) * hop + 384)
    step = period * hop
    offset += round((first - offset) / step) * step
    # A bright offbeat can win the spectral-flux vote. The guide starts
    # on one, so compare the first audible attack with the competing phase.
    if abs(abs(offset - first) - step/2) < .025*RATE and first + 16*step + 2400 < len(audio):
        def low_pulse(starts, width):
            attacks = audio[np.rint(starts).astype(int)[:, None] + np.arange(width)]
            # 40 to 160 Hz for both the short attack and the longer bar accent.
            band = np.fft.rfft(attacks)[:, 40*width//RATE:160*width//RATE+1]
            return np.sum(abs(band)**2, axis=1)

        beats = first + np.arange(16)*step
        on = low_pulse(beats, 2400)
        off = low_pulse(beats + step/2, 2400)
        # Syncopation can conceal the kick in the median of all quarters.
        # Require repeated stronger downbeats across the arrangement before
        # overriding a half-beat estimate on bar accents alone.
        bars = np.arange(first, len(audio) - 4800 - step/2, 4*step)
        down = low_pulse(bars, 4800)
        up = low_pulse(bars + step/2, 4800)
        if (np.median(on) > 2*np.median(off) or
                (np.mean(down > up) >= 2/3 and np.median(down) > 2*np.median(up))):
            offset = first
    if abs(offset - first) < .025 * RATE:
        offset = first
    return {"bpm": round(float(60 * RATE / step), 5), "onsetFrame": round(float(offset))}
