"""Offline broadcast bank tests. All generated files go under TemporaryDirectory."""
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/audio-pipeline"))
import extract_broadcast_bank as bank
import voices


def source(name="dry", cue="hit_ch05_imcha", **changes):
    return dict({
        "id": name, "category": "reaction", "title_ko": "테스트", "target_phrase": "잉쨔!",
        "url": f"https://example.invalid/{name}", "window_start": "00:00:10",
        "window_end": "00:00:12", "game7_cue_id": cue, "max_duration_ms": 320,
        "expected_bgm_risk": "low", "copyright_note": "synthetic", "verification_status": "fixture",
    }, **changes)


def read(path):
    with wave.open(str(path), "rb") as reader:
        assert reader.getparams()[:3] == (1, 2, 48000)
        return np.frombuffer(reader.readframes(reader.getnframes()), "<i2").astype(float) / 32768


class BroadcastBankTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.bank = self.root / "bank"
        self.t = np.arange(2 * bank.RATE) / bank.RATE
        self.dry = np.random.default_rng(53).normal(0, .0003, len(self.t))
        self.dry += self.burst(.7, .2, .42)
        self.workdirs = []

    def burst(self, start, duration, amplitude):
        return amplitude * np.sin(2*np.pi*325*self.t) * (
            (self.t >= start) & (self.t < start + duration))

    def fixture(self, row, work, subs):
        self.workdirs.append(work)
        if row["id"] == "bad":
            raise ValueError("unsupported URL | unavailable")
        x = self.dry.copy()
        if row["id"] == "mixed":
            x += .16*np.sin(2*np.pi*110*self.t)
        path = work / "window.wav"
        bank.write_wav(path, x)
        return path, "", ""

    def extract(self, rows, **kwargs):
        with redirect_stdout(io.StringIO()):
            return bank.extract(rows, self.bank, downloader=self.fixture, **kwargs)

    def test_manifest_matches_real_cue_limits_and_windows(self):
        rows = bank.load_manifest(bank.MANIFEST)
        self.assertTrue(12 <= len(rows) <= 16)
        self.assertEqual({r["game7_cue_id"] for r in rows}, {*bank.CUE_LIMITS, None})
        self.assertEqual({r["category"] for r in rows}, bank.CATEGORIES)
        self.assertIn("cue_signoff_kiss", voices.MANIFEST.keys() | set(
            json.loads((ROOT / "src/engine/banks.json").read_text("utf8"))["signoff"]))
        for row in rows:
            cue = row["game7_cue_id"]
            self.assertLessEqual(bank.seconds(row["window_end"]) - bank.seconds(row["window_start"]), 30)
            if cue:
                self.assertNotEqual(cue, "hit_signoff_heart")
                if cue not in ("cue_signoff_kiss", bank.CANDIDATE_ONLY):
                    self.assertIn(cue, voices.MANIFEST)
                meta = voices.sidecar(self.root / (cue + ".wav"), cue)
                self.assertEqual(row["max_duration_ms"], meta["maxDurationMs"])
                self.assertEqual(bank.CUE_LIMITS[cue], meta["maxDurationMs"])

    def test_invalid_manifest_rejected_before_download(self):
        path = self.root / "sources.json"
        for item in (source("../escape"), source(cue="hit_signoff_heart"), source(max_duration_ms=321),
                     source(window_end=41), source(window_end=9), source(slice_offset_sec=2.1),
                     source(slice_duration_sec=-1), source(category="../x"), source(url="file:///bad")):
            with self.subTest(item=item), self.assertRaises(ValueError):
                bank.save_json(path, [item])
                bank.load_manifest(path)
        bank.save_json(path, [source(), source("other", None)])
        self.assertEqual(bank.load_manifest(path, ["other"]), [source("other", None)])
        with self.assertRaises(ValueError):
            bank.load_manifest(path, ["typo"])
        bank.save_json(path, [source(), source()])
        with self.assertRaises(ValueError):
            bank.load_manifest(path)

    def test_top_three_bursts_and_vtt_word_alignment(self):
        x = self.dry + self.burst(.15, .11, .23) + self.burst(1.2, .1, .35) + self.burst(1.6, .09, .21)
        vtt = ("WEBVTT\r\n\r\n00:00:03.000 --> 00:00:04.000\r\n잉쨔\r\n\r\n"
               "1\r\n00:00:10.000 --> 00:00:10.500 align:start\r\n"
               "저거<00:00:10.140><c> 잉쨔!</c><00:00:10.270><c> 다음</c>\r\n")
        hits = bank.subtitle_matches(vtt, source())
        self.assertEqual(len(hits), 1)
        self.assertEqual((hits[0]["start_sec"], hits[0]["end_sec"]), (10.14, 10.27))
        bursts = bank.speech_bursts(x, hits, 10)
        self.assertEqual(len(bursts), 3)
        self.assertAlmostEqual(bursts[0]["start_sec"], .15, places=2)
        self.assertEqual(bursts[0]["duration_ms"], 110)
        self.assertGreater(bursts[0]["peak_dbfs"], -20)
        self.assertAlmostEqual(bank.speech_bursts(x)[0]["start_sec"], .7, places=2)
        start, take = bank.select_slice(x, source(), bursts)
        self.assertAlmostEqual(start/bank.RATE, .138, places=3)
        self.assertLess(len(take), 320*bank.MS)

    def test_manual_offsets_and_caps(self):
        bursts = bank.speech_bursts(self.dry)
        start, take = bank.select_slice(self.dry, source(slice_offset_sec=.7125, slice_duration_sec=.1), bursts)
        self.assertEqual(start, 34200)
        np.testing.assert_array_equal(take, self.dry[34200:39000])
        _, short = bank.select_slice(self.dry, source(max_duration_ms=95), bursts)
        self.assertEqual(len(short), 95*bank.MS)
        self.assertGreater(abs(short).max(), .4)

    def test_filter_rms_fades_and_delay_compensation(self):
        t = self.t[:320*bank.MS]
        x = sum(.08*np.sin(2*np.pi*f*t) for f in (25, 650, 19000))
        y = bank.condition(x)
        self.assertEqual(len(y), len(x))
        self.assertAlmostEqual(y[0], 0)
        self.assertAlmostEqual(y[-1], 0)
        self.assertLessEqual(abs(y).max(), .901)
        self.assertAlmostEqual(20*np.log10(np.sqrt(np.mean(y**2))), -16, delta=1)
        amps = abs(np.fft.rfft(y))
        self.assertLess(amps[8], amps[208]*.2)
        self.assertLess(amps[6080], amps[208]*.4)
        impulse = np.zeros(100*bank.MS)
        impulse[-12*bank.MS] = .5
        out = bank.condition(impulse)
        self.assertLess(abs(abs(out).argmax() - (len(out)-12*bank.MS)), 4)

    def test_snr_and_persistent_beds_are_independent(self):
        def metrics(x):
            return bank.measure(x, x[700*bank.MS:900*bank.MS])
        clean = metrics(self.dry)
        self.assertGreater(clean["estimated_snr_db"], 40)
        self.assertAlmostEqual(clean["active_rms_dbfs"]-clean["noise_floor_dbfs"], clean["estimated_snr_db"])
        self.assertEqual(bank.classify(dict(clean, estimated_snr_db=14))[0], bank.CLEAN)
        self.assertEqual(bank.classify(dict(clean, estimated_snr_db=13.99))[0], bank.SEPARATE)
        self.assertEqual(bank.classify(clean, "donor overlap")[0], bank.SEPARATE)
        noisy = metrics(self.dry + np.random.default_rng(7).normal(0, .13, len(self.t)))
        self.assertLess(noisy["estimated_snr_db"], 14)
        self.assertIn("SNR", bank.classify(noisy)[1])
        for hz, key in [(110, "low_band_bed_ratio"), (550, "spectral_continuity")]:
            room = metrics(self.dry + .02*np.sin(2*np.pi*hz*self.t))
            self.assertGreater(room["estimated_snr_db"], 14)
            self.assertGreater(room[key], .3)
            self.assertEqual(bank.classify(room)[0], bank.SEPARATE)
        self.assertEqual(bank.classify(metrics(self.dry*0))[0], bank.SEPARATE)

    def test_one_download_per_window_clean_stage_and_readable_sidecar(self):
        rows = [source(), source("future", None, url=source()["url"], slice_offset_sec=.65,
                                 slice_duration_sec=.28)]
        dry, future = self.extract(rows, stage=True)
        self.assertEqual(len(self.workdirs), 1)
        self.assertFalse(self.workdirs[0].exists())
        self.assertFalse((self.bank / "windows").exists())
        self.assertFalse((self.root / "voice-overrides").exists())
        self.assertNotIn("candidate", future)
        self.assertEqual(dry["status"], bank.CLEAN)
        self.assertEqual(dry["file"], "clean/reaction/dry.wav")
        candidate = self.bank / "game7-candidates/hit_ch05_imcha.wav"
        self.assertEqual(candidate.read_bytes(), (self.bank / dry["file"]).read_bytes())
        self.assertLessEqual(len(read(candidate)), 320*bank.MS)
        self.assertAlmostEqual(dry["source_start_sec"], 10.688)
        self.assertEqual(dry["sidecar"], voices.sidecar(candidate, "hit_ch05_imcha"))
        self.assertGreater(dry["sidecar"]["onsetMs"], 0)
        self.assertEqual(dry["sidecar"]["maxDurationMs"], 320)
        self.assertLessEqual(len(voices.process_voice(candidate, "hit_ch05_imcha")), 320*bank.MS)

    def test_raw_mixed_slice_and_failure_continuation(self):
        rows = [source("bad", None), source("mixed", "cue_signoff_kiss",
                slice_offset_sec=.7, slice_duration_sec=.2), source()]
        bad, mixed, dry = self.extract(rows, stage=True, keep_windows=True)
        self.assertEqual(bad["status"], "DOWNLOAD_FAILED")
        self.assertIn("unavailable", bad["reason"])
        self.assertEqual(dry["status"], bank.CLEAN)
        self.assertEqual(mixed["status"], bank.SEPARATE)
        self.assertEqual(mixed["file"], "needs-separation/mixed.wav")
        self.assertNotIn("candidate", mixed)
        self.assertFalse((self.bank / "game7-candidates/cue_signoff_kiss.wav").exists())
        x = read(self.bank / "windows/mixed_window.wav")
        np.testing.assert_array_equal(read(self.bank / mixed["file"]), x[700*bank.MS:900*bank.MS])
        self.assertTrue(all(not w.exists() for w in self.workdirs))
        catalog = json.loads((self.bank / "catalog.json").read_text("utf8"))
        self.assertEqual(catalog["clips"], [bad, mixed, dry])
        report = (self.bank / "REPORT.md").read_text("utf8")
        for field in ("DOWNLOAD_FAILED", bank.CLEAN, bank.SEPARATE, "0.70–0.90", "BGM bed", mixed["file"]):
            self.assertIn(field, report)

    def test_truncated_manual_cut_cannot_be_staged(self):
        # Server returned two seconds of a longer requested shared section.
        rows = [source(window_end=13, slice_offset_sec=1.88, slice_duration_sec=.22),
                source("early", None, url=source()["url"], window_end=13)]
        late, early = self.extract(rows, stage=True)
        self.assertEqual(late["status"], "PROCESSING_FAILED")
        self.assertIn("ended before", late["reason"])
        self.assertEqual(early["status"], bank.CLEAN)
        self.assertFalse((self.bank / "game7-candidates").exists())

    def test_only_explicit_apply_and_never_touch_heart(self):
        rows = [source(), source("kiss", bank.CANDIDATE_ONLY), source("mixed", "cue_signoff_kiss")]
        self.extract(rows)
        self.assertFalse((self.bank / "game7-candidates").exists())
        overrides = self.root / "voice-overrides"
        self.assertFalse(overrides.exists())
        overrides.mkdir()
        heart = overrides / "hit_signoff_heart.wav"
        heart.write_bytes(b"thank you")
        dry, kiss, mixed = self.extract(rows, apply=True)
        self.assertEqual(heart.read_bytes(), b"thank you")
        self.assertEqual({f.name for f in overrides.iterdir()},
                         {heart.name, "hit_ch05_imcha.wav", "hit_ch05_imcha.json"})
        self.assertTrue(dry["applied"])
        self.assertFalse(kiss["applied"])
        self.assertTrue((self.bank / kiss["candidate"]).exists())
        self.assertNotIn("applied", mixed)
        self.extract([source(known_interference="donor TTS")], stage=True)
        self.assertFalse((self.bank / dry["candidate"]).exists())
        self.assertFalse((self.bank / dry["file"]).exists())
        self.assertTrue((overrides / "hit_ch05_imcha.wav").is_file())

    def test_ytdlp_is_bounded_audio_only_and_subtitles_optional(self):
        def fake_run(cmd, **kw):
            self.assertEqual(kw["cwd"], self.root)
            if "--skip-download" in cmd:
                raise ValueError("captions unavailable")
            bank.write_wav(self.root / "window.wav", self.dry)
        with patch.object(bank, "run", side_effect=fake_run) as calls:
            path, text, warning = bank.download_window(source(), self.root, True)
        self.assertTrue(path.is_file())
        self.assertEqual(text, "")
        self.assertIn("captions", warning)
        audio, subs = (c.args[0] for c in calls.call_args_list)
        for flag, value in [("--download-sections", "*00:00:10-00:00:12"), ("-f", "bestaudio"),
                            ("--audio-format", "wav"), ("--audio-quality", "0")]:
            self.assertEqual(audio[audio.index(flag)+1], value)
        for flag in ("--ignore-config", "--no-cache-dir", "--force-keyframes-at-cuts", "--no-playlist", "-x"):
            self.assertIn(flag, audio)
        for flag in ("--write-auto-subs", "--sub-langs", "ko", "--sub-format", "vtt", "--skip-download"):
            self.assertIn(flag, subs)

    def test_stderr_and_timeout_diagnostics(self):
        result = subprocess.CompletedProcess(["yt-dlp"], 1, stderr=b"blocked https://cdn.invalid/v?token=abc 403")
        with patch.object(subprocess, "run", return_value=result):
            with self.assertRaisesRegex(ValueError, "blocked.*403") as error:
                bank.run(["yt-dlp"])
            self.assertNotIn("token", str(error.exception))
        with patch.object(subprocess, "run", side_effect=subprocess.TimeoutExpired("yt-dlp", 1)):
            with self.assertRaisesRegex(ValueError, "timed out"):
                bank.run(["yt-dlp"], timeout=1)

    def test_cli_subset_temp_and_mono_conversion(self):
        path = self.root / "sources.json"
        bank.save_json(path, {"sources": [source(), source("unused", None)]})
        scratch = self.root / "retained"
        scratch.mkdir()
        actual_run = bank.run

        def emulate_download(cmd, **kwargs):
            if cmd[0] == "ffmpeg":
                return actual_run(cmd, **kwargs)
            self.assertEqual(cmd[-1], source()["url"])
            self.assertEqual(kwargs["cwd"], scratch)
            if "--skip-download" in cmd:
                (scratch / "window.ko.vtt").write_text(
                    "WEBVTT\n\n00:00:10.700 --> 00:00:10.900\n잉쨔\n", encoding="utf8")
            else:
                with wave.open(str(scratch / "window.wav"), "wb") as out:
                    out.setparams((2, 2, 24000, 0, "NONE", "PCM"))
                    out.writeframes(np.repeat(self.dry[::2]*24000, 2).astype("<i2").tobytes())

        with patch.object(bank, "run", side_effect=emulate_download), \
                patch.object(tempfile, "mkdtemp", return_value=str(scratch)), redirect_stdout(io.StringIO()):
            result = bank.main(["--manifest", str(path), "--only", "dry", "--keep-temp", "--subs",
                                "--keep-windows", "--stage-game7"])
        self.assertEqual(result, 0)
        self.assertTrue((scratch / "window.wav").is_file())
        clip, = json.loads((self.root / "catalog.json").read_text("utf8"))["clips"]
        self.assertEqual(clip["id"], "dry")
        self.assertTrue(clip["bursts"][0]["subtitle_match"])
        self.assertEqual(len(read(self.root / clip["preview"])), 96000)
        self.assertTrue((self.root / clip["candidate"]).is_file())


if __name__ == "__main__":
    unittest.main()
