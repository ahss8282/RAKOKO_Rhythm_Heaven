"""Prepare game one-shots from recorded Sound effects and tuned studio tones."""
from functools import lru_cache
import numpy as np
import voices

from common import AUDIO, CUES, RATE, digest, fade, ff, wav


@lru_cache(None)
def take(name):
    # Remove rumble before trimming. Reserve the midrange for small speakers.
    data = ff("-i", AUDIO / "fixture" / (name + ".flac"),
              "-af", "highpass=f=95,equalizer=f=1900:t=o:w=2:g=5,lowpass=f=10500",
              "-ar", RATE, "-ac", 2, "-f", "f32le", "-").stdout
    return np.frombuffer(data, "<f4").reshape(-1, 2)


def clip(name, start=0, stop=1, speed=1, length=.38):
    x = take(name)[round(start*RATE):round(stop*RATE)]
    energy = np.abs(x).max(axis=1)
    active = np.flatnonzero(energy > energy.max() * .055)
    x = x[max(0, active[0]-64):active[-1]+2400]
    pos = np.arange(0, min(len(x), length*RATE*speed), speed)
    out = np.column_stack([np.interp(pos, np.arange(len(x)), ch) for ch in x.T])
    out = fade(out, min(48, len(out)//4))
    out[-480:] *= np.linspace(1, 0, 480)[:, None]
    return out / np.max(np.abs(out))


def mix(*layers):
    # Each entry is a trimmed recording, its gain, and its offset in ms.
    x = np.zeros((max(len(a)+t*48 for a, _, t in layers), 2))
    for a, gain, t in layers:
        x[t*48:t*48+len(a)] += gain * a
    return x


# Concert pitches for the sampled one-shots. The two partials of the source
# handbell are inharmonic (1988/5308 Hz), so isolate the body before tuning.
B, D, E, FS, A = 493.883, 587.330, 659.255, 739.989, 880.0


def attack(x, ms, decay=42):
    """Move the strongest 1 ms to the front, preserving one ms of pre-roll."""
    energy = np.mean(x**2, axis=1)
    peak = np.argmax(np.convolve(energy, np.ones(48), "valid"))
    start = max(0, peak-48)
    out = x[start:start+ms*48].copy()
    out *= np.exp(-np.arange(len(out))/(decay*48))[:, None]
    fade(out, 16)
    out[-240:] *= np.linspace(1, 0, 240)[:, None]
    return out / abs(out).max()


@lru_cache(None)
def bell(hz, ms=220):
    raw = take("bell")
    spectrum = np.fft.rfft(raw, axis=0)
    freq = np.fft.rfftfreq(len(raw), 1/RATE)
    spectrum *= np.exp(-.5*((freq-1988)/150)**2)[:, None]
    body = np.fft.irfft(spectrum, n=len(raw), axis=0)
    peak = np.argmax(np.convolve(np.mean(body**2, axis=1), np.ones(48), "valid"))
    pos = max(0, peak-48) + np.arange(ms*48)*hz/1988
    out = np.column_stack([np.interp(pos, np.arange(len(body)), ch) for ch in body.T])
    out *= np.exp(-np.arange(len(out))/(ms*18))[:, None]
    fade(out, 60)
    out[-480:] *= np.linspace(1, 0, 480)[:, None]
    return out / abs(out).max()


def wood(hz=A):
    return attack(clip("shrine", 0, .38, hz/843), 67, 13)


def chime(hz, ms=240):
    return mix((wood(A), 1.4, 0), (bell(hz, ms), .72, 0), (bell(hz*2, ms//2), .39, 0))


def shrine():
    pop = attack(clip("shrine", 2, 2.48, A/836), 74, 23)
    paper = clip("paper", speed=.90)
    return {
        "anchor_ch02_tick": mix((wood(D*.97), 1, 0), (pop, .45, 2)),
        "cue_ch02_bell": chime(B*2, 160),  # Calibration
        "cue_ch02_bell_1": chime(B),
        "cue_ch02_bell_2": chime(D),
        "cue_ch02_onyx": mix((chime(FS, 277), 1, 0),
                              (attack(clip("onyx"), 120), .20, 2)),
        # Keep the 48 ms pitch step, with a 24 ms gap before beat two.
        "cue_ch02_shy": mix((chime(A, 123), 1, 0), (bell(D*2, 128), .80, 48)),
        "cue_ch02_hush": clip("shrine", 4, 4.6, 4*D/2105, .32),
        "hit_ch02_perfect_1": mix((wood(), .94, 0), (bell(E, 185), .87, 0),
                                  (bell(E*2, 95), .35, 0), (pop, .54, 15)),
        "hit_ch02_perfect_2": mix((pop, 1, 0), (bell(B*2, 165), .89, 0),
                                  (bell(B*4, 75), .22, 0), (wood(), .49, 19)),
        "hit_ch02_good_early": mix((pop, .9, 0), (bell(D, 102), .5, 4)),
        "hit_ch02_good_late": mix((wood(E), .9, 0), (bell(B, 124), .44, 4), (pop, .5, 29)),
        "hit_ch02_miss": mix((paper[:5200], 1, 0), (pop, .56, 31)),
        "hit_ch02_whiff": clip("paper", .1, .23, .68, .093),
        "react_ch02_phrase_clear": mix((chime(B*2, 202), .71, 0), (bell(D*2, 166), .62, 41)),
        "ui_practice_ok": mix((pop, .88, 0), (chime(D*2, 180), .66, 18)),
        "ui_practice_retry": mix((wood(B), 1, 0), (pop, .54, 5), (bell(B, 118), .35, 6),
                                 (bell(2*B, 65), .18, 0)),
        "ui_count_tick": mix((wood(A), .81, 0), (pop, .48, 0)),
        "sfx_demo_click": mix((wood(1540), 1, 0), (attack(pop, 61, 8), .84, 2)),
        "ui_count_go": mix((wood(A), .96, 0), (bell(FS*2, 160), .7, 0))
    }


def tone(hz, ms, shimmer=.13):
    """A dry studio transducer with a short, bright attack and stereo upper partial."""
    t = np.arange(ms*48)[:, None] / RATE
    phase = 2*np.pi*hz*t
    body = np.sin(phase) + .55*np.sin(2*phase) + .23*np.sin(3*phase)
    glint = np.sin(4*phase + 2*np.pi*t*np.array([-3, 3]))
    envelope = np.exp(-t/.093) * np.minimum(1, t/.0008)
    envelope *= np.minimum(1, (ms/1000-t)/.012)**2
    return (body + shimmer*glint) * envelope


def burst(ms, seed, low, high):
    """Reproducible band-limited noise with a shared centre and stereo edges."""
    n = ms*48
    noise = np.random.default_rng(seed).normal(size=(n, 3))
    hz = np.fft.rfftfreq(n, 1/RATE)
    band = (1-np.exp(-(hz/low)**4))*np.exp(-(hz/high)**4)
    noise = np.fft.irfft(np.fft.rfft(noise, axis=0)*band[:, None], n=n, axis=0)
    return (noise[:, :1] + .55*noise[:, 1:])/np.std(noise)


def transitions():
    # Snare wires over a falling skin, then a lower tom one sixteenth later.
    def stroke(hz, ms, seed, wires):
        t = np.arange(ms*48)[:, None]/RATE
        phase = 2*np.pi*(hz*t+1.45*(1-np.exp(-t/.010)))
        body = (np.sin(phase)+.39*np.sin(1.72*phase))*np.exp(-t/.038)
        snap = burst(ms, seed, 740, 8300)*np.exp(-t/.020)
        return fade(body+wires*snap, 32)
    fill = mix((stroke(218, 113, 802, .86), 1, 0), (stroke(143, 140, 803, .48), .83, 100))

    # A fast tuning sweep with a short burst of static and a clear lock tone.
    t = np.arange(96*48)[:, None]/RATE
    sweep = np.sin(2*np.pi*(430*t+8100*t*t))
    zap = (sweep+.68*burst(96, 804, 1400, 7800)*np.exp(-t/.009))*np.exp(-t/.038)
    switch = mix((fade(zap, 24), 1, 0), (tone(D*2, 166), .60, 54), (tone(A*2, 112), .28, 54))

    # A closed hat marks the pickup. The shaker opens behind it and cuts off
    # before the room changes, even on the two late REMIX 1 exits.
    t = np.arange(248*48)[:, None]/RATE
    hat = burst(248, 805, 1950, 10800)
    opening = .06+.36*(t/.248)**1.6
    rise = hat*(1.25*np.exp(-t/.006)+opening)*np.minimum(1, (.248-t)/.024)
    return {"trn_drum_fill": fill, "trn_channel_zap": switch, "trn_cymbal_rise": fade(rise, 24)}


def studio():
    shutter = attack(clip("camera", .032, .104), 70, 21)
    click = attack(clip("buffer", .091, .132, .26), 52, 10)
    tread = attack(clip("walk"), 94, 26)
    sole = attack(clip("studio", .42, .75, (D/2)/269), 128, 35)
    glitch = attack(clip("miss", speed=1.18), 128, 50)

    def ding(hz, ms=218):
        # Short inharmonic glass partials above the tuned calibration pitch.
        return mix((tone(hz, ms, .34), .86, 0), (bell(hz*2.73, ms*3//4), .64, 0),
                   (bell(hz*4.61, ms//2), .39, 0), (click, .22, 0))

    bank = {
        "cue_ch06_ding_1": ding(B),
        "cue_ch06_ding_2": ding(D),
        # A short rising three-syllable prompt, distinct from the glass dings.
        "cue_ch06_once_more": mix((click, .86, 0), (tone(FS, 75), 1, 0),
                                  (tone(A, 76), .63, 89), (tone(D*2, 121), .68, 180)),
        "cue_ch06_walk_call": mix((click, .95, 0), (tone(E, 71), 1, 0), (tone(B*2, 99, .25), .8, 81)),
        # This one-shot, repeated at +5, +6 and +7, is the actual count-in.
        "cue_ch06_step_count": ding(A, 116),
        "cue_ch06_auto_npose": mix((tone(A, 107), .7, 0), (shutter, .42, 1)),
        "cue_ch06_auto_done": mix((tone(D*2, 168), .9, 0), (tone(FS*2, 115), .45, 45)),
        "hit_ch06_npose": mix((shutter, 1, 0), (tone(FS, 117), .6, 0), (click, .52, 28),
                               (attack(clip("nposeHit"), 137), .54, 0)),
        "hit_ch06_complete": mix((tone(B*2, 246), 1, 0), (shutter, .65, 0),
                                  (tone(D*2, 180), .61, 54), (tone(FS*2, 226), .57, 110)),
        "hit_ch06_barely": mix((sole, .91, 0), (tread, .5, 25), (glitch, .36, 0), (click, .39, 62)),
        "hit_ch06_miss": mix((glitch, 1, 0), (tone(D/2, 89, .38), .72, 0),
                              (tone(B/2, 105, .45), .5, 97), (click, .4, 111))
    }
    for side, hz, pan in [("l", 120, [1, .82]), ("r", 134, [.82, 1])]:
        # A brief pitch drop models the floor taking weight. The shoe, wood
        # and contact click all land together, without a second attack.
        t = np.arange(120*48)[:, None]/RATE
        floor = np.sin(2*np.pi*hz*(t + .005*(1-np.exp(-t/.009))))
        floor *= np.exp(-t/.038)*np.minimum(1, t/.0008)
        foot = mix((tread, .52, 0), (sole, 1, 0), (click, .50, 0),
                   (fade(floor, 96), .84, 1), (wood(hz*8), 1.05, 1), (wood(hz*2.6), .85, 2))
        if side == "r":
            foot = foot[:, ::-1]  # Mirror the recorded contact before panning.
        bank["hit_ch06_step_"+side] = foot * pan
        # Dampen the body behind the curtain, keeping a dry contact at time zero.
        damped = np.stack([np.convolve(ch, np.ones(11)/11, "same") for ch in foot.T], axis=1)
        bank["hit_ch06_curtain_"+side] = mix((damped, 1, 0), (click, .50, 0),
                                             (wood(hz*2), .24, 1), (damped, .16, 24)) * pan
    return bank


def broadcast():
    # A clapper leads each rising tick. The muted double knock means wait.
    key = attack(clip("camera", .11, .26, 1.34), 64, 15)
    clack = mix((key, 1, 0), (wood(D), .93, 0), (wood(A), .38, 8))
    return {
        **{f"cue_ch01_tick_{i}": mix((wood(hz), 1.18, 0), (key, .68, 0),
                                      (tone(hz, 126), .72, 0))
           for i, hz in enumerate((D, FS, A), 1)},
        "cue_ch01_hold": mix((wood(E), 1, 0), (tone(E, 78), .66, 0),
                              (wood(D/2), .78, 96), (tone(D/2, 125), .5, 96)),
        "hit_ch01_onair": mix((clack, 1.22, 0), (tone(D*2, 246), .85, 0),
                               (bell(A*2, 221), .61, 12), (bell(FS*2, 198), .57, 43)),
        "hit_ch01_miss": mix((key, .65, 0), (tone(D/2, 129, .56), 1, 0), (tone(A/4, 140), .63, 86)),
        "hit_ch01_whiff": mix((key, .43, 0), (tone(FS/2, 65, .3), .67, 0))
    }


def field_note():
    paper = attack(clip("paper", speed=1.2), 93, 34)
    pad = attack(clip("walk", speed=.78), 118, 29)
    def stamp(hz, delay):
        return mix((pad, 1.45, 0), (paper, .94, 0), (tone(hz, 125, .4), .56, 0),
                   (wood(hz*8), 1.1, 1), (tone(hz*8, 66), .47, 0), (pad, .41, delay))
    # Lead the three survey calls with paper, an ink pad or a double stamp.
    # Keep the bell, rising chirp and two warning tones distinct in mono.
    t = np.arange(48*130)[:, None] / RATE
    chirp = np.sin(2*np.pi*(520*t + 3100*t*t)) * np.exp(-t*19)
    alert = mix((paper, .96, 0), (pad, 1, 0), (tone(1220, 82), .76, 0),
                (pad, .77, 112), (tone(810, 108), .64, 112))
    # A felt-tip scrape, with a lighter return stroke and a short pad impact.
    grain = np.random.default_rng(402).normal(size=(48*86, 2))
    scrape = np.diff(grain, axis=0, prepend=0)
    scrape = np.stack([np.convolve(ch, np.ones(9)/9, "same") for ch in scrape.T], axis=1)
    marker = mix((attack(scrape, 78, 24), 1, 0), (paper, .85, 0), (tone(142, 93, .45), .7, 0))
    return {
        "cue_ch04_reward": mix((paper, .9, 0), (chime(E*2, 170), .88, 0),
                                (bell(A, 195), .95, 110)) * [1, .72],
        "cue_ch04_imcha": mix((pad, 1, 0), (chirp, .84, 0), (wood(D), .68, 0),
                               (tone(E, 134), .56, 109), (wood(A), .64, 103)) * [.72, 1],
        "cue_ch04_yeongcha": alert * [.72, 1],
        "hit_ch04_reward": mix((stamp(D/4, 29), .93, 0), (bell(A*2, 252), 1, 7), (bell(D*2), .8, 56)),
        "hit_ch04_imcha": mix((stamp(A/4, 42), 1, 0), (chirp, .94, 18), (wood(E), .62, 81)),
        "hit_ch04_yeongcha": mix((stamp(B/4, 22), .88, 0), (marker, 1.35, 0),
                                  (marker, .94, 92), (pad, .61, 92)),
        "react_ch04_pass": mix((stamp(D/4, 27), .9, 0), (paper, .7, 33),
                               (bell(D*2, 178), .7, 0), (bell(A*2, 141), .48, 47)),
        "hit_ch04_wrong": mix((paper, .9, 0), (tone(425, 94, .5), 1, 0), (tone(270, 140, .6), .74, 76)),
        "hit_ch04_miss": mix((paper, 1, 0), (wood(B), .78, 0), (tone(B/2, 131, .4), .47, 26)),
        "hit_ch04_whiff": mix((paper, .95, 0), (wood(E), .45, 0))
    }


def mine_hits():
    """Radar lock and short pressure pop, then a heavier double-mine charge."""
    t = np.arange(186*48)[:, None]/RATE
    lock = np.sin(2*np.pi*(1480*t-5*(1-np.exp(-t/.006))))*np.exp(-t/.028)
    pop = np.sin(2*np.pi*(98*t+2.9*(1-np.exp(-t/.012))))*np.exp(-t/.044)
    trigger = 1.12*pop + .78*lock + .46*burst(186, 705, 520, 5400)*np.exp(-t/.016)

    t = np.arange(272*48)[:, None]/RATE
    pressure = np.sin(2*np.pi*(65*t+3.8*(1-np.exp(-t/.016))))*np.exp(-t/.063)
    debris = burst(272, 706, 270, 4400)*np.exp(-t/.041)
    blast = np.tanh(1.5*pressure+.90*debris) + .32*burst(272, 707, 920, 7200)*np.exp(-t/.012)
    return fade(trigger, 24), fade(blast, 36)


def turret():
    ratchet = attack(clip("buffer", .071, .24, .68), 81, 18)
    knock = attack(clip("studio", .42, .75, .63), 155, 39)
    bank = {}
    for side, hz, pan in [("left", A, [1, .56]), ("right", D/2, [.56, 1])]:
        call = mix((tone(hz, 158, .49), .94, 0), (ratchet, .65, 0), (tone(hz*2, 97), .23, 0))
        bank["cue_ch07_"+side] = call * pan
        bank["cue_ch07_"+side+"_dbl"] = mix((call, 1, 0), (call, .67, 96)) * pan
    # Reactions dispatches repair by lane and the second B hit as mine_plant.
    hit_ch07_repair, hit_ch07_plant = mine_hits()
    bank["hit_ch07_left"] = hit_ch07_repair * [1, .64]
    bank["hit_ch07_right"] = hit_ch07_repair[:, ::-1] * [.64, 1]
    bank["hit_ch07_mine_plant"] = hit_ch07_plant
    # Short stepped noise bursts over a falling resonator, with a dry metal attack.
    t = np.arange(48*340)[:, None] / RATE
    noise = np.random.default_rng(3123).uniform(-1, 1, (len(t)//5, 2)).repeat(5, axis=0)
    boom = noise*np.exp(-t*14) + .85*np.sin(2*np.pi*(64*t + 4*(1-np.exp(-42*t))))*np.exp(-t*11)
    bank["hit_ch07_mine_boom"] = mix((boom, 1, 0), (knock, .87, 0), (ratchet, .56, 0))
    bank["hit_ch07_wrong"] = mix((ratchet, 1, 0), (tone(B, 83, .65), 1, 0),
                                  (tone(E/2, 180, .62), .74, 66), (ratchet, .63, 108))
    bank["hit_ch07_miss"] = mix((knock, .8, 0), (tone(FS/2, 169, .58), 1, 0), (ratchet, .61, 47))
    bank["hit_ch07_whiff"] = mix((ratchet, .82, 0), (knock, .67, 0))
    return bank


def remix():
    switch = attack(clip("buffer", .09, .185, .61), 58, 12)
    key = attack(clip("camera", .07, .24, 1.19), 65, 18)
    stamp = attack(clip("paper", speed=1.22), 134, 35)
    shoe = attack(clip("walk", speed=1.32), 116, 27)
    shutter = attack(clip("camera", .025, .22, .7), 145, 30)
    t = np.arange(48*295)[:, None]/RATE
    sweep = np.sin(2*np.pi*(D/4*t + 47*(1-np.exp(-55*t)))) * np.exp(-10*t)
    hiss = np.random.default_rng(903).normal(0, .34, (len(t), 2))*np.exp(-16*t)
    thud = np.sin(2*np.pi*(A/16*t + 3*(1-np.exp(-34*t)))) * np.exp(-12*t)
    bank = {
        "cue_cameo_snap": mix((switch, 1, 0), (key, .69, 9)),
        "cue_ch03_fortune": mix((chime(D*2, 190), .86, 0), (bell(A*2), .76, 79)),
        "hit_ch03_win": mix((tone(FS, 218), 1, 0), (bell(A*2), .78, 50), (tone(D*2, 211), .72, 95)),
        "hit_ch03_lose": mix((tone(B, 108), 1, 0), (tone(FS/2, 202), .75, 91), (shoe, .62, 0)),
        "cue_ch05_chat": mix((tone(A, 92), 1, 0), (key, .7, 0), (tone(B, 123), .76, 70)),
        "hit_ch05_reward": mix((stamp, 1, 0), (tone(D*2, 193), .85, 0), (bell(FS*2), .64, 41)),
        "hit_ch05_imcha": mix((shutter, .76, 0), (tone(E, 106), 1, 0), (wood(FS), .78, 33)),
        "hit_ch05_yeongcha": mix((tone(B/2, 126), .91, 0), (stamp, 1, 0), (tone(B, 151), .79, 61)),
        "cue_ch08_count": mix((wood(B), 1, 0), (tone(D, 113), .58, 0)),
        "hit_ch08_seat": mix((shoe, 1, 0), (wood(A), .87, 0), (tone(D/2, 154), .74, 0),
                              (tone(A, 83), .33, 1)),
        "cue_ch09_crash": mix((hiss+thud, 1, 0), (shutter, 1, 0), (tone(FS, 99), .81, 0), (key, .53, 64)),
        "hit_ch09_run": mix((shoe, 1, 0), (switch, .92, 0), (tone(FS*2, 79), .62, 0), (shoe, .39, 39)),
        "cue_ch10_app": mix((key, 1, 0), (tone(FS*2, 110), .78, 0), (tone(A*2, 122), .54, 62)),
        "hit_ch10_ok": mix((switch, .81, 0), (tone(A, 181), 1, 0), (tone(D*2, 201), .66, 74)),
        "hit_ch10_cancel": mix((switch, .91, 0), (tone(E, 101, .49), 1, 0), (tone(D, 81), .8, 86)),
        "cue_ch11_karaoke": mix((tone(E, 174), 1, 0), (bell(B*2, 207), .7, 17)),
        "hit_ch11_jump": mix((wood(D), 1, 0), (tone(A, 152), .94, 0), (tone(A*2, 180), .61, 51)),
        "cue_ch12_petition": mix((stamp, .99, 0), (tone(FS, 127), .79, 0), (key, .7, 36)),
        "hit_ch12_stamp": mix((wood(E), 1, 0), (tone(D/2, 172), .62, 0), (stamp, .88, 8), (shoe, .55, 26)),
        "sfx_ch12_crt_off": mix((sweep + hiss*.43, 1, 0), (switch, .89, 0)),
        "cue_ch12_mic_click": mix((switch, 1, 0), (shutter, .86, 0), (key, .75, 26), (tone(D*2, 78), .47, 1)),
        "hit_ch12_encore": mix((switch, 1.25, 0), (key, .85, 2), (chime(D*2, 145), 1.35, 0), (tone(D, 312), 1, 0), (tone(FS, 328), .77, 0),
                                (tone(A, 361), .67, 0), (bell(D*2, 388), .98, 36),
                                (bell(A*2, 400), .83, 104), (tone(D*2, 384), .48, 200))
    }
    for x in bank.values():
        x *= (1 + 1.15*np.exp(-np.arange(len(x))/148))[:, None]
    return bank


def part2(voice_root):
    """Distinct listening contours and responses for the three new lessons."""
    snap = attack(clip("camera", .029, .212, .94), 145, 32)
    clap = attack(clip("camera", .11, .26, 1.46), 72, 17)
    tear = attack(clip("paper", speed=1.45), 109, 24)
    pop = attack(clip("shrine", 2, 2.48, 1.09), 95, 22)
    bank = {}
    # A short cheese alert under the dry vocal. The extra plucked
    # syllables are for offline play alone, and have different cadences by lane.
    lines = {
        "cue_ch05_dono_1": (D, E, FS, E, D),
        "cue_ch05_dono_2_v2": (E, D, FS, A, FS, E),
        "cue_ch05_meal": (FS, A, FS, A, D*2, D*2),
        "cue_ch05_slip_1": (B, B, D, B, FS/2, E/2, B/2),
        "cue_ch05_slip_2": (D, B, D, FS/2, D/2, B/2, D/2)
    }
    for name, notes in lines.items():
        layers = [(chime(D*2,150), 1, 0), (bell(notes[-1]*2,155), .68, 57)]
        if not voices.resolve(name, voice_root):
            step = (voices.MANIFEST[name].ms-210)//(len(notes)-1)
            for i,hz in enumerate(notes):
                layers.append((tone(hz, 98, .3), .64 if i%2==0 else .5, 110+i*step))
        bank[name] = mix(*layers)
    bank["hit_ch05_nod"] = mix((wood(FS), 1, 0), (tone(A,147), .68, 0), (clap, .68, 39))
    # A rising rubbery pop with a bright woodblock downbeat on BOTH dodges.
    t = np.arange(48*146)[:, None]/RATE
    for i, hz in enumerate((FS, A), 1):
        name = f"hit_ch05_cringe_{i}"
        spring = np.sin(2*np.pi*(hz*t - 6*(1-np.exp(-54*t)))) * np.exp(-15*t)
        layers = [(wood(hz*1.5),1.4,0), (pop,1,0), (spring,.84,0), (bell(hz*2,135),.66,43)]
        if not voices.resolve(name, voice_root):
            for j in range(2*i):
                layers.append((tone(hz*(1+.15*j), 104), .56, 26+j*(100 if i==1 else 110)))
        bank[name] = mix(*layers)
    crack = [(tear, 1.35, 0), (snap, .93, 9), (wood(D*2), 1, 0), (pop, .65, 54)]
    counter = voices.resolve("hit_ch05_imcha", voice_root)
    if counter:
        crack.append((voices.process_voice(counter, "hit_ch05_imcha"), 3, 12))
    bank["hit_ch05_crack"] = mix(*crack)

    t = np.arange(470*48)[:,None]/RATE
    whistle = sum(np.sin(2*np.pi*(hz*t-5*(1-np.exp(-t*37))+.09*np.sin(30*t))) for hz in (779,981))
    whistle *= np.interp(t,[0,.035,.15,.19,.23,.4,.47],[0,1,.89,.15,1,.92,0])
    # Leave preview tones in the SFX bank only. A cached take replaces the
    # four syllable pulses, retaining the high/low chime at sample zero.
    for name in voices.CALM:
        west = name == "cue_ch03_west_calm"
        hz = D*2 if west else D/2
        layers = [(chime(hz, 178), 1, 0), (bell(A if west else B, 126), .34, 0)]
        if not voices.resolve(name, voice_root):
            layers.extend((tone(hz, 140), .35, t) for t in (36, 184, 332, 480))
        bank[name] = mix(*layers) * ([1, .72] if west else [.72, 1])
    for name, shift in (("cue_ch03_climb_dragon", 8), ("cue_ch03_climb_tiger", 4)):
        layers = [(wood(A), 1.5, 0), (bell(D,116), .83, 0), (bell(A,125), .79, 54+shift),
                  (whistle, .38, 0)]
        # A distinct, deterministic syllable rhythm until the dry take exists.
        if not voices.resolve(name, voice_root):
            spec = voices.MANIFEST[name]
            count = len(spec.text.replace(" ", ""))-1
            for j in range(count):
                hz = D+(A-D)*j/(count-1)
                layers.append((tone(hz,104), .55, 97+(spec.ms-201)*j//(count-1)))
        bank[name] = mix(*layers)*[1, .72]
    boarded = [(pop,1.2,0), (bell(A*2,146), .64, 0), (bell(D*4,126), .53, 83)]
    if not voices.resolve("react_ch03_boarded", voice_root):
        boarded.extend((tone(hz,115),.62,44+120*i) for i,hz in enumerate((D,FS,A,D*2)))
    bank["react_ch03_boarded"] = mix(*boarded)
    bank["hit_ch03_cheer"] = mix((pop, .92, 0), (tone(A,187), .72, 0), (bell(FS*2,164), .73, 54))
    # One short stamp. The low E resonates from the attack through the tail,
    # with a fixed upper partial for clarity on small speakers.
    bank["hit_ch03_blue"] = mix((wood(E), 1.12, 0), (pop, .82, 0), (clap, .68, 3),
                                (tone(E/2, 158, .24), .82, 0), (tone(E*2, 102), .24, 9))
    shimmer = [(wood(A), 1, 0), (bell(A*2, 148), .72, 0), (bell(D*4, 155), .54, 53)]
    if not voices.resolve("react_ch03_blue", voice_root):
        shimmer.append((clip("kimong2", speed=1.17, length=.25), .78, 46))
    bank["react_ch03_blue"] = mix(*shimmer)
    bank["hit_ch03_train"] = mix((chime(A,182), 1, 0), (tone(D*2,235), .75, 75),
                                 (bell(FS*2,235), .91, 136), (clap, .71, 181))

    t = np.arange(220*48)[:,None]/RATE
    phase = 2*np.pi*(158*t+1.6*(1-np.exp(-58*t)))
    skin = (np.sin(phase)+.58*np.sin(1.58*phase)+.22*np.sin(4.73*phase))*np.exp(-23*t)
    drum = mix((wood(A), 1.43, 0), (skin, .84, 0), (clap, .53, 3))
    gong = mix((bell(1460,245), 1, 0), (bell(2148,213), .79, 0), (bell(3357,114), .4, 0))
    bank.update({
        "cue_sebae_prep": drum,
        "cue_sebae_queue": mix((wood(D*2), 1.4, 0), (gong, .71, 0)),
        # Retain both drum attacks and a shorter, damped gong on the upbeat.
        "cue_sebae_rush": mix((drum, 1, 0), (wood(B*2), .9, 82), (drum, .63, 124),
                              (fade(gong[:48*164].copy(), 48*8), .46, 180)),
        "hit_sebae_down": mix((drum, .74, 0), (tear, .81, 0), (tone(D/2,157,.6), .52, 15)),
        "hit_sebae_up": mix((pop, .96, 0), (tone(FS,137), .75, 0), (bell(A,152), .67, 64)),
        "hit_sebae_bow": mix((wood(E), 1, 0), (drum, .78, 9), (bell(D*2,128), .52, 43)),
        "hit_sebae_pouch": mix((drum, .78, 0), (chime(A,140), .8, 0), (bell(D*2,138), .91, 52),
                               (bell(A*2,167), .54, 90))
    })
    for i,(scene,hz) in enumerate([("ch05",A),("ch03",FS),("sebae",E)]):
        bank[f"hit_{scene}_miss"] = mix((tear, .97, 0), (wood(hz), .88, 0), (tone(hz/2,130,.4), .54, 29))
        bank[f"hit_{scene}_whiff"] = mix((clap, .8, 0), (wood(hz), .74, 2), (tone(hz,78), .52, 0))
        if scene != "sebae":
            bank[f"hit_{scene}_wrong"] = mix((snap, 1, 0), (tone(hz,78,.52), .85, 0),
                                             (tone(hz*.71,164), .61, 72+i*10))
    return {name:x*(1+1.4*np.exp(-np.arange(len(x))/159))[:,None] for name,x in bank.items()}


def part3(voice_root):
    """Recorded attacks and upward harmonic answers. Only failures step down."""
    switch = attack(clip("buffer", .09, .185, .84), 59, 11)
    button = attack(clip("camera", .07, .24, 1.37), 71, 16)
    stamp = attack(clip("paper", speed=1.09), 141, 32)
    rip = attack(clip("paper", speed=1.65), 134, 59)
    slide = attack(clip("paper", speed=.8), 230, 87)
    crate = attack(clip("walk", speed=.73), 158, 47)
    ball = attack(clip("shrine", 2, 2.48, .73), 117, 34)
    glass = mix((wood(D*2),1.25,0),(bell(A*2,150),.66,0),(bell(D*4,123),.45,9))

    def answer(impact, hz, high, delay=58):
        return mix((impact,1.3,0),(tone(hz,135),1,0),(bell(high,161),.67,delay),
                   (tone(high,126),.34,delay))

    def vibrato(hz):
        t = np.arange(48*245)[:,None]/RATE
        p = 2*np.pi*hz*t + 1.1*np.sin(2*np.pi*9*t)
        formant = (np.sin(p)+.57*np.sin(2*p)+.26*np.sin(3*p))*np.exp(-10*t)
        return mix((ball,1.4,0),(formant,.87,0),(bell(hz*2,145),.52,49))

    bank = {
        "cue_bongpang_paper": mix((stamp,1.5,0),(slide,.77,12),(wood(D*2),1.17,0),(tone(D/2,120),.6,0)),
        "cue_bongpang_latch": mix((switch,1.3,0),(wood(A),1,0),(button,.64,23),(tone(FS,98),.6,0)),
        "cue_bongpang_glass": mix((glass,1.2,0),(tone(D*2,185),.8,0),(bell(FS*2,193),.54,45)),
        # Each tray has its own attack. A filled order adds the lid or latch
        # to the same sound and resolves above the regular placement.
        "hit_bongpang_figure": answer(stamp,D,A,47),
        "hit_bongpang_phone": answer(button,FS,D*2,39),
        "hit_bongpang_bottle": answer(glass,A,FS*2,51),
        "hit_bongpang_carton": mix((answer(stamp,D,A,47),1,0),(rip,.66,64),(tone(D*2,169),.59,103)),
        "hit_bongpang_case": mix((answer(button,FS,D*2,39),1,0),(switch,.61,72),(tone(FS*2,159),.62,97)),
        "hit_bongpang_crate": mix((answer(glass,A,FS*2,51),1,0),(crate,.47,72),(tone(A*2,186),.64,116)),
        "cue_ch10_o": mix((wood(D),1,0),(tone(D,166),1,0))*[1,.58],
        "cue_ch10_x": mix((wood(A),1,0),(tone(A,166),1,0))*[.58,1],
        "cue_ch10_setup": answer(switch,D,FS,37)*[1,.66],
        "cue_ch10_open": answer(button,FS,B*2,41)*[.66,1],
        "hit_ch10_buzz_o": answer(button,D,A,69)*[1,.76],
        "hit_ch10_buzz_x": answer(button,FS,D*2,69)*[.76,1],
        "hit_ch10_install": answer(switch,FS,A*2,44),
        "hit_ch10_confirm": answer(button,A,FS*2,48),
        "hit_ch10_launch": mix((answer(switch,A,D*2),1,0),(bell(FS*2,213),.6,104),(bell(A*2,218),.52,154)),
        "cue_ch11_ball": mix((ball,1,0),(wood(B*2),.89,0),(tone(D/2,149),.67,0)),
        "cue_ch11_double": mix((ball,1.1,0),(tone(FS,114),.83,0),(wood(B*2),.52,34)),
        "cue_ch11_rise_1": answer(wood(D),D,E),
        "cue_ch11_rise_2": answer(wood(E),E,FS),
        "cue_ch11_rise_3": answer(wood(FS),FS,A),
        "hit_ch11_bounce": answer(ball,D/2,A,63),
        "hit_ch11_double": answer(ball,FS,D*2,39),
        "hit_ch11_me": vibrato(FS), "hit_ch11_e": vibrato(A), "hit_ch11_high": vibrato(D*2),
        "cue_signoff_paper": mix((slide,1,0),(wood(B),1,0),(tone(B,127),.69,0))*[.67,1],
        "cue_signoff_thanks": answer(rip,FS,B*2,71)*[1,.64],
        "cue_signoff_kiss": answer(ball,A,FS*2,81)*[1,.67],
        "cue_signoff_mic_click": mix((switch,1,0),(button,.61,21),(tone(D*2,65),.32,0)),
        "hit_signoff_stamp": mix((stamp,1.1,0),(wood(FS),1.3,0),(tone(D/2,143),.79,0),(bell(A,121),.6,35)),
        "hit_signoff_heart": answer(ball,B,D*2,63),
        "hit_signoff_offline": mix((answer(switch,FS,A),1,0),(bell(D*2,307),.61,103),(bell(A*2,326),.46,162))
    }
    # Tuned syllables only while no override or dry take exists.
    for key, impact, notes in [
        ("react_bongpang_complete",stamp,(D,A,D*2)), ("react_bongpang_college",button,(FS,A,D*2,FS*2)),
        ("react_ch10_giteuk",button,(A,D*2,FS*2)), ("cue_ch11_vibrato",ball,(FS,B*2))
    ]:
        layers = [(impact,1.15,0),(wood(notes[0]),1.2,0),(bell(notes[0],139),.64,0)]
        if not voices.resolve(key,voice_root):
            layers.extend((tone(hz,133),.77 if i==0 else .49,i*108) for i,hz in enumerate(notes))
        bank[key] = mix(*layers)
    for scene,hz in (("bongpang",D),("ch10",E),("ch11",FS),("signoff",A)):
        bank[f"hit_{scene}_miss"] = mix((stamp,1,0),(tone(hz,107),.75,0),(tone(hz*.8,87),.45,75))
        bank[f"hit_{scene}_whiff"] = mix((switch,1,0),(wood(hz*2),.66,0))
        if scene in ("ch10","signoff"):
            bank[f"hit_{scene}_wrong"] = mix((button,1.4,0),(tone(hz,94),.71,0),(wood(hz*.63),.7,69))
    return bank


def voice_mix(name, effect, root=AUDIO):
    """Mix the selected take with its existing tactile cue, keeping the cue deadline."""
    path = voices.resolve(name, root)
    if path is None:
        return None
    meta = voices.sidecar(path, name)
    speech = voices.process_voice(path, name, meta)
    # With the announcer installed, retain just the prompt's attack.
    if name == "cue_ch06_once_more":
        effect = fade(effect[:48*40].copy(), 192)
    layers = [(speech, 1, 0), (effect, .55, 0)]
    if name in ("cue_ch07_left", "cue_ch07_right"):
        speech *= [1,.68] if name.endswith("left") else [.68,1]
    if name in ("react_ch02_phrase_clear", "hit_ch06_complete", "hit_ch12_encore", "hit_ch07_mine_boom"):
        # A few dry, scattered claps and offset recorded audience voices.
        clap = attack(clip("camera", .11, .26, 1.34), 55, 14)
        for i in range(12 if name=="hit_ch12_encore" else 3):
            layers.append((clap*[1,.45] if i%2 else clap*[.45,1], .085, 26+i*59))
        if name in ("hit_ch06_complete", "hit_ch12_encore"):
            for i in range(6 if name=="hit_ch12_encore" else 2):
                voice = clip("kimong"+str(1+i%2), speed=1+i*.048, length=.34)
                layers.append((voice*[1,.48] if i%2 else voice*[.48,1], .066, 80+i*148))
    result = mix(*layers)[:int(meta["maxDurationMs"]*48)]
    result *= min(1,.73/np.max(abs(result)))
    result[-192:] *= np.linspace(1,0,192)[:,None]
    if voices.onset_frame(result)>240:
        raise ValueError(f"{name}: mixed speech onset beyond 5 ms")
    return result


def build_cues(out, voice_root=AUDIO, *, only=None):
    new_samples = part3(voice_root)
    if only is not None and only <= new_samples.keys():
        samples = new_samples
    else:
        samples = {**shrine(), **studio(), **broadcast(), **field_note(), **turret(), **remix(), **transitions(),
                   **part2(voice_root), **new_samples}
    if only is not None:
        samples = {key:pcm for key,pcm in samples.items() if key in only}
    if set(samples) != (set(CUES) if only is None else only):
        raise ValueError("Sound bank does not match game manifest")
    export_samples(out, samples, voice_root, new_samples.keys())


def export_samples(out, samples, voice_root=AUDIO, part3_names=()):
    out.mkdir(parents=True, exist_ok=True)
    hashes = set()
    for name, x in samples.items():
        # Soft saturation on transients, then match the first 160 ms of action.
        quiet = name.endswith("whiff") or name.startswith("anchor_")
        target = .040 if quiet else .082 if name.endswith(("hush", "retry")) else .145
        if name.startswith("cue_ch06_auto_"):
            target = .076
        elif name.startswith("cue_ch06_"):
            target = .129
        elif name == "hit_ch06_barely":
            target = .086
        elif name.startswith("trn_"):
            target = .115
        if "_ch06_" in name:
            x *= (1 + .52*np.exp(-np.arange(len(x))/144))[:, None]
        elif name in ("cue_ch02_hush", "hit_ch02_miss", "hit_ch02_whiff", "ui_practice_ok", "ui_practice_retry"):
            # Preserve the texture of the late paper swells, lead with their transient.
            x = mix((attack(x, 60, 12), 1.4, 0), (x, .62, 0))
        elif name in part3_names:
            x *= (1 + 1.12*np.exp(-np.arange(len(x))/161))[:,None]
            if name.startswith("cue_"):
                target = .115
        elif any(tag in name for tag in ("_ch01_", "_ch04_", "_ch07_")):
            x *= (1 + .85*np.exp(-np.arange(len(x))/154))[:, None]
            if name.startswith("cue_"):
                target = .122
        x = np.tanh(x * 1.65 / abs(x).max())
        rms = np.sqrt(np.mean(x[:7680] ** 2))
        x *= min(.73 / abs(x).max(), target / rms)
        if "_ch07_" in name:
            x *= .90  # Preserve true-peak headroom for stereo transients.
        path = out / (name + ".wav")
        spoken = voice_mix(name, x, voice_root)
        if spoken is not None:
            wav(path, spoken)
            hashes.add(digest(path))
            # Sustained speech peaks on a vowel. The onset is checked separately.
            continue
        wav(path, fade(x, 24))
        energy = np.convolve(np.mean(x**2, axis=1), np.ones(48), "valid")
        limit = 5 if "_ch06_" in name else 6
        if max(energy.argmax(), np.abs(x).max(axis=1).argmax()) > 48*limit:
            raise ValueError(f"{name}: attack exceeds {limit} ms")
        hashes.add(digest(path))
        spectrum = np.abs(np.fft.rfft(x, axis=0))**2
        hz = np.fft.rfftfreq(len(x), 1/RATE)
        presence = spectrum[(hz >= 800) & (hz <= 4000)].sum()/spectrum.sum()
        mono = abs(np.fft.rfft(x.mean(axis=1)))**2
        presence = min(presence, mono[(hz >= 800) & (hz <= 4000)].sum()/mono.sum())
        if not np.isfinite(presence) or presence < .08 or len(x) < 2400:
            raise ValueError(f"{name} failed presence/duration check: {presence:.1%}, {len(x)} frames")
    if len(hashes) != len(samples):
        raise ValueError("Duplicate samples across sound banks")
    print(f"Verified {len(hashes)} distinct 48 kHz cues, hits and reactions")
