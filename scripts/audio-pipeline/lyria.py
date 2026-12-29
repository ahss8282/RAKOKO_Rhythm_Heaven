"""Offline-only Gemini Interactions client. No SDK or key needed for other providers."""
import base64
import datetime as dt
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from common import AUDIO, BARS, NEW_GRIDS, RATE, ROOT, bar_frames, digest, save, track_bpm, track_frames

MODEL = "lyria-4"
PROMPT = ("Direct arrangement. Build around this original instrumental on its exact {seconds:.1f} second timeline. "
          "Preserve every downbeat, {bars} bars, strict {bpm} BPM, 4/4, no pickup or outro, {key}. "
          "Instrumental only. Keep 1-4 kHz clear for live game responses. ")
STUDIO = ("Straight four-on-the-floor upbeat studio marching pop, D major, strict 150 BPM, 24 bars. "
          "Punchy even quarter kicks, dry snare-clap on beats 2 and 4, steady on-beat walking bass. "
          "No syncopated bass, no offbeat muted guitar, no funk chops, no swing. Six four-bar cycles. "
          "Count each cycle from zero. Bright brass-synth stop-hits on pose 2 and completion 14. "
          "Cycles 3 and 6 leave beat 3 clear for a call and repeat the pose hit on beat 6. "
          "In bar 3 of every cycle (8-11), kick and bass only, sparse 1-4 kHz pocket for four footsteps. "
          "First four bars loop seamlessly. Instrumental only. No breaks, fades, vocals or sound effects.")
DIRECTION = {
    "bongpang": ("Playful, determined packing-bench pop. A parent saving up for tuition. "
                 "Six four-bar orders, with a crisp quarter kick, round plucked bass and soft offbeat keys. "
                 "Count from zero in each 16-beat order. Bars 1–8 pair boxed figures on beats 1–2, 5–6, "
                 "9–10 and 13–14, short muted guitar replies in the gaps. Bars 9–16 open into stereo "
                 "electric piano around two five-phone rows at 2–6 and 10–14. Bars 17–24 lift with warm "
                 "strings under three rows of bottles at 1–4, 6–9 and 11–14. Leave space on 14–15 "
                 "for the closing lid and cash notification. Resolve in D. No SFX, vocals or lyrics."),
    "ch10": ("Hyper-energetic royal-blue and gold TV quiz fanfare at {bpm} BPM! Bars 1–12 feature "
             "bouncing bass, clipped trumpet trios and sparkling xylophone. At bar 13 exactly "
             "({switch_sec:.1f} s) pass the xylophone motif to a blazing cheeky desktop chiptune "
             "pulse lead over triangle bass and crisp noise hats. Resolve in D. No error tones, SFX, vocals or lyrics."),
    "ch11": ("Glittering late-80s / early-90s synth-pop karaoke club. Elastic octave synth bass, "
             "snappy gated backbeat, wide chorus keys and glassy stereo arpeggios. Bars 1–8 breathe "
             "on beat three. Bars 9–16 bring tighter double offbeats. Bars 17–24 open into an "
             "exuberant high-register chorus with soaring analog pads. Give the first three beats "
             "of every response bar space for game taps. No vocals, lyrics, crowd or animal sounds."),
    "signoff": ("Warm late-night lo-fi city-pop broadcast. Soft brushed snare, rounded electric "
                "bass, intimate electric piano major sevenths and clean palm-muted guitar. "
                "Bars 9–16 answer with paired rim clicks. Bars 17–23 swell to a triumphant mint "
                "finale with luminous strings and warm ninths. Bar 24 pulls back to the faintest "
                "pulse until a soft D major chord on beat four. No tape drift, voices, vocals or lyrics."),
    "ch05": ("Cheeky retro TV interview funk. Tight electric slap bass, chicken-scratch guitar, "
             "punchy muted brass answers and a clipped disco kit. Count beats from zero: leave "
             "1–4 kHz open on beats 0–2 and 4–6 of every eight for polite donation speech. "
             "Dry fourth-beat horn punctuation, no voices or effects. First four bars loop cleanly."),
    "ch03": ("Breezy twilight city-pop weather bulletin, warm major-seventh electric piano, "
             "buoyant octave bass, crystalline news synth and glassy offbeats. Gradually move "
             "from afternoon sparkle to indigo pads. Little chromatic downward turns on Eastern "
             "drops, a bright train-like lift in the last eight bars. Loop the first four bars. No SFX."),
    "sebae": ("Festive Korean Lunar New Year fusion folk-pop. Elastic gayageum plucks with gentle "
              "bends, dry two-sided janggu skin and wood accents, rounded bass and airy flute answers. "
              "Keep quarter kicks even. Loopable opening four bars. Build from graceful pairs to "
              "group triples to a playful five-beat bow rush. Instrumental, no crowd or speech."),
    "remix-2": ("32-bar PART 2 live relay. Bars 1–4 RTS synth-funk with clavinet, 5–8 retro TV brass "
                "funk, 9–12 twilight city-pop piano, 13–16 festive Korean gayageum and janggu pop. "
                "Quick relay: 17–18 RTS, 19–20 brass, 21–24 city-pop, 25–28 Korean folk-pop. "
                "29–32 FEVER LIVE grand variety brass finale in D major. Leave the first three beats "
                "of brass bars open in 1–4 kHz for donations. Punchy quarters across cuts. No SFX or voices."),
    "remix-1": (
        "Live TV studio medley. Bars 1-4 D major brass countdown, 5-8 B minor plucked electro "
        "swing, 9-12 D major studio marching pop, 13-16 D major marimba and pizzicato. "
        "Relay in that same order: bars 17-18 brass, 19-20 plucked strings, 21-24 B minor marching pop, "
        "25-28 marimba. Bars 29-32 FEVER: full band and horns, decisive D major cadence. Keep "
        "a dry quarter pulse through every cut, no breaks, fades, voices or sound effects. Stereo 48 kHz."),
    "ch01": ("Bright energetic broadcast TV intro jingle pop-rock. Crisp dry snare, hi-hat anchor, "
             "electric rhythm guitar, perky brass stabs and buoyant octave bass. Leave beat four free "
             "for the tally light. In the second half make beat four of each odd bar a comedy pause."),
    "ch04": ("Playful breezy acoustic field-journal pop. Warm marimba and pizzicato strings, soft upright "
             "bass and a light bouncy woodblock and shaker pulse. Space on beat three of each bar for "
             "a rubber stamp, also beat four in even bars. Charming delicate dynamics, no swing."),
    "ch07": ("Driving arcade synth-funk workshop groove with punchy kick-snare drive, rubbery electric "
             "bass, tight clavinet chops and stereo synth pads. Leave space on beats three and four for "
             "metallic left and heavy right hits. In the last eight bars lighten alternate bars for replies."),
    "ch02": ("Oriental electro-swing with warm bass and koto accents. Keep a steady low pulse. "
             "Bars 17-24 (beats 64-96) use even eighth-note syncopation, no triplets. "
             "Leave clean call slots on 1 and the AND of 2, and answer slots on 3 and the AND of 4. "
             "Suppress straight beat four, no lead, snare or bright attack there. "
             "Leave response beats 5 through 7 of each two-bar onyx phrase free of leads."),
    "ch06": STUDIO,
    "m1-transition": ("Oriental Electro-Swing for four bars. Hard cut at 6.4s to the following studio section. " + STUDIO),
}


