# NPC voice overrides

Record a single clean, dry Korean line you have permission to publish. Use an original NPC performance. The speech generator accepts text only. It never uploads recordings.

1. Pick any internal cue ID from [the sound banks](../../src/engine/banks.json). The turret still uses `ch07` and calibration uses `ch06`.
2. Put a WAV such as `cue_ch07_left.wav` here. Mono and stereo are accepted. Leave a little silence before the word. Avoid noise, music and clipping.
3. Optionally put `cue_ch07_left.json` beside it.

```json
{"onsetMs": 32, "pitchSemitones": 0, "gainDb": -1.5, "maxDurationMs": 300}
```

`onsetMs` discards leading milliseconds before automatic silence removal. It can remove a false start. Pitch changes speed and pitch together (−12 to +12 semitones). Gain is applied after active RMS matching (−24 to +12 dB, peak limited). The duration cap may shorten a take down to 55 ms. The per-cue safety ceiling always wins. Most calls allow 320 ms. The limits for `hit_ch02_perfect_2` and `react_ch04_pass` are 175 ms and 285 ms respectively. Record short lines to keep compression natural. Puck cues marked as a choir receive three pitch layers automatically.

4. From the project root run `powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; python scripts/audio-pipeline/build.py --sfx-only"`. Reload the game to hear the result.

Each rebuild checks for an override WAV first. Only the calls and cheers in [the voice manifest](../../scripts/audio-pipeline/voices.py) can use a cached WAV under `audio/voice-defaults/`. CH.06 uses `cue_ch05_slip_1` for “초면인데 뿌뿌 주세요!” (740 ms). The CH.07 phrase cheer `react_ch03_blue` uses “올 블루!” (360 ms, Puck choir). Only the selected WAV's own sidecar applies. Remove the override and rebuild to restore its fallback. Bad clips stop the build before publication.

PART 3 adds four short NPC lines. The offline previews use synthesized cues until a recording is available. For CH.09, run `python scripts/audio-pipeline/build.py --tts --tracks bongpang` to request just the two new takes. They play on successful closures of orders one and six. Both are solo voices. The old loading and payday recordings can stay in the cache. The new bank ignores them.

| Cue | Line | Maximum length |
| --- | --- | --- |
| `react_bongpang_complete` | 포장 완료! | 490 ms |
| `react_bongpang_college` | 대학 가자! | 580 ms |
| `react_ch10_giteuk` | 기특해! (Puck choir) | 520 ms |
| `cue_ch11_vibrato` | 고음! | 310 ms |

CH.12 reuses `hit_ch12_stamp` (“반려!”) on beats 30 and 59. The other stamps use rubber-stamp foley.

The optional live command `powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; python scripts/audio-pipeline/build.py --tts"` caches missing default takes and rebuilds the cues. Move a cached WAV out first to regenerate that line. The build publishes the mixed cues in `public/audio/cues/` and concatenates them in `public/audio/sfx.wav` with offsets in `sfx-manifest.json`. Keep original takes and sidecars private.
