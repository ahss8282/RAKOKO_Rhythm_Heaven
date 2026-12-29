"""Frame-exact procedural arrangements and edits for the game and Lyria guides."""
import json
import wave
import numpy as np

from common import AUDIO, BAR, BEAT, FINAL, MEDLEYS, REMIX1, REMIX2, STUDIO, NEW_GRIDS, PART3, RATE, SPELL, decode, fade, ff, wav
from common import CHUNK_FRAMES, ENCORE, PUBLIC, STUDIO_BARS, digest
from common import REMIX_SOURCES_150, bar_frames, beat_frames, track_bpm, track_frames
from master import blackout_envelope


def phrases():
    beat = 0
    for section in SPELL["sections"]:
        key = section["pattern"]
        pattern = SPELL["patterns"][key]
        for _ in range(section["count"]):
            yield beat, key, pattern
            beat += pattern["length"]
    if beat != 128:
        raise ValueError("Shrine timeline must be exactly 32 bars")


def bridge_pockets(x):
    """Ease out the straight backbeat and leave space for the two delayed transients."""
    step = beat_frames("ch02")
    for beat, key, p in phrases():
        if key != "C":
            continue
        for offset in (p["calls"][-1], p["responses"][-1]):
            at = round((beat + offset) * step)
            straight = int(beat + offset) * step
            lo, hi = straight - 1200, at + 7200
            samples = np.arange(lo, hi)
            # Suppress beat four more deeply than beat two. Use a raised
            # cosine to keep the pulse and the next downbeat free of clicks.
            floor = .27 if offset in p["responses"] else .74
            gain = np.interp(samples, [lo, straight, straight+4800, at-1200, at+2400, hi-1],
                             [1, floor, floor, .56, .56, 1])
            x[lo:hi] *= np.sin(gain[:, None]*np.pi/2)**2


def pattern_c_pockets(x, track):
    """Attenuate competing attacks in the installed stereo PCM, once per target."""
    if track == "ch02":
        beats = [base + int(p["responses"][-1]) for base, key, p in phrases() if key == "C"]
        cutoff, db = 1400, -3.4
    elif track == "sebae":
        grid = NEW_GRIDS[track]
        beats = [i*grid["length"] + b + .5 for i, pattern in enumerate(grid["sections"]) if pattern == "C"
                 for b in range(grid["length"])]
        cutoff, db = 1600, -3.
    else:
        raise ValueError("No Pattern C pocket map for " + track)

    # Spectral inversion of a symmetric low-pass FIR. Include real samples on
    # both sides of each window, so the high band has zero phase delay and
    # the dry signal outside the 120 ms edit stays sample-exact.
    half = 256
    taps = np.arange(-half, half+1)
    low = np.sinc(2*cutoff/RATE*taps)*np.blackman(len(taps))
    high = -low/low.sum()
    high[half] += 1
    ramp = RATE//100
    envelope = fade(np.ones((12*ramp, 1)), ramp)
    wet = (10**(db/20)-1)*np.sin(envelope*np.pi/2)**2
    step = beat_frames(track)
    for beat in beats:
        start = round(beat*step)-ramp
        end = start+len(wet)
        region = x[start-half:end+half]
        band = np.column_stack([np.convolve(channel, high, "valid") for channel in region.T])
        x[start:end] += wet*band
    return dict(beats=beats, highpassHz=cutoff, gainDb=db, windowMs=120)


def pocket_balance(x, track, edit):
    """100 ms stereo high-band power at intended beats vs competing beats."""
    # Shrine delays the answer by an eighth. Sebae keeps the quarter and
    # suppresses the following eighth instead. Ratios cancel delivery gain.
    target = .5 if track == "ch02" else -.5
    n = RATE//10
    band = np.fft.rfftfreq(n, 1/RATE) >= edit["highpassHz"]

    step = beat_frames(track)

    def powers(offset):
        starts = [round((beat+offset)*step) for beat in edit["beats"]]
        windows = np.stack([x[i:i+n] for i in starts])
        spectrum = np.fft.rfft(windows, axis=1)
        return (abs(spectrum[:, band])**2).sum(axis=(1, 2))

    beats, competing = powers(target), powers(0)
    return 10*np.log10(beats.mean()/competing.mean()), np.count_nonzero(competing > beats)