def api_key():
    value = os.environ.get("GEMINI_API_KEY", "").strip()
    local = ROOT / ".env.audio.local"
    if not value and local.is_file():
        for line in local.read_text(encoding="utf-8-sig").splitlines():
            name, _, v = line.partition("=")
            if name.strip() == "GEMINI_API_KEY":
                value = v.strip().strip("'\"")
    if not value:
        raise ValueError("Audio service credentials unavailable")
    return value


def generate(guide, track, api_version="v1beta"):
    if track == "final-remix":
        raise ValueError("FINAL REMIX is an offline edit. Use --medley-final.")
    key = "D Major" if track in NEW_GRIDS or track == "ch06" else "B minor / D major"
    bpm = track_bpm(track)
    prompt = PROMPT.format(seconds=track_frames(track)/RATE, bpm=bpm, bars=BARS[track], key=key)
    prompt += DIRECTION[track].format(bpm=bpm, switch_sec=12*bar_frames(track)/RATE)
    if track in NEW_GRIDS:
        prompt += (" Stereo 48 kHz. First four bars loop seamlessly. Start on beat one, keep the "
                   "pulse audible to the exact end. No fade, vocals, SFX, key or tempo changes.")
    body = {"model": MODEL, "input": [
        {"type": "text", "text": prompt},
        {"type": "audio", "mime_type": "audio/wav", "data": base64.b64encode(guide.read_bytes()).decode()}
    ], "response_format": {"type": "audio", "mime_type": "audio/wav"}}
    req = Request(f"https://generativelanguage.googleapis.com/{api_version}/interactions",
                  data=json.dumps(body).encode(), headers={
                      "x-goog-api-key": api_key(), "Content-Type": "application/json",
                      "Api-Revision": "2026-05-20"})
    try:
        with urlopen(req, timeout=300) as response:
            reply = json.load(response)
    except HTTPError as err:
        raise ValueError(f"Gemini Interactions failed (HTTP {err.code}). Check access, guide and quota.") from None
    chunks = [part for step in reply.get("steps", []) if step.get("type") == "model_output"
              for part in step.get("content", []) if part.get("type") == "audio" and part.get("data")]
    if len(chunks) != 1:
        raise ValueError("Expected one inline WAV in Gemini model output.")
    data = base64.b64decode(chunks[0]["data"], validate=True)
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ValueError("Gemini did not return a WAV.")
    now = dt.datetime.now(dt.timezone.utc)
    folder = AUDIO / "raw_secrets" / track / now.strftime("%Y%m%dT%H%M%S%fZ")
    folder.mkdir(parents=True)
    raw = folder / "raw.wav"
    raw.write_bytes(data)
    receipt = dict(provider="lyria4", model=MODEL, timestamp=now.isoformat(), approved=False,
                   track=track, prompt=prompt, guide_sha256=digest(guide), raw_sha256=digest(raw),
                   interaction_id=reply.get("id"))
    save(folder / "audio_provenance.json", receipt)
    print("Saved unapproved take:", folder.relative_to(ROOT))
    return raw, receipt
