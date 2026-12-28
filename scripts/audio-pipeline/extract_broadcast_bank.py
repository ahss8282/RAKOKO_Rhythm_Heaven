"""Extract small, reviewable speech cuts. Requires yt-dlp, ffmpeg and NumPy only."""
import argparse
from contextlib import nullcontext
import html
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
import wave

import numpy as np


ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "audio/rakoko-voice-bank/sources.json"
YTDLP = ROOT / ".work/tools/yt-dlp.exe"
RATE = 48000
MS = RATE // 1000
CLEAN = "CLEAN"
SEPARATE = "NEEDS_VOCAL_SEPARATION"
CANDIDATE_ONLY = "hit_signoff_kiss_candidate"
# Deliberately narrow export list. Tests compare these ceilings to voices.sidecar.
CUE_LIMITS = {
    "hit_ch05_imcha": 320, "hit_ch05_cringe_1": 230, "hit_ch05_cringe_2": 470,
    "cue_ch05_slip_1": 740, "cue_ch03_west_calm": 640, "cue_ch03_east_calm": 640,
    "react_bongpang_college": 580, "cue_signoff_kiss": 320, CANDIDATE_ONLY: 320,
}
CATEGORIES = {"reaction", "callout", "kiss", "rp_hamma", "laugh", "meme_sfx"}


def seconds(value):
    """Accept seconds or an absolute [HH:]MM:SS[.sss] clock."""
    if type(value) in (int, float) and math.isfinite(value) and value >= 0:
        return float(value)
    if isinstance(value, str) and re.fullmatch(r"(?:\d+:)?[0-5]?\d:[0-5]\d(?:\.\d{1,3})?", value):
        return sum(float(n) * 60**i for i, n in enumerate(reversed(value.split(":"))))
    raise ValueError(f"invalid time {value!r}")


def load_manifest(path, only=None):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    sources = data.get("sources") if isinstance(data, dict) else data
    if not isinstance(sources, list) or not sources:
        raise ValueError("expected a nonempty sources array")
    seen, mapped = set(), set()
    for row in sources:
        if not isinstance(row, dict):
            raise ValueError("each source must be an object")
        for key in ("id", "category", "title_ko", "url", "target_phrase", "expected_bgm_risk",
                    "copyright_note", "verification_status"):
            if not isinstance(row.get(key), str) or not row[key].strip():
                raise ValueError(f"missing {key} in {row.get('id')}")
        name = row["id"]
        if not re.fullmatch("[a-z0-9][a-z0-9_-]*", name) or name in seen:
            raise ValueError(f"invalid or duplicate id {name}")
        seen.add(name)
        url = urlsplit(row["url"])
        if url.scheme != "https" or not url.hostname or url.username or url.password:
            raise ValueError(f"{name}: expected a public HTTPS URL")
        if row["category"] not in CATEGORIES or row["expected_bgm_risk"] not in {"low", "medium", "high"}:
            raise ValueError(f"{name}: invalid category or risk")
        length = seconds(row.get("window_end")) - seconds(row.get("window_start"))
        if not .055 <= length <= 30:
            raise ValueError(f"{name}: window must be positive and at most 30 seconds")
        cap = row.get("max_duration_ms")
        if type(cap) is not int or not 55 <= cap <= 30000 or "game7_cue_id" not in row:
            raise ValueError(f"{name}: missing cue field or invalid duration")
        cue = row["game7_cue_id"]
        if cue is not None:
            if not isinstance(cue, str) or cue in mapped or cap > CUE_LIMITS.get(cue, 0):
                raise ValueError(f"{name}: unknown, duplicate or over-limit cue {cue}")
            mapped.add(cue)
        offset = seconds(row.get("slice_offset_sec", 0))
        duration = seconds(row.get("slice_duration_sec", min(cap / 1000, length - offset)))
        if duration < .055 or duration > cap / 1000 or offset + duration > length + 1e-6:
            raise ValueError(f"{name}: manual slice outside window or duration cap")
    if only and set(only) - seen:
        raise ValueError("unknown --only IDs: " + ", ".join(sorted(set(only) - seen)))
    return [row for row in sources if not only or row["id"] in only]