def masking_db(path):
    """Stereo 1–4 kHz RMS (dBFS) over the first 100 ms of straight beat 4 in each C bar."""
    x = decode(path)
    step = beat_frames("ch02")
    offsets = [(beat + int(p["responses"][-1])) * step for beat, key, p in phrases() if key == "C"]
    n = RATE // 10
    power = abs(np.fft.rfft(np.stack([x[i:i+n] for i in offsets]), axis=1) / n)**2
    hz = np.fft.rfftfreq(n, 1/RATE)
    return float(10*np.log10(2*power[:, (hz >= 1000) & (hz <= 4000)].sum(axis=1).mean()))


def shape(path, track):
    """Leave the backing pulse under calls and cut the mids during responses."""
    x = decode(path)
    low = ff("-i", path, "-af", "highpass=f=22,lowpass=f=160:p=2", "-ar", RATE,
             "-ac", 2, "-f", "f32le", "-").stdout
    bass = np.frombuffer(low, "<f4").reshape(-1, 2)

    step = beat_frames(track)

    def pocket(start, end, dry, sub):
        lo, hi = max(0, round(start*step)-864), round(end*step)
        part = slice(lo, hi)
        ramp = np.arange(hi-lo)
        wet = np.clip(np.minimum(ramp/864, (hi-lo-1-ramp)/240), 0, 1)[:, None]
        x[part] += wet * (bass[part]*sub - x[part]*(1-dry))

    def cycle_pockets(scene, key, base, length):
        spec = NEW_GRIDS[scene]["patterns"][key]
        for calls in spec["calls"].values():
            for b in calls:
                if b < length:
                    if scene == "ch05":
                        # Carry the rhythm on the bass under the full donation line.
                        pocket(base+b, base+b+2.15, .51, .39)
                    else:
                        pocket(base+b, base+b+.45, .78, .15)
        for lane in ("taps", "left", "right"):
            for b in spec.get(lane, []):
                if b < length:
                    pocket(base+b, base+b+.54, .55, .32)
        for b in spec.get("rests", []):
            pocket(base+b, base+b+.96, .19, .46)

    def studio_pockets(key, base):
        # Leave the pulse intact under both the short cues and the spoken prompts.
        spec = STUDIO["patterns"][key]
        for name, calls in spec["calls"].items():
            for b in calls:
                speech = name.endswith(("once_more", "walk_call"))
                pocket(base+b, base+b+(.90 if speech else .55), .60 if speech else .72, .23)
        for b in spec["taps"]:
            if b not in STUDIO["patterns"]["A"]["taps"]:
                pocket(base+b, base+b+.46, .70, .23)
        pocket(base+8, base+12, .40, .55)

    if track == "remix-2":
        for section in REMIX2["sections"]:
            patterns = section["patterns"]
            length = len(section["chords"].split())*4 // len(patterns)
            for i, key in enumerate(patterns):
                cycle_pockets(section["channel"], key, section["beat"]+i*length, length)
        wav(path, x)
        return
    if track == "remix-1":
        for section in REMIX1["sections"]:
            base, scene = section["beat"], section["channel"]
            for b in section.get("taps", []):
                pocket(b, b+.46, .62, .24)
            for b in section.get("rests", []):
                pocket(b, b+.90, .20, .42)
            for key in section.get("patterns", []):
                if scene == "ch02":
                    spec = SPELL["patterns"][key]
                    if "rest" in spec:
                        pocket(base+spec["rest"], base+spec["rest"]+.85, .20, .42)
                    if key == "C":
                        pocket(base+3, base+3.46, .35, .33)
                elif scene == "ch06":
                    studio_pockets(key, base)
                    base += STUDIO["length"]
                    continue
                else:
                    spec = NEW_GRIDS[scene]["patterns"][key]
                for lane in ("responses", "left", "right"):
                    for off in spec.get(lane, []):
                        pocket(base+off, base+off+.42, .60, .25)
                base += spec.get("length", 16)
        wav(path, x)
        return
    if track == "final-remix":
        blackout_envelope(x)
        wav(path, x)
        return
    if track in NEW_GRIDS:
        grid = NEW_GRIDS[track]
        for cycle, key in enumerate(grid["sections"]):
            cycle_pockets(track, key, cycle*grid["length"], grid["length"])
        if track == "sebae":
            pattern_c_pockets(x, track)
        if track == "signoff":
            # Clear the last bar for the CRT and lone microphone click.
            x[92*step-480:92*step] *= np.linspace(1, 0, 480)[:,None]
            x[92*step:95*step] = 0
            x[95*step:95*step+96] *= np.linspace(0, 1, 96)[:,None]
        wav(path, x)
        return
    if track != "ch06":
        for beat, _, p in phrases():
            if track != "ch02" and beat >= 16:
                break
            first, last = p["responses"][0], p["responses"][-1]
            if "rest" in p:
                pocket(beat+p["rest"], beat+last+1, .16, .65)
            else:
                pocket(beat+first, beat+min(p["length"], last+1), .47, .38)
        if track == "ch02":
            bridge_pockets(x)
    if track != "ch02":
        offset = 16 if track == "m1-transition" else 0
        for i, section in enumerate(STUDIO["sections"]):
            studio_pockets(section["pattern"], offset+i*STUDIO["length"])
    wav(path, x)


