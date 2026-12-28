# 라코코의 무사고 리듬방송

The Hub has 15 tracks. Each PART starts with four channels open. Clear all four to unlock that part’s remix, including FINAL REMIX for PART 3. Settings → 방송용 전체 해금 defaults to off. Turn it on to open all three remixes immediately. Each remix starts after a four-beat count-in. Append `?track=m1-transition` or `?dev=1` to reveal the internal transition QA button. All tracks run locally at 150 BPM with the supplied 48 kHz audio. No cloud key is needed for play, fixture builds or tests.

## Static release v1.0.1

Use Node 24 and npm from the project root. A clean checkout includes the packed artwork, compressed tracks, cues, practice loops and 14 FINAL REMIX chunks.

~~~sh
npm ci
npm run build:deploy
npm run preview
~~~

Publish only `dist/`. The default base `./` works at the site root and under a project directory. To pin the build to a particular path, set `VITE_BASE` to a value such as `/rakoko-test/` before building.

- **GitHub Pages** — Select GitHub Actions as the Pages source. The [Pages workflow](.github/workflows/deploy-pages.yml) builds and deploys on pushes to `main` or manual dispatch.
- **Cloudflare Pages** — Use `npm run build:deploy` and the output directory `dist`.
- **Local verification** — After building, run `node scripts/check-deploy.mjs /rakoko-test/ chrome` with Chrome installed. Append `--aac` to exercise the AAC fallback. Other supported test targets are `msedge`, `firefox` and `webkit` with Web Audio support. Run `node scripts/audit-release.mjs` to check file sizes and secrets. Before Git initialization, the audit uses ripgrep (`rg`) to apply `.gitignore`.

The full media pipeline and regression suites use local source art, voice caches and WAV masters excluded from Git. Keep those in the original workspace. After replacing a master, remove its generated `main.m4a` and run `npm run build:deploy` there to regenerate the AAC file with FFmpeg. Commit the updated compressed files. The ordinary `npm run build` keeps the full local exports in `dist/`.

## Launch on this PC

Run these commands from the project root in PowerShell. Each command loads the bundled Node and Python and uses project-local npm.

~~~powershell
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; npm.cmd ci"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; npm.cmd run dev -- --host 127.0.0.1 --port 4179 --strictPort"
~~~

Open the URL printed by Vite. Other machines can use Node 24, npm, Python 3.10+, Pillow, NumPy and FFmpeg with libvorbis, loudnorm, ebur128 and Rubber Band.

## Play

Use Space, A, J, Z or a canvas tap on one-button channels. CH.04 through CH.07, CH.10 and CH.12 show `A / ←` for left and `D / J / →` for right. Z also works on the left, K and L on the right. You can also tap the matching half of the canvas. A wrong-side hit or opposite presses within 20 ms cost one Miss. An opposite tap 25 ms after a hit is a harmless Whiff. Space briefly highlights both key guides. Hold H, the right mouse button on the stage, or 시범 보기 to see a demonstration during practice. Release to take over at the next phrase. Enter or Tab skips practice. Esc returns to the hub. Choose 노말 or 어려움 before entering a channel. Both use the same playback speed.

Practice shows four beats, with `&` for a half-beat and a preview for taps across the bar line. Listen on ♪, wait on · and stay silent on 쉿!. Each ring closes over its keycap in 800 ms. During the demo a dry click marks each automatic tap. On your turn the keycaps respond to your own presses. Main play removes this guide and the click. The separate accessibility rail (박자 보조 바) remains optional and defaults to off.

