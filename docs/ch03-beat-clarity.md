# CH.03 · 분명히 N포즈입니다 · walking beat audit

The standalone `ch06` masters retain the 150.000 BPM grid. Beats are zero-based. The 12 steps in the original 48-beat comparison are 8–11, 24–27 and 40–43. The patch also covers 56–59 and the native 16-beat practice loop.

## What changed

[The offline edit](../scripts/audio-pipeline/polish_ch06.py) reads the original PCM from `.work/m7-ch06-archive/`. It applies a stereo-linked, zero-phase high shelf at 1.5 kHz on local beats 5–11 of each 16-beat cycle. The cut is −3.0 dB at +200 ms, with a flat center from +150 to +250 ms and raised-cosine transitions. The small loudness correction peaks on the shoulders at +0.34 dB for main and +0.18 dB for practice. The WAVs are sample-identical to the originals within ±55 ms of each beat and everywhere outside those seven beats. The Vorbis export uses a −0.03 dB encoding trim.

[The cue bank](../scripts/audio-pipeline/effects.py) keeps the three ascending 494, 587 and 740 Hz calibration tones on beats 0–2, with shorter glass partials above each. The first two recur on 12–13. The actual count-in at 5–7 repeats `cue_ch06_step_count`, now a 116 ms, 880 Hz glass ping. At 8–11, `hit_ch06_step_l/r` alternate recorded sneaker contact, wood, a low decaying floor resonance and a short click. The C pattern uses `hit_ch06_curtain_l/r` with a damped body and a dry contact. All eight effects start in the first 1 ms window. The standard steps now peak at 124 and 138 Hz. Their share of energy below 400 Hz increased from 14–15% to 79%. The count-in fell from 38.56% to 0.03%.

## Listening and measurements

The local comparison file `test-results/ch03-walk-before-after.wav` plays beats 16–27 through the production Web Audio mixer. The original starts at 0.0 s and the patch at 5.2 s. Both use the same mixer levels, Vorbis playback and perfect tap schedule. Device latency and player error rates require a separate playtest.

Positive values below favor the beat over the +200 ms accent. Onset balance is 20 log₁₀ of the ratio of the [studio audit](../scripts/ch03-sync-audit.py) 2–14 kHz spectral flux peaks. This detector compresses magnitudes with an exponent of 0.68. Energy balance is 10 log₁₀ of the ratio of stereo 2–14 kHz energy in 12 ms Hann windows starting on the beat and at +200 ms. Each average is the mean of the individual beat ratios in dB.

| Beats | Main WAV onset, dB | Main WAV energy, dB | Game mix onset, dB |
| --- | ---: | ---: | ---: |
| 12-step mean | +0.37 → +2.41 | +3.25 → +6.25 | −0.88 → +4.22 |
| 25 | −0.05 → +1.99 | +2.22 → +5.22 | −2.12 → +5.05 |
| 26 | −0.46 → +1.58 | +4.20 → +7.20 | −0.16 → +2.99 |
| 27 | −0.02 → +2.02 | −1.29 → +1.71 | −3.25 → +4.51 |

- In the WAV, stronger offbeat onsets fell from 6/12 to 0/12. Practice repeated three times also went from 6/12 to 0/12, with mean energy balance increasing from +3.41 to +6.41 dB. The decoded OGG went from 5/12 to 0/12.
- A separate check of the full 100 ms cut in each channel measured −3.00 dB in the 2–14 kHz band across all 28 main and 7 practice windows. The 30–180 Hz band changed by less than 0.001 dB in every window.
- The WAV grid correlation stayed at +2 ms. Combined peaks averaged +3.50 ms in the first 48 beats, +3.67 ms over all 64 and +4.25 ms on the audited steps. The 12 percussive peaks are 1–3 ms after the grid. Low-frequency attacks still put individual combined peaks at +8 or +9 ms on beats 10, 24, 26 and 42. All 63 interior WAV and OGG correlation checks returned zero sample offset.
- Across all **16 game-mix steps**, stronger offbeats fell from 10 to 0. Combined onset offsets ranged from −15 to +15 ms before and −3 to −2 ms after. The mean onset balance rose from −0.99 to +4.26 dB.

| Decoded 48 kHz stereo master | Frames | LUFS-I before → after | dBTP before → after |
| --- | ---: | ---: | ---: |
| `main.wav` | 1,228,800 | −16.01 → −16.00 | −2.26 → −2.26 |
| `main.ogg` | 1,228,800 | −15.98 → −16.00 | −2.29 → −2.29 |
| `practice.wav` | 307,200 | −16.00 → −16.00 | −2.26 → −2.26 |

These are FFmpeg loudnorm input measurements. The [manifest](../public/audio/ch06/manifest.json) uses the pipeline’s one-decimal EBU R128 measurements. The game mix measured −13.58 LUFS-I and −2.84 dBTP. All 16 mixes passed, ranging from −14.37 to −13.50 LUFS-I with a highest true peak of −1.44 dBTP.

## Provenance and rebuild

The production build passed. Vitest passed 292 tests in 14 files, Python passed 49 tests and the mix audit passed 16/16. The FINAL stream matched all 8,601,600 stereo frames across 13 handoffs. All 166 packed effects matched their individual PCM files. The build and tests used zero paid API calls.

The archive contains the six original files. The [receipt](../public/audio/ch06/audio_provenance.json) preserves the generation data and adds the parent digest and processing parameters. FINAL and the QA transition retain the original audio. To reproduce FINAL, [the guide builder](../scripts/audio-pipeline/guide.py) reads the verified original PCM starting at frame 307,200 of `m1-transition/main.wav`. The rebuilt FINAL guide matches its existing SHA-256, `70e85ae78e96b9165420c285991102175c810100e279293e1b7f3d17ab843590`.

Only the explicit `ch06` locks in the M2.5, M3.5, M5 and M6 hash fixtures and audio pipeline tests were refreshed. The original main hash remains pinned as the parent. The verification compared all 101 files in the 15 other track directories, including 42 master exports and 14 FINAL chunks, and all 40 cached voice WAVs. Every digest matched. The 166-entry SFX bank uses the same cue IDs and only eight individual WAVs changed. Other stages that reuse those cues hear the new effects.

| File | SHA-256 |
| --- | --- |
| Original `main.wav` | `e32af158644d6a073bc136356eb8a4bd02e622b87b8909131ceec3ab32bb5c92` |
| Patched `main.wav` | `a0c6b489a6fcabdf9e12375972bc6132631a3d88867f864ecb5b2f79af4442a9` |
| Patched `main.ogg` | `d5124fa0cddf9be06499b5be2974abdbab85543573fb1fb4745dadd14e48eb20` |
| Patched `practice.wav` | `6f730955bd89f0b19eaa311c9864fbd7cbcd4203763042f4d508bc54cc4ad286` |
| Repacked `sfx.wav` | `c74d863ed6186e4802baeae05815dc9f7533fdd35406da36b7521c1687057de1` |
| Unchanged `ch06_patterns.json` | `b894f6efbfaa0bfb1f6a36ec6b3975b7503c8feb84c720de46c61fab0e6d4f8f` |

Use the original archive and the installed voice cache for an offline rebuild from the game root. The two audio commands publish only the standalone edit and scoped effects.

```powershell
python scripts/audio-pipeline/polish_ch06.py
python scripts/audio-pipeline/build.py --sfx-only --tracks ch06
npm.cmd run build
npx.cmd vitest run
python -m unittest discover -s tests
node scripts/mix-audit.mjs
```