def check_pulse(path):
    audio = decode(path)
    step = beat_frames("ch06")
    expected = track_frames("ch06")
    if len(audio) != expected or STUDIO["bpm"]*step != 60*RATE:
        raise ValueError("Invalid studio grid")
    beats = np.mean(audio.reshape(-1, step, 2)**2, axis=(1, 2))
    if beats.min() < max(1e-8, np.median(beats)*.08):
        raise ValueError("Studio pulse dropped out")


def studio_bar(play, base, local, pattern, chord, bass, triad):
    """Four square quarters. The third bar is just the kick and a walking bass."""
    third = 3 if chord.endswith("m") else 4
    for i in range(4):
        at, b = base+i, local+i
        play(at, "march_kick", .58, .62)
        walking = 8 <= b < 12
        line = (0, third, 7, 12) if walking else (0, 7, 0, third)
        play(at, bass+line[i], .80, .35, 0, "round")
        if walking:
            continue
        if i % 2:
            play(at, "snare", .38, .21, .08)
        if b in (2, 14) or (b == 6 and pattern == "C"):
            for j, note in enumerate(triad):
                play(at, note, .46, .184, (j-1)*.48, "horn")
            play(at, triad[0]+12, .30, .102, 0, "horn")
    # Soft, sustained harmony under each pair of bells. Release before the snap.
    if local != 8:
        for j, note in enumerate(triad):
            play(base, note-12, 1.86, .092, (j-1)*.42, "pad")
        if local == 4 and pattern != "C":
            for j, note in enumerate(triad):
                play(base+2, note, 1.72, .078, (1-j)*.48, "keys")