| Channel | Duration | Input |
| --- | --- | --- |
| CH.01 아직 나오시면 안 됩니다! | 16 bars, 25.6 s | Count 3, 2, 1, then pop out. After 아직! skip the next beat. |
| CH.02 폐기된 주문입니다 | 32 bars, 51.2 s | Copy the shrine calls. Tap when the ring closes over a peeking Kimong. |
| CH.03 분명히 N포즈입니다 | 24 bars, 38.4 s | 36 taps. Walk four beats on A. From cycle two, tap after each pair of bells to pose or finish. “한 번 더!” cues a second pose. |
| CH.04 키몽이 생태조사 | 24 bars, 38.4 s | Listen for two cues. For 10대 tap left once (미자키몽!). For 20대 or 30대 tap right once (성인키몽!). For 비공개 tap right on two consecutive beats (익명 보호!!). |
| REMIX 1 · 1부 종합 | 32 bars, 51.2 s | 39 taps. Relay CH.01–04 twice and return to CH.01 for FEVER. |
| CH.05 터렛 두 개 남았어요! | 24 bars, 38.4 s | 40 taps. Both turrets start at 100% after the base burns down. Trigger buried mines with one tap, two taps on the same side, then four alternating taps. Survive at 31:23 with rank B or higher. |
| CH.06 저 오늘 처음 왔어요 | 24 bars, 38.4 s | Tap left on four for a greeting. When the viewer asks “식사는 하셨나요?” tap left on four and one to dodge the sunshine. Answer 뿌뿌 or 엠포즈 with a right tap on four. |
| CH.07 곤방요루! 서부 막차 | 24 bars, 38.4 s | Check each zodiac card. On three, tap left for 서부 or right for 동부. After the whistle and “용띠는?” or “호랑이띠는?” tap left on four and one to climb from 7th to 6th and hear 서부 탑승! |
| CH.08 세배는 한 번만! | 24 bars, 38.4 s | Bow and rise, then tap in groups of three and five. Rakoko stays kneeling within each group and stands between groups. A perfect run greets 120 recipients in 40 taps. |
| REMIX 2 · 2부 종합 | 32 bars, 51.2 s | 42 taps. Relay CH.05–08 twice, then catch the masked regulars on CH.06 during FEVER LIVE. |
| CH.09 봉팡! 애들 대학 보내야 돼요 | 24 bars, 38.4 s | 60 taps. Use A, Space or a click for each item. After a paper rustle tap twice, after two latch clicks tap five times, and after a glass clink tap four times. |
| CH.10 도전! 기특벨 | 24 bars, 38.4 s | 34 taps. O is left, X is right. Read OX, XO, OO and XX from left to right on beats three and four. From bar 13, 설치 is A and 확인 is D. Each launcher cycle goes A→D, D→A, A→D. |
| CH.11 통통! 짐볼 노래방 | 24 bars, 38.4 s | 40 taps. Copy 통 · 통 · 쉬고 · 통 twice per cycle, follow the pairs, then tap three times for 메–에–에! |
| CH.12 잠깐! 방종 민원입니다 | 24 bars, 38.4 s | 32 taps. Reject overtime on the right. Accept thank-you notes and the farewell delegation on the left. After the blackout and mic click, tap right on beat 95. |
| FINAL REMIX · 최종 종합 | 112 bars, 179.2 s | 159 keydown taps and three guarded rests. Follow the channel controls. After the red mic click, tap D, J or → on the next beat. |
| Internal QA CH.02 → CH.03 | 28 bars, 44.8 s | Three pairs of shrine taps, one cut bar, then all 36 studio taps. |

Displayed CH.03, CH.05, CH.06 and CH.07 use the stable IDs `ch06`, `ch07`, `ch05` and `ch03`. CH.08–12 use `sebae`, `bongpang`, `ch10`, `ch11` and `signoff`. These IDs name the audio, charts and saved records. FINAL REMIX uses these same channels in display order, then returns to the opening band for FEVER LIVE and CH.12 for the finale.

| Difficulty | Perfect | Good | Good credit | Rank B / clear |
| --- | --- | --- | --- | --- |
| 노말 | ±75 ms | ±145 ms | 65% | 75% |
| 어려움 | ±28 ms | ±55 ms | 50% | 85% |