def run(args, *, cwd=None, pcm=None, timeout=90):
    try:
        result = subprocess.run(args, cwd=cwd, input=pcm, capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise ValueError(f"{Path(args[0]).name} timed out after {timeout}s") from None
    if result.returncode:
        # FFmpeg diagnostics can include long temporary signed stream URLs.
        error = result.stderr.decode("utf-8", "replace").strip()
        error = re.sub(r"https?://\S+\?\S+", "[stream URL]", error)
        raise ValueError(error[-1200:] or f"{args[0]} exited {result.returncode}")
    return result.stdout


def download_window(row, work, subs=False):
    start, end = row["window_start"], row["window_end"]
    base = [str(YTDLP) if YTDLP.is_file() else "yt-dlp", "--ignore-config", "--no-cache-dir",
            "--js-runtimes", "node",
            "--no-playlist", "--no-progress", "--encoding", "utf-8", "--socket-timeout", "15",
            "--retries", "2", "--extractor-retries", "2", "-o", "window.%(ext)s"]
    run([*base, "--download-sections", f"*{start}-{end}", "--force-keyframes-at-cuts",
         "-f", "bestaudio", "-S", "lang:ko", "-x", "--audio-format", "wav",
         "--audio-quality", "0", row["url"]], cwd=work, timeout=180)
    path = work / "window.wav"
    if not path.is_file():
        raise ValueError("yt-dlp did not return a WAV section")
    # A missing or rate-limited caption must never invalidate a successful WAV.
    vtt, warning = "", ""
    if subs:
        try:
            run([*base, "--skip-download", "--write-auto-subs", "--sub-langs", "ko",
                 "--sub-format", "vtt", row["url"]], cwd=work, timeout=60)
            vtt = (work / "window.ko.vtt").read_text(encoding="utf-8-sig", errors="replace")
        except (OSError, ValueError) as error:
            warning = str(error)
    return path, vtt, warning


def subtitle_matches(vtt, row):
    """Read absolute VTT times. Preserve word timing in YouTube rolling captions."""
    low, high = seconds(row["window_start"]), seconds(row["window_end"])
    words = re.findall(r"[\w가-힣]+", row["target_phrase"].casefold())
    clock = r"(?:\d+:)?[0-5]\d:[0-5]\d\.\d{3}"
    hits = []
    for block in re.split(r"\n\s*\n", vtt.replace("\r", "")):
        cue = re.search(rf"({clock})\s+-->\s+({clock})[^\n]*\n", block)
        if not cue:
            continue
        a, b = map(seconds, cue.groups())
        if a >= high or b <= low:
            continue
        parts = re.split(rf"<({clock})>", block[cue.end():])
        for i in range(0, len(parts), 2):
            text = html.unescape(re.sub("<[^>]+>", "", parts[i])).strip()
            start = seconds(parts[i - 1]) if i else a
            end = seconds(parts[i + 1]) if i + 1 < len(parts) else b
            if start < high and end > low and any(word in text.casefold() for word in words):
                hits.append({"start_sec": start, "end_sec": end, "text": text})
    return hits


def ffmpeg(*args, pcm=None):
    return run(["ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error", *args,
                "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"], pcm=pcm, timeout=45)


def read_window(path, length):
    data = ffmpeg("-i", str(path), "-vn", "-t", str(length))
    x = np.frombuffer(data, dtype="<f4")
    if len(x) < 55 * MS or not np.isfinite(x).all():
        raise ValueError("empty, short or invalid audio")
    return x


def write_wav(path, x, rate=RATE):
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as f:
        f.setparams((1, 2, rate, 0, "NONE", "PCM"))
        f.writeframes(np.rint(x * 32768).clip(-32768, 32767).astype("<i2").tobytes())


def frame_levels(x, ms=10):
    size = MS * ms
    frames = x[:len(x) // size * size].reshape(-1, size)
    return 10 * np.log10(np.maximum((frames**2).mean(axis=1, dtype=float), 1e-10))


def speech_bursts(x, matches=(), origin=0):
    levels = frame_levels(x)
    peak = levels.max()
    threshold = min(peak - 3, max(peak - 18, np.percentile(levels, 15) + 6))
    active = np.flatnonzero(levels >= threshold)
    bursts = []
    for group in np.split(active, np.flatnonzero(np.diff(active) > 6) + 1):
        first, last = int(group[0]), int(group[-1]) + 1
        loudest = int(group[levels[group].argmax()])
        aligned = any(m["start_sec"] < origin + last / 100 and m["end_sec"] > origin + first / 100
                      for m in matches)
        bursts.append(dict(start_sec=first / 100, end_sec=last / 100, peak_sec=loudest / 100,
                           peak_dbfs=round(float(levels[loudest]), 2), duration_ms=(last-first)*10,
                           subtitle_match=aligned))
    return sorted(bursts, key=lambda b: (b["subtitle_match"], b["peak_dbfs"]), reverse=True)[:3]


def select_slice(x, row, bursts):
    burst = bursts[0]
    cap = row["max_duration_ms"] * MS
    if "slice_offset_sec" in row:
        start = round(seconds(row["slice_offset_sec"]) * RATE)
        size = round(seconds(row.get("slice_duration_sec", cap / RATE)) * RATE)
    else:
        left = max(0, round(burst["start_sec"] * RATE) - 12 * MS)
        right = min(len(x), round(burst["end_sec"] * RATE) + 20 * MS)
        size = min(cap, max(55 * MS, right - left))
        if "slice_duration_sec" in row:
            size = round(seconds(row["slice_duration_sec"]) * RATE)
        start = left
        if right - left > size:
            # Favor a whole high-energy syllable over the loudest individual click.
            power = np.cumsum(np.r_[0., x[left:right]**2], dtype=float)
            start += int(np.argmax(power[size:] - power[:-size]))
        start = max(0, min(start, len(x) - size))
    take = x[start:start + min(size, cap)]
    if len(take) < 55 * MS:
        raise ValueError("slice lies outside the downloaded audio or is shorter than 55 ms")
    if "slice_duration_sec" in row and len(take) < size:
        raise ValueError("download ended before the requested slice was complete")
    return start, take


def measure(window, take):
    """Estimate the floor on the unfiltered context, but the signal on this cut."""
    levels = frame_levels(take)
    active = 10 * np.log10(np.mean(10**(levels[levels >= levels.max()-6] / 10)))
    floor = np.percentile(frame_levels(window), 15)

    # 40 ms Hann frames give 25 Hz bins. Use the quieter half of the window.
    # Measure each frame's *share* before aggregating so a single kick cannot
    # dominate. Ignore inaudible residuals, including quantization tones.
    n = 40 * MS
    frames = window[:len(window)//n*n].reshape(-1, n)
    db = frame_levels(window, 40)
    quiet = db <= np.percentile(db, 50)
    frames = frames[quiet]
    power = abs(np.fft.rfft(frames * np.hanning(n), axis=1))**2
    fractions = power / np.maximum(power.sum(axis=1, keepdims=True), 1e-15)
    fractions[db[quiet] < max(-65, active - 38)] = 0
    freq = np.fft.rfftfreq(n, 1/RATE)
    bass = np.median(fractions[:, (freq >= 40) & (freq <= 180)].sum(axis=1))
    # A persistent note concentrates power in the same few bins across pauses.
    sustained = np.percentile(fractions[:, (freq >= 40) & (freq <= 12000)], 25, axis=0)
    continuity = np.sort(sustained)[-6:].sum()
    return {k: float(v) for k, v in {
        "active_rms_dbfs": active, "noise_floor_dbfs": floor, "estimated_snr_db": active-floor,
        "low_band_bed_ratio": bass, "spectral_continuity": continuity,
        "bgm_bed_score": max(bass, continuity),
    }.items()}


def classify(metrics, interference=None):
    reasons = []
    if metrics["active_rms_dbfs"] < -60:
        reasons.append("silent or too faint")
    if metrics["estimated_snr_db"] < 14:
        reasons.append("SNR < 14 dB")
    if metrics["low_band_bed_ratio"] >= .30:
        reasons.append("persistent 40–180 Hz bed")
    if metrics["spectral_continuity"] >= .30:
        reasons.append("persistent tonal floor")
    if interference:
        reasons.append(str(interference))
    return (SEPARATE, ", ".join(reasons)) if reasons else (CLEAN, "SNR ≥ 14 dB, low measured bed")


def condition(take):
    # afftdn delays audio by 25 ms. Flush it and compensate before fading so
    # very short sounds keep their attack and tail, including at the cue cap.
    delay = 25 * MS
    filters = (f"apad=pad_len={delay},highpass=f=90,lowpass=f=12000,"
               f"afftdn=nr=4:nf=-48,atrim=start_sample={delay}")
    pcm = ffmpeg("-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
                 "-af", filters, pcm=take.astype("<f4").tobytes())
    x = np.frombuffer(pcm, dtype="<f4").copy()[:len(take)]
    if len(x) != len(take) or not np.isfinite(x).all() or abs(x).max() < 1e-6:
        raise ValueError("invalid conditioned audio")
    # Shorter than a LUFS block. Normalize active 10 ms frames and protect peaks.
    db = frame_levels(x)
    rms = np.sqrt(np.mean(10**(db[db >= db.max()-20] / 10)))
    x *= min(10**(-16/20) / rms, .90 / abs(x).max())
    ramp = np.linspace(0, 1, 6 * MS)
    x[:len(ramp)] *= ramp
    x[-len(ramp):] *= ramp[::-1]
    return x


def save_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def export_candidate(bank, row, path, samples, apply):
    cue = row["game7_cue_id"]
    audible = np.flatnonzero(frame_levels(samples, 1) >= -45)
    if not len(audible):
        raise ValueError("no audible onset for candidate")
    # voices.process_voice does a second trim. Keep 1 ms before the first sound.
    meta = dict(onsetMs=max(0, int(audible[0])-1), pitchSemitones=0, gainDb=0,
                maxDurationMs=min(row["max_duration_ms"], CUE_LIMITS[cue]))
    dest = bank / "game7-candidates" / (cue + ".wav")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, dest)
    save_json(dest.with_suffix(".json"), meta)
    applied = apply and cue != CANDIDATE_ONLY
    if applied:
        overrides = bank.parent / "voice-overrides"
        overrides.mkdir(exist_ok=True)
        for file in (dest, dest.with_suffix(".json")):
            shutil.copyfile(file, overrides / file.name)
    return dict(candidate=dest.relative_to(bank).as_posix(), sidecar=meta, applied=applied)


def process_clip(bank, row, window, vtt, *, stage=False, apply=False, keep_windows=False):
    name, cue = row["id"], row["game7_cue_id"]
    origin = seconds(row["window_start"])
    matches = subtitle_matches(vtt, row)
    bursts = speech_bursts(window, matches, origin)
    start, take = select_slice(window, row, bursts)
    metrics = measure(window, take)
    status, reason = classify(metrics, row.get("known_interference"))
    clean = bank / "clean" / row["category"] / (name + ".wav")
    raw = bank / "needs-separation" / (name + ".wav")
    path, other = (clean, raw) if status == CLEAN else (raw, clean)
    out = condition(take) if status == CLEAN else take
    write_wav(path, out)
    other.unlink(missing_ok=True)
    info = dict(status=status, reason=reason, metrics=metrics, bursts=bursts,
                subtitle_matches=matches, slice_offset_sec=start/RATE,
                slice_duration_sec=len(out)/RATE, duration_ms=len(out)/MS,
                source_start_sec=origin+start/RATE, source_end_sec=origin+(start+len(out))/RATE,
                file=path.relative_to(bank).as_posix())
    if keep_windows:
        preview = bank / "windows" / (name + "_window.wav")
        write_wav(preview, window)
        info["preview"] = preview.relative_to(bank).as_posix()
    if (stage or apply) and cue and status == CLEAN:
        info.update(export_candidate(bank, row, path, out, apply))
    return info


def write_reports(bank, clips):
    save_json(bank / "catalog.json", {"sample_rate": RATE, "clips": clips})
    lines = ["# Broadcast bank review", "",
             "Burst times are seconds from window start. Source cuts and caption spans use absolute seconds.",
             "CLEAN is an acoustic estimate. Check speaker, overlap and rights before use.", "",
             "| ID | Category | Status | ms | SNR dB | BGM bed | Game7 cue | File | Source cut | Bursts | Reason |",
             "|---|---|---|---:|---:|---:|---|---|---|---|---|"]
    for clip in clips:
        m = clip.get("metrics")
        times = ", ".join(f"{b['start_sec']:.2f}–{b['end_sec']:.2f}" for b in clip.get("bursts", []))
        cut = f"{clip['source_start_sec']:.3f}–{clip['source_end_sec']:.3f}" if m else "-"
        fields = [clip["id"], clip["category"], clip["status"], f"{clip['duration_ms']:.1f}" if m else "-",
                  f"{m['estimated_snr_db']:.2f}" if m else "-", f"{m['bgm_bed_score']:.3f}" if m else "-",
                  clip["game7_cue_id"] or "-", clip.get("file", "-"), cut, times or "-", clip["reason"]]
        lines.append("| " + " | ".join(" ".join(s.split()).replace("|", r"\|") for s in fields) + " |")
    (bank / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def extract(sources, bank, *, stage=False, apply=False, keep_temp=False, keep_windows=False,
            subs=False, downloader=download_window):
    bank.mkdir(parents=True, exist_ok=True)
    groups = {}
    clips = [dict(row) for row in sources]
    for clip in clips:
        key = (clip["url"], seconds(clip["window_start"]), seconds(clip["window_end"]))
        groups.setdefault(key, []).append(clip)
    for (_, start, end), group in groups.items():
        # Reuse a single decoded window e.g. for west/east. Release it per group.
        context = (nullcontext(tempfile.mkdtemp(prefix="rakoko-")) if keep_temp
                   else tempfile.TemporaryDirectory(prefix="rakoko-"))
        with context as tmp:
            if keep_temp:
                print(f"Retaining {tmp}")
            try:
                source, vtt, warning = downloader(group[0], Path(tmp), subs)
                window = read_window(source, end - start)
            except (OSError, ValueError) as exc:
                for clip in group:
                    clip.update(status="DOWNLOAD_FAILED", reason=str(exc))
            for clip in group:
                if clip.get("status") != "DOWNLOAD_FAILED":
                    try:
                        if warning:
                            clip["subtitle_warning"] = warning
                        clip.update(process_clip(bank, clip, window, vtt, stage=stage, apply=apply,
                                                 keep_windows=keep_windows))
                    except (OSError, ValueError) as exc:
                        clip.update(status="PROCESSING_FAILED", reason=str(exc))
                if (stage or apply) and clip["game7_cue_id"] and clip["status"] != CLEAN:
                    # Never leave a stale staged take after re-triaging this cue.
                    candidate = bank / "game7-candidates" / clip["game7_cue_id"]
                    for ext in (".json", ".wav"):
                        candidate.with_suffix(ext).unlink(missing_ok=True)
                print(clip["id"], clip["status"], clip["reason"], flush=True)
                for hit in clip.get("subtitle_matches", []):
                    print(f"  VTT {hit['start_sec']:.3f}–{hit['end_sec']:.3f}s {hit['text']}")
    write_reports(bank, clips)
    return clips


def self_test():
    """Exercise the real WAV, conditioning, staging and reporting paths offline."""
    t = np.arange(2 * RATE) / RATE
    voice = np.zeros_like(t)
    syllable = np.arange(260 * MS) / RATE
    voice[710*MS:970*MS] = np.hanning(len(syllable)) * (
        .4*np.sin(2*np.pi*310*syllable) + .15*np.sin(2*np.pi*620*syllable))
    base = voice + np.random.default_rng(7).normal(0, .0005, len(t))
    bed = .16*np.sin(2*np.pi*110*t) + .12*np.sin(2*np.pi*440*t)

    def fixture(row, work, subs):
        path = work / "window.wav"
        write_wav(path, base if row["id"] == "dry" else base + bed)
        return path, "", ""

    with tempfile.TemporaryDirectory(prefix="broadcast-test-") as tmp:
        bank = Path(tmp) / "bank"
        sources = [dict(id=name, category="reaction", url=f"https://example.invalid/{name}",
                        target_phrase="test", window_start=0, window_end=2, game7_cue_id=cue,
                        max_duration_ms=320)
                   for name, cue in [("dry", "hit_ch05_imcha"), ("mixed", "cue_signoff_kiss")]]
        extract(sources, bank, stage=True, downloader=fixture)
        dry, mixed = json.loads((bank / "catalog.json").read_text(encoding="utf-8"))["clips"]
        if dry["status"] != CLEAN or mixed["status"] != SEPARATE:
            raise ValueError("unexpected fixture classification")
        wav = read_window(bank / dry["file"], 2)
        if not (0.65 < dry["slice_offset_sec"] < .85 and 55*MS <= len(wav) <= 320*MS
                and abs(wav[0]) < .001 and abs(wav[-1]) < .001 and abs(wav).max() > .05
                and (bank / mixed["file"]).is_file() and (bank / dry["candidate"]).is_file()
                and "candidate" not in mixed and (bank / "REPORT.md").is_file()):
            raise ValueError("offline WAV or report check failed")
    print("Self-test PASS (offline)")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=MANIFEST,
                        help="source JSON, output bank is its parent directory")
    parser.add_argument("--only", nargs="+", metavar="ID", help="process selected source IDs")
    parser.add_argument("--stage-game7", action="store_true", help="export clean mapped candidates")
    parser.add_argument("--apply-overrides", action="store_true",
                        help="also copy this run's eligible clean takes to sibling voice-overrides")
    parser.add_argument("--keep-temp", action="store_true", help="retain each download temp directory")
    parser.add_argument("--keep-windows", action="store_true", help="save full mono WAV previews")
    parser.add_argument("--subs", action="store_true", help="also request Korean auto-captions")
    parser.add_argument("--self-test", action="store_true", help="use synthetic temporary WAVs only")
    args = parser.parse_args(argv)
    try:
        if args.self_test:
            self_test()
            return 0
        sources = load_manifest(args.manifest, args.only)
        clips = extract(sources, args.manifest.resolve().parent, stage=args.stage_game7,
                        apply=args.apply_overrides, keep_temp=args.keep_temp,
                        keep_windows=args.keep_windows, subs=args.subs)
        return int(any(c["status"].endswith("_FAILED") for c in clips))
    except (ValueError, OSError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