def part3_bar(play, scene, bar, bass, triad):
    """A stable quarter pulse carries the half-bar answers and the switch at bar 13."""
    base = 4*bar
    packing, show, neon, night = (scene == name for name in PART3)
    desktop = show and bar >= 12
    lift = bar >= 16
    if night and bar == 23:
        for i, note in enumerate([bass, *triad, 76]):
            play(95, note, .98, .23, (i-2)*.19, "keys")
        return
    for i in range(4):
        t = base+i
        play(t, "kick", .55, .58 if i%2 == 0 else .42)
        play(t, "hat", .17, .033, -.28)
        play(t+.5, "hat", .22, .029 if night else .047, .37)
        if i%2:
            play(t, "snare", .46, .13 if night else .23, .11)
        if packing:
            # Keep a quiet, even pulse below each run. Answer between groups
            # using the same gaps the player hears in the four-bar lesson.
            grid = NEW_GRIDS[scene]
            order = grid["patterns"][grid["sections"][bar//4]]
            local = t % grid["length"]
            play(t, bass+[0,7,0,12][i], .74, .37, 0, "triangle")
            if local not in order["taps"] and local < 14:
                play(t+.5, triad[(i+bar)%3], .38, .17, -.34, "pluck")
                play(t+.75, triad[2], .23, .11, .39, "pluck")
            elif i%2 and local < 14:
                play(t+.5, bass+12, .36, .15, -.14, "slap")
        elif desktop:
            play(t, bass, .46, .42, 0, "triangle")
            play(t+.5, bass+12, .37, .21, 0, "triangle")
            for j in range(2 if bar%4==3 else 1):
                play(t+.5+j*.25, triad[(bar+i+j)%3]+12*j, .22, .11, (-1)**i*.34, "chip")
        elif show:
            play(t, bass+[0,12,7,12][i], .66, .35)
            play(t+.5, triad[(bar+i)%3]+12, .44, .18, (-1)**i*.48, "mallet")
            if bar >= 8:
                play(t+.75, triad[(bar+i+1)%3]+12, .21, .12, .25, "mallet")
        elif neon:
            play(t, bass, .81, .36, 0, "triangle")
            play(t+.5, bass+12, .38, .23)
            for j in range(2 if lift else 1):
                play(t+.5+j*.25, triad[[0,1,2,1][(i+j+bar)%4]]+12*j, .24, .13, (-1)**(i+j)*.53, "keys")
        else:
            play(t, bass+(7 if i==2 else 0), .93, .32, 0, "triangle")
            if i%2:
                play(t+.75, bass+12, .22, .16, -.1, "pluck")
            if 8 <= bar < 16 and i%2:
                for off in (.5,.75):
                    play(t+off, "skin", .19, .09, .29)
    if packing:
        for i,n in enumerate(triad):
            pan=(i-1)*.44
            for off in ([.5] if bar%4==3 else [.5,2.5]):
                play(base+off,n,.43 if bar<8 else 1.14,.135,pan,"pluck" if bar<8 else "keys")
            if lift:
                play(base,n,3.92,.072,-pan,"pad")
    elif show and not desktop:
        for i,n in enumerate(triad):
            for off in [0,1.5,3.5]:
                play(base+off,n,.38,.125,(i-1)*.51,"horn")
    elif neon or night:
        seventh = bass+24+(11 if bass in (38,43) else 10)
        for i,n in enumerate([*triad,seventh]):
            pan = (i-1.5)*.35
            play(base, n, 3.8, .145, pan, "keys")
            play(base+2.5, n, 1.43, .115, -pan, "keys")
            if lift:
                play(base, n+(12 if neon else 0), 3.98, .068, -pan, "pad")
        if night:
            for i,off in enumerate((.5,1.75,3.5)):
                play(base+off, triad[(i+bar)%3], .32, .117, .37, "pluck")
    if not packing and bar in (7,11,15,19):
        for j in range(3):
            play(base+3.25+j/4, "snare", .21, .06+.026*j, j*.23-.24)


def medley_source(track, *, preview=False):
    """Prefer the frozen take. Never silently fall back from a corrupt archive."""
    folder = REMIX_SOURCES_150 / track
    if not folder.exists() and track_bpm(track) == 150:
        folder = PUBLIC / track
    source = folder / "main.wav"
    try:
        sha = digest(source)
        meta = json.loads((folder / "manifest.json").read_text(encoding="utf8"))
        receipt = json.loads((folder / "audio_provenance.json").read_text(encoding="utf8"))
        live = (receipt["provider"] == "lyria4" and receipt["model"] == "lyria-4"
                and receipt["analysis"]["bpm"] == 150)
        synthetic = preview and track == "ch06" and receipt["provider"] == "synthetic"
        record = meta["files"]["main.wav"]
        with wave.open(str(source), "rb") as src:
            valid = (src.getparams()[:3] == (2, 2, RATE) and meta["sampleRate"] == RATE
                     and src.getnframes() == record["frames"] == meta["bars"] * BAR
                     and meta["track"] == receipt["track"] == track and record["sha256"] == sha)
    except (OSError, ValueError, KeyError, TypeError, wave.Error, EOFError) as error:
        raise ValueError(f"{track}: invalid or incomplete 150 BPM master") from error
    if not valid or not (live or synthetic) or (track == "ch06" and meta["bars"] != STUDIO_BARS):
        raise ValueError(f"{track}: live master mismatch")
    return source, sha


def final_medley(path, *, preview=False):
    """Cut from installed PCM only. All positions are absolute stereo frames."""
    n = FINAL["bars"] * BAR
    if (FINAL["bpm"], n, CHUNK_FRAMES) != (150, 8601600, 614400) or len(FINAL["sections"]) != 14:
        raise ValueError("Unexpected FINAL section grid")
    audio = np.zeros((n, 2), dtype=np.float32)
    sources, edits = {}, []
    # Crossfade into the actual pickup *before* each cut, leaving the attack
    # on its original sample and never shortening the timeline by the overlap.
    overlap = RATE * 30 // 1000
    phase = np.linspace(0, np.pi/2, overlap)[:, None]
    for i, section in enumerate(FINAL["sections"]):
        at = section["beat"] * BEAT
        if at != i * CHUNK_FRAMES:
            raise ValueError("Off-grid section boundary")
        track = section["channel"] if section["channel"] != "fever" else "ch01"
        source, sha = medley_source(track, preview=preview)
        if sources.setdefault(track, sha) != sha:
            raise ValueError(f"{track}: live master mismatch")
        begin = (section["firstBar"]-1) * BAR
        pre = overlap if i else 0
        with wave.open(str(source), "rb") as src:
            if src.getparams()[:3] != (2, 2, RATE) or begin < pre or begin + CHUNK_FRAMES > src.getnframes():
                raise ValueError(f"{track}: invalid stereo PCM slice")
            src.setpos(begin-pre)
            data = src.readframes(pre+CHUNK_FRAMES)
        take = np.frombuffer(data, "<i2").reshape(-1, 2).astype(np.float32)/32768
        edits.append(dict(track=track, sourceFrame=begin, startFrame=at, frames=CHUNK_FRAMES))
        if i:
            audio[at-pre:at] *= np.cos(phase)
            audio[at-pre:at] += take[:pre] * np.sin(phase)
        audio[at:at+CHUNK_FRAMES] = take[pre:]
        if section["channel"] == "fever":
            reprise = take[-3*BAR:].copy()
    if len(sources) != 12:
        raise ValueError("Expected twelve live sources")
    # The original signoff closes on a near-silent bar. Resolve instead on
    # the full-band ch01 cadence, retaining the signoff downbeat under it.
    audio[ENCORE:] = reprise + audio[ENCORE:] * (.24*np.exp(-np.arange(3*BAR)[:, None]/BEAT))
    edits.append(dict(track="ch01", sourceFrame=13*BAR, startFrame=ENCORE, frames=3*BAR))

    # A bright reversed cymbal pickup and crash made from the opening band's
    # own high frequencies. Both envelopes reach zero at their splice ends.
    bright = np.diff(audio[BAR:BAR+BEAT+1], axis=0)
    bright *= .024 / np.sqrt(np.mean(bright**2))
    t = np.linspace(0, 1, BEAT)[:, None]
    crash = bright * np.minimum(1, t*250) * np.exp(-5*t) * (1-t)
    for at in [i*CHUNK_FRAMES for i in range(1, 14)] + [ENCORE]:
        if at != ENCORE:
            audio[at-BEAT:at] += .64 * crash[::-1]
        audio[at:at+BEAT] += crash * (1.5 if at == ENCORE else 1)
    blackout_envelope(audio)
    fade(audio, 480)
    # Leave headroom until the integrated loudness pass.
    wav(path, audio * (.95 / np.max(abs(audio))))
    return dict(sources=sources, edits=edits, crossfadeFrames=overlap)


def arrange(track, path):
    """Original D major rhythm-section guides. One voicing per bar, on the game grid."""
    if track == "final-remix":
        return final_medley(path, preview=True)
    medley = MEDLEYS.get(track)
    chords = {
        "D": (38, 62, 66, 69), "G": (43, 62, 67, 71),
        "A": (45, 61, 64, 69), "Bm": (35, 62, 66, 71),
        "Em": (40, 64, 67, 71), "F#m": (42, 61, 66, 69)
    }
    if medley:
        progression, scenes = [], []
        for section in medley["sections"]:
            if 4*len(progression) != section["beat"]:
                raise ValueError("Harmony is off the chart grid")
            names = section["chords"].split()
            progression.extend(names)
            scenes.extend(["fever" if section.get("fever") else section["channel"]] * len(names))
        if len(scenes) != medley["bars"] or medley["bpm"] != 150:
            raise ValueError("Expected a complete medley at 150 BPM")
    elif track == "ch06":
        progression = "D G Bm A  D Em G A  Bm F#m G A  D G Em A  Bm G Em A  D G A D".split()
        if len(progression) != STUDIO_BARS or STUDIO["length"] != 16:
            raise ValueError("Expected six four-bar calibration cycles")
        scenes = [track] * STUDIO_BARS
    else:
        progression = {"ch01": "D G Bm A D F#m G A", "ch04": "D Em G A Bm G D A",
                       "ch07": "D Bm G A D G Em A",
                       "ch05": "D G Em A D Bm A D",
                       "ch03": "G F#m Em A D Bm Em A",
                       "sebae": "D Bm G D Bm G A D",
                       "bongpang": "D Em G A D F#m Em A G A F#m Bm Em G A D Bm G D A Em G A D",
                       "ch10": "D Em G A D G A D Bm F#m G A D Bm Em A G F#m Em A Bm G A D",
                       "ch11": "D A Bm G D A Em G Bm F#m G D Em F#m G A G A F#m Bm Em G A D",
                       "signoff": "G F#m Em A D Bm Em A G F#m Bm Em A D G A D F#m G Bm Em A D D"}[track].split()
        grid = NEW_GRIDS[track]
        scenes = [track] * (len(grid["sections"]) * grid["length"] // 4)
    step = beat_frames(track)
    audio = np.zeros((len(scenes)*bar_frames(track), 2))
    seed = 309+PART3.index(track) if track in PART3 else 108 if track=="sebae" else medley["bars"] if medley else int(track[-1])
    rng = np.random.default_rng(seed)
    part2 = track in ("ch03", "ch05", "sebae", "remix-2")

    def play(beat, note, length, gain, pan=0, timbre=None):
        start = round(beat * step)
        dst = audio[start:start+round(length*step)]
        t = np.arange(len(dst)) / RATE
        if note in ("kick", "march_kick"):
            x = np.sin(2*np.pi*(52*t + 2.4*(1-np.exp(-t*65)))) * np.exp(-t*20)
            if note == "march_kick":
                # A brief beater attack anchors all four footfalls without a hi-hat.
                x += .19*np.sin(2*np.pi*2600*t)*np.exp(-t*420)
        elif note == "hat":
            x = np.diff(rng.normal(size=len(t)+1)) * np.exp(-t*66)
        elif note == "snare":
            x = (.51*rng.normal(size=len(t)) + np.sin(2*np.pi*196*t)) * np.exp(-t*31)
        elif note == "skin":
            phase = 2*np.pi*(143*t+1.28*(1-np.exp(-63*t)))
            x = (np.sin(phase)+.4*np.sin(1.61*phase))*np.exp(-t*19)
            x += .4*rng.normal(size=len(t))*np.exp(-t*93)
        elif timbre:
            hz = 440*2**((note-69)/12)
            phase = t*2*np.pi*hz
            if timbre == "round":
                x = (np.sin(phase)+.26*np.sin(2*phase)+.09*np.sin(3*phase))*np.exp(-3.4*t)
            elif timbre == "triangle":
                x = np.arcsin(np.sin(phase))*.8*np.exp(-3*t)
            elif timbre == "slap":
                x = (np.sin(phase)+.54*np.sin(2*phase)+.34*np.sin(6*phase)*np.exp(-23*t))*np.exp(-6*t)
                x += .19*rng.normal(size=len(t))*np.exp(-212*t)
            elif timbre == "pad":
                x = (np.sin(phase*.997)+np.sin(phase*1.003))*np.minimum(1,t/.12)*np.exp(-.52*t)
            elif timbre == "chip":
                x = sum(np.sin(k*phase)/k for k in (1,3,5,7))*np.exp(-6*t)
            elif timbre in ("metal","mallet"):
                x = (np.sin(phase)+.46*np.sin(phase*(2.72 if timbre=="metal" else 4.02)))*np.exp(-18*t)
            elif timbre == "pluck":
                # Bent string attack with a decaying bridge buzz.
                p = phase + .005*hz*(1-np.exp(-t*41)) + .13*np.sin(32*t)
                x = (np.sin(p)+.43*np.sin(p*2.01)+.4*np.sin(p*4.02)*np.exp(-30*t))*np.exp(-10*t)
            elif timbre == "horn":
                p = phase - .002*hz*(1-np.exp(-t*86))
                x = sum(np.sin(k*p)/k for k in range(1,7))*np.minimum(1,t/.02)*np.exp(-3*t)
            else:
                x = np.sin(phase+.85*np.sin(phase*2)*np.exp(-16*t))*np.exp(-4.5*t)
                x += .28*np.sin(phase*1.004)*np.exp(-3.2*t)
        else:
            phase = t*2*np.pi*440*2**((note-69)/12)
            x = np.sin(phase) + .32*np.sin(2*phase)
            if field:
                x += .42*np.sin(4.01*phase)*np.exp(-t*32)
            else:
                x += .22*np.sin(3*phase) + .15*np.sin((4 if broadcast else 5)*phase)
            x *= np.exp(-t*(13 if field else 6 if broadcast else 9))
        x *= np.minimum(1, t/.0015) * np.minimum(1, (len(t)/RATE-t)/.015)
        dst += (gain*x[:, None]) * [1-pan, 1+pan]

    for bar, scene in enumerate(scenes):
        base = bar*4
        full = scene == "fever"
        broadcast = scene == "ch01" or full
        field = scene in ("ch04", "ch03")
        bass, *triad = chords[progression[bar % len(progression)]]
        if scene == "ch06":
            if medley:
                section = next(s for s in medley["sections"] if s["beat"] <= base < s["beat"]+16 and s["channel"] == scene)
                local, pattern = base-section["beat"], section["patterns"][0]
            else:
                cycle, local = divmod(base, STUDIO["length"])
                pattern = STUDIO["sections"][cycle]["pattern"]
            studio_bar(play, base, local, pattern, progression[bar], bass, triad)
            continue
        if track in PART3:
            part3_bar(play, track, bar, bass, triad)
            continue
        if part2:
            # A dry, shared downbeat anchors the four different rhythm sections.
            folk, city, brass = scene == "sebae", scene == "ch03", scene in ("ch05","fever")
            for i in range(4):
                beat = base+i
                play(beat, "kick", .52, .52 if i%2 == 0 else .37)
                play(beat, bass+(12 if i%2 else 0), .69, .31)
                play(beat, "hat", .21, .047, -.18)
                if i%2:
                    play(beat, "skin" if folk else "snare", .45, .26 if not brass else .16, .18)
                play(beat+.5, "hat", .23, .026 if brass else .041, .39)
                if folk:
                    play(beat+.75, "skin", .22, .14, -.4)
                    play(beat+.5, [62,64,66,69,71,74,71,69][(i+bar*3)%8], .48, .20, .34*(-1)**i, "pluck")
                elif city:
                    play(beat+.75, bass+19, .21, .105)
                else:
                    play(beat+.75, bass+(19 if i%2 else 12), .22, .21, -.1)
            if brass:
                for i,note in enumerate(triad):
                    play(base+.5, note-12, .36, .11, (i-1)*.43, "keys")
                    for off in ([2.25,2.75,3.5] if full else [2.25,3.5] if bar%2 else [2.5]):
                        play(base+off, note+(12 if full and i==0 else 0), .33, .16, (i-1)*.55, "horn")
                if full:
                    play(base, bass+7, 3.8, .21, .1, "horn")
            elif city:
                seventh = bass+24+(11 if progression[bar%len(progression)] in ("G","D") else 10)
                for i,note in enumerate([*triad,seventh]):
                    play(base, note, 2.9, .145, (i-1.5)*.32, "keys")
                    play(base+2.5, note, 1.49, .118, (1.5-i)*.35, "keys")
                for j,offset in enumerate([.5,1.5,3.5]):
                    note = triad[-1]+12-(j if bar%2 else [5,2,0][j])
                    play(base+offset, note, .46, .096, .38, "keys")
            elif folk:
                for i,off in enumerate([0,1.75,3]):
                    play(base+off, triad[(i+bar)%3], .82, .18, -.37, "pluck")
            else:
                for i,off in enumerate([.25,.75,2.25,3.5]):
                    play(base+off, triad[i%3], .22, .15, -.44)
            if medley and any(s["beat"]==base+4 for s in medley["sections"]):
                for j in range(3):
                    play(base+3.25+j/4, "skin" if folk else "snare", .21, .08+.04*j, j*.25-.25)
            continue
        if medley:
            if full:
                for i, note in enumerate(triad):
                    play(base, note-12, 3.8, .17, (i-1)*.42)
                    play(base+1.5, note+12, .44, .088, (1-i)*.48)
                    play(base+2.5, note, 1.4, .128, (i-1)*.38)
                play(base+3, bass+12, .95, .37)
            elif scene == "ch02":
                for i, off in enumerate([0, 1.5, 2.5, 3.5]):
                    play(base+off, triad[(bar+i)%3]+12, .44, .135, .47*(-1)**i)
            elif scene in ("ch07", "ch10"):
                for off in (.25, .75, 2.25, 3.5):
                    play(base+off, bass+19, .22, .13, -.44)
            elif scene in ("ch05", "ch11"):
                for i, note in enumerate(triad):
                    play(base+i*.5, note+12, 1.45, .12, (i-1)*.55)
            if any(s["beat"] == base+4 for s in medley["sections"]):
                for i in range(4):
                    play(base+3+i/4, "snare", .22, .07+.044*i, .17*i-.3)
        for i in range(4):
            beat = base+i
            play(beat, "kick", .55, .29 if field else .51 if i%2 == 0 else .33)
            if i%2:
                play(beat, "snare", .42, .09 if field else .23, .1)
            for off in (0, .5):
                play(beat+off, "hat", .22, .046 if off else .028, -.32)
            if i != 3 or not broadcast:
                play(beat, bass+(12 if i%2 else 0), .76, .31)
            if field:
                play(beat+.5, triad[(bar+i*2)%3]+12, .47, .18, (-1)**i*.35)
            elif not broadcast:
                play(beat+.75, bass+12, .23, .18)
        for offset in ([0, 1.5, 2] if broadcast else [0, 2] if field else [.5, 1.75, 3.5]):
            for i, note in enumerate(triad):
                play(base+offset, note, .48, .119, (i-1)*.51)
    wav(path, fade(audio * (.88/np.abs(audio).max())))
    if track == "ch06":
        check_pulse(path)
    else:
        shape(path, track)


def prepare(work, tracks=None):
    for track in (*MEDLEYS, *NEW_GRIDS):
        if tracks is None or track in tracks:
            arrange(track, work / f"{track}-guide.wav")
    transition = tracks is None or "m1-transition" in tracks
    runway = work / "ch06-guide.wav"
    if transition or "ch06" in tracks:
        arrange("ch06", runway)
    if not transition and "ch02" not in tracks:
        return
    spell = decode(AUDIO / "fixture/spell.flac")
    if len(spell) != track_frames("ch02"):
        raise ValueError("Need the full 32-bar shrine take")
    shrine = work / "ch02-guide.wav"
    wav(shrine, fade(spell))
    shape(shrine, "ch02")

    if transition:
        intro = fade(decode(shrine)[:4 * BAR].copy())
        wav(work / "m1-transition-guide.wav", np.vstack((intro, decode(runway))) * (32768/32767))