- CH.04 and CH.05 both play A, A, B, B, C, C. CH.04 has 10 미자, 8 성인 and 6 익명 responses. Each privacy tap covers one line. The 성인 비율 chart counts each judged response once, including misses. A two-tap response enters the chart on its second judgment. The final share is 8 of 24, rounded to 33%.
- CH.05 keeps the last battle result visible for 1.8 seconds after the audio ends. Rank B or higher wins the battle. On 노말, landing beat 95 with at most 10 misses also triggers the victory scene. The score and saved rank still use weighted accuracy.
- Each channel has a stream title and simulated live chat. The sidebar starts with twelve messages in the Hub and five during play. It retains up to 32. Hover or focus a card to preview a line. Use the smile button for the ten-emote picker. 플레이 중 방해 채팅 defaults to on, with full brightness and one update per second during play. Turn it off to dim the sidebar and slow updates to one every 3.2 seconds. The encore accelerates chat for the curtain call. Hidden tabs stop both sidebar timers and refresh on return.
- FINAL REMIX switches channels every eight bars (32 beats). FEVER LIVE begins at beat 384. The suited petitioners arrive at 416. Accept a farewell kiss with A or ← and reject extensions with D, J or →. The screen goes dark at 432. The mic clicks at 435. Reject the restart at 436 to earn the 무사고 1일 차 달성! sendoff. The saved streak still follows the run’s weighted accuracy.
- Clear all 15 playable tracks for 👑 ALL CLEAR. The optional 60 FPS 절전 모드 setting persists under `rakoko.fps60` and limits only canvas draws. Judgement uses event timestamps. The mixer keeps two ordinary banks or one medley cue bank, plus shared UI and sounds in use. FINAL streams the current and next eight bars and releases completed audio and stage art at each cut.
- The stage and sidebar follow the same audio-clock chapter cuts. For a new medley, set the chart's `chapterOrder` to its opening chapter followed by one destination for each beat in `cuts`. The original CH.02 → CH.03 transition also works with older replay logs.
- Each step starts with one listening pass. CH.02 requires two consecutive clears per step. All other channels require one. CH.01 and CH.04 through CH.12 share their exact 16-beat lesson grids with the main and the guide arranger. Demo assist preserves completed clears. Three consecutive failures highlight the assist control. A four-beat count-in leads to main play. Skip and retry start main directly.
- CH.02 teaches a pair, three bells with a hush and three taps, and an eighth-note delay. Tapping the rest breaks the phrase. The delayed pair is 600 ms apart and practice requires at least 480 ms between taps. A missed tap brings a glare, and a broken streak of eight or more sends singers running.
- CH.03 teaches A, B and C once each. The show runs A, B, C, B, B, C. Count each 16-beat cycle from zero. A plays both snaps automatically and asks for four steps on 8–11. B adds a pose on 2 and completion on 14. C calls “한 번 더!” on 3, adds a second pose on 6 and calls “걷기!” on 7. Only the fifth cycle hides the walk behind the Warudo curtain. Both remixes keep the double pose visible. The QA transition preserves a ±120 ms guard around the cut at beat 16.
- Empty taps produce a quiet Whiff and never change the score. Perfect gets full credit and Miss gets zero. S starts at 98%, A at 90% and B at the selected clear threshold. A clear adds a day and C resets the counter. Practice, abandoned play and the QA cut leave records unchanged.
- The Hub shows your selected level's best rank. A star marks a Hard clear. Earlier single-record saves seed Normal and preserve aggregate stats. Stored broadcast maps to Normal. Expert and veteran map to Hard. Records and days use `rakoko_rhythm_save_v1` in local storage, with an in-memory fallback when unavailable. Older saves keep their records and drop obsolete cosmetic settings on the next save. The masked reporters and the veteran reveal are part of every CH.06 interview.
- Open SYNC to adjust the offset directly, or press 측정 시작 for four preparation beats at 120 BPM. Tap eight times within ±150 ms across the next twenty slots. The estimate averages the middle six. Positive offsets compensate late input. Fine adjustment spans −150 to +150 ms in 5 ms steps.
- The result download records the chart, corrected input timestamps, difficulty, offset, verdicts and score. Feed the parsed JSON to `Judgement.replay(log)`.

## CH.09 source and adaptation

The reference is [소리나는 장난감 오구라 함마 [봉누도2 Ep.3] on 라코코랑 놀아요](https://www.youtube.com/watch?v=R9XugsPQDQU&t=107s). The following observations come from the video frames and YouTube’s Korean auto-captions.

| Time | What appears in the video |
| --- | --- |
| [01:47–01:48](https://www.youtube.com/watch?v=R9XugsPQDQU&t=107s) | A white worktop, left-hand stock, pale target silhouettes, yellow bins, printer and a three-product BOX STATION screen. The cursor moves a brown bottle into the front left of a 4 × 3 tray. The task reads 피스와서 맥주 포장 (0/12) and the countdown shows 30:00. |
| [01:49–01:58](https://www.youtube.com/watch?v=R9XugsPQDQU&t=109s) | Blue and pink boxed figures fill two rows of four. 임포텐트 레이지 포장 reaches 8/8, the task is checked off at 1/1 and the carton flaps fold over. A donation teases the sudden diligence. The game shows 현금 ×15750 separately from stream donations. |
| [02:00–02:09](https://www.youtube.com/watch?v=R9XugsPQDQU&t=120s) | The cursor moves phone packages into a white handled case, filling the front row first. The 휴대폰 포장 checkbox turns on at 10/10. |
| [02:10–02:37](https://www.youtube.com/watch?v=R9XugsPQDQU&t=130s) | At station 12 a closed carton gives way to a cash notification, 패키징 작업, then another order. Rakoko jokes about paying for two children’s education, including university and art school in Germany. The captions include “저 애들 대학 보내야 돼요.” Chat laughs and asks “미대를?” A visitor asks to take a photo. |
| [02:38–02:50](https://www.youtube.com/watch?v=R9XugsPQDQU&t=158s) | The next-day BBS article features a photo of 오구라함마 packing bottles and casts her as a mother working for two children. Rakoko reacts with surprise. [At 03:27](https://www.youtube.com/watch?v=R9XugsPQDQU&t=207s) she returns to a packing bench and fills figure slots again. |

The edited footage shows pointer movement but leaves the exact mouse button, activation key, timeout penalty and pay formula unconfirmed. CH.09 turns each placement into one fresh tap and each order into 16 beats (6.4 seconds). The six orders are two figure cartons, two phone cases and two bottle trays. Each figure row takes two pairs of taps. Phone and bottle taps follow complete rows. A missed slot stays empty until the next order. Only a full tray closes and displays the observed cash notification. The game scores accuracy independently. The Kimong figure art, cue rhythms, simulated comments and shortened news card are original adaptations.

### 오구라함마 at the packing bench

At [01:47](https://youtu.be/R9XugsPQDQU?t=107) the dark-haired figure in the corner is Rakoko’s stream overlay. The [station 12 view at 02:35](https://youtu.be/R9XugsPQDQU?t=155), [BBS photo at 02:45](https://youtu.be/R9XugsPQDQU?t=165) and [warehouse view at 02:51–02:54](https://youtu.be/R9XugsPQDQU?t=171) show the named avatar. Her blonde hair is gathered into a low bun at the nape. She wears twin stars-and-stripes antennae, drop earrings, a red choker, a red-speckled white ringer tee with purple trim, black studded wristbands and a small pale pink backpack with cartoon eyes. The [Episode 1 thumbnail](https://i.ytimg.com/vi/aAZKPI1fAjo/maxresdefault.jpg) shows the side part, dark eyeliner and silver choker buckle from the front. The footage leaves her hair length when loose and exact eye color uncertain.

The five poses described in the local `assets-src/hamma/README.md` translate the diligent packing and surprise at the news article into game reactions. Brown irises, star-shaped earrings, the wink and the parcel gesture are illustration choices. The chibi sheet has its own [art source and generation prompt](docs/hamma-art.md). The browser loads `hamma.webp` and `hamma.json` with `bongpang` and releases them on a track switch.

## Audio builds

### CH.03 studio

Run `python scripts/audio-pipeline/build.py --effects` for the offline effects bank. The preview cue lasts 301 ms. The studio preview command `python scripts/audio-pipeline/build.py --provider synthetic --tracks ch06` replaces the installed CH.03 music, so back up `public/audio/ch06` first.

For the live update, run the following from the project root. The first two Python commands use the paid providers. The TTS command skips existing takes. Check the CH.03 receipt for `"provider": "lyria4"` before rebuilding the two local edits. FINAL takes bars 5–12 directly from the installed studio WAV.

~~~powershell
. .\scripts\env.ps1
python scripts/audio-pipeline/build.py --tts --tracks ch06
python scripts/audio-pipeline/build.py --provider lyria4 --tracks ch06
python scripts/ch03-sync-audit.py
python scripts/audio-pipeline/build.py --splice-transition
python scripts/audio-pipeline/build.py --medley-final
~~~

### FINAL REMIX

Run `python scripts/audio-pipeline/build.py --medley-final` offline from the project root. It verifies the twelve installed 48 kHz stereo WAVs against their manifests and Lyria 4 receipts. It archives a previous 60-bar release in `.work/m6-final-archive/` and publishes only `public/audio/final-remix/`. The live provider skips FINAL on bulk builds. After changing a source, rerun the offline edit before building the game.

Each `firstBar` in [the grid](src/stages/final_patterns.json) is one-based. The 30 ms equal-power pickup leads into each downbeat without moving it. CH.01 supplies FEVER, the transition accents and the last three bars over the CH.12 resolution. [The edit list](public/audio/final-remix/audio_provenance.json) records source frames and SHA-256 digests. Both masters have digital silence from 172.8 to 174.4 seconds. The CRT switch and mic click play separately.

The client schedules the manifest’s 14 lossless WAV chunks by absolute sample offset. Each contains 614,400 frames. Two decoded stereo Float32 buffers use 9.8304 MB. The local production workspace retains both full masters for export. `node scripts/mix-audit.mjs` compares the scheduled dry stream against the complete WAV sample by sample before measuring the 16 full mixes.

### M6 Wave 1

Use `python scripts/audio-pipeline/build.py --sfx-only` for the offline bank. The new cues use deterministic previews until their dry takes are available. Neon can request the missing takes with the following paid command from the project root after loading `scripts/env.ps1`.

~~~powershell
python scripts/audio-pipeline/build.py --tts --tracks ch05 ch03
~~~

With the original 20 cached recordings in place, this adds four CH.06 takes and fourteen CH.07 takes. The new greeting uses `cue_ch05_dono_2_v2`. Keep the older recordings in the cache. Both standalone channels and REMIX 2 share the same sounds. The scoped publish reindexes the other channels from their installed WAVs. Run `npm.cmd run build` and `node scripts/mix-audit.mjs` after replacing previews with live takes.

### CH.09

These commands target CH.09. The first refreshes its individual sounds and rebuilds `public/audio/sfx.wav` and `sfx-manifest.json` with the installed PCM for every other track. Omit `--tracks bongpang` from `--sfx-only` to rebuild the entire bank. The second publishes the offline guide and four-bar practice loop. The preview guard refuses to replace a live master.

The last two commands require a configured local key and can incur provider charges. The TTS build reuses cached takes and generates only the missing CH.09 reactions for the first and last orders. See [NPC voice overrides](audio/voice-overrides/README.md) for the new IDs. The Lyria command submits the CH.09 guide and its arrangement instructions. Rebuild the client and repeat the mix audit after switching to live audio.

~~~powershell
. .\scripts\env.ps1
python scripts/audio-pipeline/build.py --sfx-only --tracks bongpang
python scripts/audio-pipeline/build.py --provider guide --publish-preview --tracks bongpang
python scripts/audio-pipeline/build.py --tts --tracks bongpang
python scripts/audio-pipeline/build.py --provider lyria4 --tracks bongpang
~~~

The legacy guides use the local recordings listed in `audio/fixture/README.md`. CH.01, CH.04 and CH.05 use original D major guide arrangements with timing from their respective `src/stages/chNN_patterns.json` files. REMIX 1 follows `src/stages/remix1_patterns.json`. Each set remix uses only its four channel banks. The PART 2 guide follows the cuts in `src/stages/remix2_patterns.json` and changes from synth funk to variety brass, city pop and plucked Korean folk pop.

The analyzer measures a single pulse and Rubber Band corrects steady drift within ±2.5%. Each decoded WAV and OGG must meet its exact duration, −16 ±1 LUFS-I and a −1.5 dBTP ceiling. A four-bar practice loop contains 307,200 stereo frames. Quality checks leave the review flag unchanged. Private takes stay in the ignored audio workspace. See the local `audio/approved/README.md` for the separate cached release workflow.

## Art and timing

Run `python scripts/pack-assets.py` after changing the artwork in `assets-src/m8/`. It builds the atlases with 4 px gutters, backgrounds and Hub covers. CH.01 and CH.04 use 3× supersampling with 1280 × 720 JPEG output when no artist override is present. The shared expression sheet includes the interview mask and the cheering spotters. Vite checks the legacy and Wave 2/3 overrides on startup. PNG takes precedence over JPG and JPEG. Emote replacements (see the local `assets-src/emotes/README.md`) accept PNG, GIF and WebP and pack to 112 × 112 transparent PNGs.

| File stem under assets-src | Contents |
| --- | --- |
| kimong_m15_reactions | Cyan #00CCFF sheet in row order, glare, splat, barely and peek |
| rakoko_m1_poses | Green #00FF66 or transparent. The supplied JPEG uses idle, onyx, N-pose and celebration. Supplementary poses provide cast and shy. |
| m8/commander_sheet.jpg | Three CH.05 portraits in focus, alert and victory order. The split follows the gap between the ponytail and raised hand. |
| m8/ch06_npose_sheet.jpg | Sleeveless N-poses for CH.03 at beat 2 and the second call at beat 6 in C. |
| m8/ch02_lower_jacket.jpg | Jacket-on hand-lowering pose for the CH.02 cut at beat 60 in FINAL. |
| rakoko_headset | Transparent, green #00FF66 or cyan #00CCFF. Three equal cells left to right, focus, alert, victory. A vertical strip or first three cells of a square 2 × 2 sheet also work. |
| kimong_scv | Legacy 2 × 2 override. The fourth cell supplies the Spider Mine. The spotters use the shared Kimong sprites. |
| bg_ch01_onair | 16:9 broadcast booth with empty tally lamp |
| bg_ch02_occult | 16:9 cream shrine |
| bg_ch04_fieldnote | 16:9 white spreadsheet with the top toolbar, four active rows and a judge panel |
| bg_ch06_mocap | 16:9 studio |
| bg_ch07_turret | 16:9 original console backdrop |
| bg_ch07_field | 16:9 destroyed base and impact site |

The local studio artwork table in `assets-src/backgrounds/README.md` lists all PART 2 and PART 3 background and card filenames. Drop PNG, JPG, JPEG or WebP replacements into `assets-src/backgrounds/`. The default PART 3 backgrounds and covers use 4× supersampling for the set art, with 1280 × 720 and 800 × 520 WebP output respectively. CH.10 uses the sleeveless O/X presenter. CH.11 repeats the singer with her goggles and microphone across three panels. The 800 × 520 REMIX 1 and 2 covers feature the debut greeting and the commander’s victory pose. The three CH.07 plates crossfade in sequence. The masked reporter and clapping pose are baked as transparent sprites during packing.

CH.11 switches to a single 408 × 456 camera for five beats at 67, 75, 83 and 91, and at 3 and 11 in Step 3. The stage copies the camera to x = 20, 436 and 852 at y = 80. Each panel shows the 염소 모드 badge. The 코코구리 sticker stays on the remote in the wide shot. The shared header, judgment, lyric wipe and input guide stay outside all three panels.

The M8 JPEGs use a border flood fill on the green backing. The three portraits retain the original headset LEDs. CH.05 shows alert for 400 ms after a miss and on defeat. A clean chain holds focus until victory. The packer checks for green, cyan and magenta fringe pixels at the alpha contour and rejects textures over 4096 pixels.

For non-streamed tracks the browser tries `main.ogg`, then `main.m4a` on download or decode failure. Local builds can also use `main.wav` if both compressed formats fail. Practice and one-shots always use WAV. The audio context suspends on the Hub and results screens when SYNC is closed. The output clock converts DOM timestamps to device time. A 25 ms scheduler queues cues 150 ms ahead. Web Audio loops practice and aligns its stop and the main start to absolute PCM samples. Live cues duck the BGM around 2 kHz. Session events drive reaction sounds and animation together. Short shrine drills retrigger at sample zero. The studio practice loop repeats every 307,200 samples.

## Verify

~~~powershell
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; python scripts/pack-assets.py"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; npx tsc --noEmit; npm.cmd run build; npx vitest run; python -m unittest discover -s tests"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/smoke.mjs; node scripts/mix-audit.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/cache-audit.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/capture-m4-sheet.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/capture-m5-sheet.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/capture-m6-wave1.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/capture-m6-wave2.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/capture-m9-sheet.mjs"
powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; node scripts/check-part3.mjs"
~~~

The M9 capture writes six native 1280 × 720 frames to `test-results/m9-sheet.png`. The first panel includes the Practice C timing guide and the launcher keycaps. The last panel shows the result of missing beat 436 in FINAL REMIX.

The Wave 2 capture checks all four natural cover sizes, plays the five PART 3 tracks, compares all camera pixels in practice and main play, and writes `test-results/m6-wave2-sheet.png`. Set `M6_SHEET` to select another output path.

After building, `node scripts/check-part3.mjs` starts a fresh dev server and a preview. Append an existing URL such as `http://127.0.0.1:5173/` to check that server first. Each run checks decoded images on all three tabs and clicks all five PART 3 cards using clean and pre-M5 browser storage. With full unlock disabled, the test verifies the FINAL gate and then enables the switch through Settings. A 200 HTML response for art or audio fails the check.

Run `npx vitest run tests/performance.test.ts --reporter=verbose` inside the same PowerShell environment for the per-stage paint counts. It renders 47,232 simulated frames at 60 Hz, including the transition. The counter tracks screen paints, atlas draws and blurred paints after the one-time bitmap setup. It also checks curtain occlusion, both redaction taps, DOM writes and the debut chat alpha.

Keep port 4179 free for the smoke, mix and cache audits and run them one at a time. A dev server on 5173 can stay open. `BROWSER_CHANNEL` overrides Chrome. Smoke covers the three tabs at 1280 × 720, all 15 tracks, the QA cut, chapter changes, chat, SYNC, records, mobile width and 100 native loops per original practice track. Use `--m35-only` for the two remixes and a turret preview. Use `--hard-only` for a legacy save with three clears, a Hard playthrough and the fourth-clear unlock. The six full-size captures are saved as `test-results/m35-panel-1.png` through `m35-panel-6.png`. Assemble them with `powershell -ExecutionPolicy Bypass -Command ". .\scripts\env.ps1; python scripts/contact-sheet.py 'test-results/m35-contact-sheet.png' --m35"` or supply a destination of your choice. The M4 capture serves `dist/` on an ephemeral port. Set `M4_SHEET` to choose a different output PNG.

The M5 capture serves `dist/` on an ephemeral port and checks all three Hub tabs at 1280 × 720. It plays CH.09–12 with real keyboard presses and saves a single 2 × 3 PNG. Set `M5_SHEET` to choose the file path. Append `--include-final` to play the 159-tap finale in the same session.

After building, run `node scripts/cache-audit.mjs` to cycle the Hub three times and play all 179.2 seconds of FINAL REMIX in Chrome. It checks keyboard judgements, chunk timing, scene changes, identical karaoke panels, Hub overflow and browser errors. At the start, middle and end of each section it measures live PCM, decoded bitmaps, canvas backing stores and JS heap after garbage collection. The budgets are 45 MB of PCM and 150 MB of game resources, excluding browser and compositor overhead. See `test-results/m6-wave3.json`, `test-results/final-remix.json` and `test-results/m6-wave3-sheet.png`. Set `CONTACT_SHEET` to change the PNG path. The mix audit checks −14 ±1 LUFS-I and at most −1 dBTP. Offline tests verify the protected masters and 38 cached voice takes against `tests/m6-protected.json`.
