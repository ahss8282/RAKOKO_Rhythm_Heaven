"""Stage selected tracks, keeping offline fixtures separate from live masters."""
import argparse
import json
import shutil
import tempfile
import wave
from http.client import HTTPException
from pathlib import Path

import numpy as np

import guide
import lyria
import voices
from align import align
from common import AUDIO, BANKS, BAR, BARS, CHAPTER_CUES, CUES, MEDLEYS, NEW_GRIDS, PART3, PUBLIC, RATE, decode, digest, ff, save, wav
from common import CHUNK_FRAMES, FINAL, FINAL_CUES, ROOT, bar_frames, track_bpm, track_frames
from effects import build_cues, export_samples, transitions
from master import check, master


def approved(track):
    folder = AUDIO / "approved" / track
    raw = folder / "raw.wav"
    meta = json.loads((folder / "audio_provenance.json").read_text(encoding="utf8"))
    if (meta.get("approved") is not True or meta.get("provider") in (None, "", "fixture")
            or meta.get("track") != track or meta.get("raw_sha256") != digest(raw)):
        raise ValueError(f"{track}: need a non-fixture approved receipt matching the raw WAV.")
    # Never copy arbitrary fields from an operator's sidecar to the browser.
    public = {k: meta[k] for k in ("approved", "provider", "track", "raw_sha256", "model", "timestamp",
                                    "prompt", "guide_sha256", "interaction_id") if k in meta}
    return raw, public


def sound_lists(track):
    if track in ("remix-1", "remix-2"):
        chapters = dict.fromkeys(s["channel"] for s in MEDLEYS[track]["sections"])
        return dict(cues=[cue for ch in chapters for cue in BANKS[ch]], practiceCues=[])
    if track == "final-remix":
        return dict(cues=FINAL_CUES, practiceCues=[])
    return dict(cues=BANKS.get(track, CHAPTER_CUES),
                practiceCues=[] if track == "m1-transition" else BANKS["ui"])


def pack_effects(work, clips):
    """Index the exact same PCM as the lazy-loaded one-shots, in stereo frames."""
    entries = {}
    path = work / "sfx.wav"
    with wave.open(str(path), "wb") as bank:
        bank.setparams((2, 2, RATE, 0, "NONE", "PCM"))
        for name in CUES:
            with wave.open(str(clips[name]), "rb") as source:
                if source.getparams()[:3] != (2, 2, RATE):
                    raise ValueError(f"{name}: expected stereo 48 kHz PCM16")
                frames = source.getnframes()
                entries[name] = dict(startFrame=bank.tell(), frames=frames)
                bank.writeframesraw(source.readframes(frames))
    save(work / "sfx-manifest.json", dict(file=path.name, sampleRate=RATE, channels=2,
                                          sha256=digest(path), cues=entries))


def publish_effects(work, tracks=None, *, destination=None):
    root = destination or PUBLIC
    installed = {key: root / "cues" / (key + ".wav") for key in CUES}
    out = work / "cues"
    if tracks:
        # Re-index the other channels directly from their installed PCM.
        # Never reprocess their voices or publish to their cue paths.
        selected = {key for track in tracks for key in BANKS[track]}
        build_cues(out, only=selected)
    else:
        build_cues(out)
    rendered = {clip.stem: clip for clip in out.glob("*.wav") if clip.stem in installed}
    missing = [key for key in BANKS["transitions"] if key not in rendered and not installed[key].exists()]
    if missing:
        # Shared pickups have no chapter or voice dependency. Older snapshots
        # do not contain them, even when all chapter clips are installed.
        fills = transitions()
        export_samples(work / "fills", {name: fills[name] for name in missing})
        rendered.update({name: work / "fills" / (name + ".wav") for name in missing})
    pack_effects(work, {**installed, **rendered})
    for key, cue in rendered.items():
        dest = installed[key]
        if not dest.exists() or digest(dest) != digest(cue):
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(cue, dest)
    shutil.copy2(work / "sfx.wav", root / "sfx.wav")
    shutil.copy2(work / "sfx-manifest.json", root / "sfx-manifest.json")
    affected = set(tracks or BARS)
    if tracks:
        affected.update(name for name, grid in MEDLEYS.items()
                        if any(s["channel"] in tracks for s in grid["sections"]))
        if set(tracks) & {"ch02", "ch06"}:
            affected.add("m1-transition")
    for track in affected:
        path = root / track / "manifest.json"
        if path.exists():
            meta = json.loads(path.read_text(encoding="utf8"))
            updated = {**meta, **sound_lists(track)}
            if updated != meta:
                save(path, updated)


def render_track(audio, dst, track):
    if track == "ch06":
        guide.check_pulse(audio)
    files = master(audio, dst / "main.wav", track_frames(track), blackout=track == "final-remix")
    if track not in MEDLEYS:
        files.update(master(audio, dst / "practice.wav", 4 * bar_frames(track)))
    return files


PREVIEW_TRACKS = frozenset(PART3)
# Only a chart that has left the frozen grid can replace its archived take with a preview.
PILOTS = frozenset(track for track in NEW_GRIDS if track_bpm(track) != 150)


def guard_previews(tracks, provider="fixture"):
    # Validate the whole batch before rendering and again before publishing.
    pilots = provider == "guide" and tracks and set(tracks) <= PILOTS
    if not tracks or not (pilots or set(tracks) <= PREVIEW_TRACKS):
        raise ValueError("Select explicit PART 3 previews or variable-tempo guide tracks")
    for track in tracks:
        folder = PUBLIC / track
        if folder.resolve() != PUBLIC.resolve() / track:
            raise ValueError(f"{track}: redirected preview destination")
        for name in ("main.wav", "main.ogg", "practice.wav", "manifest.json", "tempoMap.json", "audio_provenance.json"):
            target = folder / name
            if target.is_symlink() or (target.exists() and target.stat().st_nlink > 1):
                raise ValueError(f"{track}: linked preview file")
        receipt = folder / "audio_provenance.json"
        if receipt.is_file():
            info = json.loads(receipt.read_text(encoding="utf8"))
            # The first pilot preview may replace only the archived 150 BPM take.
            # Never overwrite a subsequent live arrangement with a guide.
            if pilots and isinstance(info, dict) and info.get("provider") == "lyria4":
                source, sha = guide.medley_source(track)
                if source.parent != folder and digest(folder / "main.wav") == sha:
                    continue
            if not isinstance(info, dict) or info.get("provider") not in ("fixture", "guide"):
                raise ValueError(f"{track}: refusing to overwrite a live master")
        elif any((folder / name).exists() for name in ("main.wav", "main.ogg", "practice.wav")):
            raise ValueError(f"{track}: refusing to replace audio without provenance")


def build(provider, release, work, tracks=None, publish_remix1=False, publish_preview=False):
    if provider == "synthetic" and tracks != ["ch06"]:
        raise ValueError("Publish the synthetic studio preview with --tracks ch06")
    if publish_preview:
        if provider not in ("fixture", "guide") or publish_remix1 or release:
            raise ValueError("--publish-preview is for offline previews only")
        guard_previews(tracks, provider)
    if publish_remix1:
        if provider != "fixture" or tracks != ["remix-1"] or release:
            raise ValueError("--publish-remix1 requires --provider fixture --tracks remix-1")
        folder = PUBLIC / "remix-1"
        if any((folder / name).exists() for name in ("main.wav", "main.ogg")):
            receipt_path = folder / "audio_provenance.json"
            receipt = json.loads(receipt_path.read_text(encoding="utf8")) if receipt_path.exists() else {}
            if receipt.get("provider") != "fixture":
                raise ValueError("Refusing to replace a live remix with a fixture")
    if release and provider != "cached":
        raise ValueError("Release rejects fixture and unapproved output. Use --provider cached --release.")
    if provider == "lyria4" and tracks and "final-remix" in tracks:
        raise ValueError("FINAL REMIX is offline only. Use --medley-final.")
    if provider != "cached":
        selected = [t for t in BARS if t != "final-remix"] if provider == "lyria4" and not tracks else tracks
        guide.prepare(work, selected)
    staged = work / "public"
    staged.mkdir(exist_ok=True)
    if tracks is None:
        publish_effects(work, destination=staged)
    for track, bars in BARS.items():
        if (tracks is not None and track not in tracks) or (provider == "lyria4" and track == "final-remix"):
            continue
        dst = staged / track
        dst.mkdir()
        sketch = work / f"{track}-guide.wav"
        if provider == "guide":
            existing = PUBLIC / track / "audio_provenance.json"
            if not publish_preview and (tracks != ["final-remix"] or ((PUBLIC / track / "main.wav").exists() and
                (not existing.exists() or json.loads(existing.read_text(encoding="utf8")).get("provider") != "guide"))):
                raise ValueError("Guide preview cannot overwrite live arrangements")
            receipt = dict(provider="guide", approved=False, track=track,
                           bpm=track_bpm(track), source=f"Original {bars}-bar synth guide preview", guide_sha256=digest(sketch))
            files = render_track(sketch, dst, track)
        elif provider in ("fixture", "synthetic"):
            receipt = dict(provider=provider, approved=False, track=track,
                           source="Sound instrumental edits" if track in ("ch02", "m1-transition") else "Original synth guide",
                           guide_sha256=digest(sketch))
            files = render_track(sketch, dst, track)
        else:
            try:
                raw, receipt = approved(track) if provider == "cached" else lyria.generate(sketch, track)
                audio, receipt["analysis"] = align(raw, track, work)
                guide.shape(audio, track)
                files = render_track(audio, dst, track)
            except (OSError, HTTPException, ValueError, KeyError, TypeError, IndexError, AttributeError) as exc:
                if track != "ch06" or provider != "lyria4":
                    raise
                # No response text, headers, request contents or local configuration in logs.
                print(f"CH.03 Lyria unavailable or failed QC ({type(exc).__name__}). Using marching pop guide.")
                receipt = dict(provider="guide", approved=False, track=track,
                               fallback_from="lyria4", guide_sha256=digest(sketch))
                files = render_track(sketch, dst, track)
        if track == "ch02" and provider == "lyria4":
            old = PUBLIC / track / "main.wav"
            if old.exists() and guide.masking_db(dst / "main.wav") >= guide.masking_db(old):
                raise ValueError("CH.02 bridge failed straight beat-four masking comparison")
        for name in files:
            files[name]["sha256"] = digest(dst / name)
        save(dst / "audio_provenance.json", receipt)
        if (track in MEDLEYS and (provider in ("guide", "lyria4") or publish_remix1)) or publish_preview or (
                track in PILOTS and provider == "lyria4"):
            guides = AUDIO / "guides"
            guides.mkdir(exist_ok=True)
            shutil.copy2(sketch, guides / sketch.name)
        save(dst / "tempoMap.json", {"ppq": 480, "segments": [{"beat": 0, "bpm": track_bpm(track)}]})
        save(dst / "manifest.json", dict(track=track, sampleRate=RATE, bars=bars,
                                         key="D Major / B Minor" if track in MEDLEYS or track == "ch06" else
                                             "D Major" if track in NEW_GRIDS else "B minor",
                                         practiceBars=0 if track in MEDLEYS else 4,
                                         files=files, **sound_lists(track),
                                         **({"chunks": export_chunks(dst)} if track == "final-remix" else {})))
    if publish_preview:
        guard_previews(tracks, provider)
        for track in tracks:
            shutil.copytree(staged / track, PUBLIC / track, dirs_exist_ok=True)
    else:
        destination = AUDIO / "fixture-build" if provider == "fixture" and not publish_remix1 else PUBLIC
        shutil.copytree(staged, destination, dirs_exist_ok=True)


def export_chunks(dst):
    chunks = []
    with wave.open(str(dst / "main.wav"), "rb") as master_wav:
        for i in range(len(FINAL["sections"])):
            start = master_wav.tell()
            frames = master_wav.readframes(CHUNK_FRAMES)
            name = f"chunk-{i:02d}.wav"
            with wave.open(str(dst / name), "wb") as out:
                out.setparams((2, 2, RATE, 0, "NONE", "PCM"))
                out.writeframes(frames)
            with wave.open(str(dst / name), "rb") as part:
                if part.getnframes() != CHUNK_FRAMES or part.readframes(CHUNK_FRAMES) != frames:
                    raise ValueError(f"{name}: PCM mismatch")
            chunks.append(dict(file=name, startFrame=start, frames=CHUNK_FRAMES, sha256=digest(dst / name)))
        if master_wav.readframes(1):
            raise ValueError("Unchunked samples at end of master")
    return chunks


def publish_files(dst, live):
    """Replace via siblings for Windows ACL inheritance. Publish the index last."""
    for path in sorted(dst.iterdir(), key=lambda p: p.name == "manifest.json"):
        target = live / path.name
        if target.is_file() and digest(target) == digest(path):
            continue
        with tempfile.NamedTemporaryFile(dir=live, delete=False) as staged:
            temp = Path(staged.name)
        try:
            shutil.copyfile(path, temp)
            temp.chmod(0o644)
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)


def check_pocket_balance(path, original, edit):
    track = path.parent.name
    before, old = guide.pocket_balance(decode(original), track, edit)
    after, new = guide.pocket_balance(decode(path), track, edit)
    print(f"{track}/{path.name}: contrast {before:.2f} -> {after:.2f} dB, "
          f"stronger competing beats {old} -> {new} of {len(edit['beats'])}")
    if not after > before:
        raise ValueError(f"{path} failed Pattern C masking comparison")


def check_pocket_revision(live, original, dst, receipt):
    if all(digest(live / p.name) in (digest(original / p.name), digest(p)) for p in dst.iterdir()):
        return
    # Migrate the previous fixed-gain render only for the same parent and edit.
    previous = json.loads((live / "audio_provenance.json").read_text(encoding="utf8"))
    if previous.get("post_processing", {}).pop("makeupDb", None) is None or previous != receipt:
        raise ValueError(f"Refusing to replace another revision: {live.name}")
    installed = json.loads((live / "manifest.json").read_text(encoding="utf8"))
    expected = json.loads((original / "manifest.json").read_text(encoding="utf8"))
    for name in ("main.wav", "main.ogg"):
        if digest(live / name) != installed["files"][name]["sha256"]:
            raise ValueError(f"Live master mismatch: {live.name}/{name}")
        installed["files"][name] = expected["files"][name]
    if installed != expected:
        raise ValueError(f"Live manifest mismatch: {live.name}")


def polish_pockets(work):
    """Render both edits from immutable pre-polish WAVs, never the last export."""
    tracks = ("ch02", "sebae")
    archive = ROOT / ".work/m8-audio-backup"
    for track in tracks:
        live, original = PUBLIC / track, archive / track
        if live.resolve() != PUBLIC.resolve() / track:
            raise ValueError("Redirected live master: " + track)
        if not original.exists():
            shutil.copytree(live, original)
        meta = json.loads((original / "manifest.json").read_text(encoding="utf8"))
        receipt = json.loads((original / "audio_provenance.json").read_text(encoding="utf8"))
        if (receipt["track"] != track or receipt["provider"] != "lyria4" or "parent_sha256" in receipt
                or meta["bars"] != BARS[track] or meta["sampleRate"] != RATE):
            raise ValueError("Expected the original live master: " + track)
        for name, record in meta["files"].items():
            if digest(original / name) != record["sha256"]:
                raise ValueError(f"Archive mismatch: {track}/{name}")

        dst = work / track
        dst.mkdir()
        pcm = decode(original / "main.wav")
        if len(pcm) != track_frames(track):
            raise ValueError(f"{track}: archive tempo differs from the current chart")
        edit = guide.pattern_c_pockets(pcm, track)
        if len(edit["beats"]) != (8 if track == "ch02" else 32):
            raise ValueError("Pattern C grid changed: " + track)
        # Keep the stereo edits in float until the final PCM16 quantization.
        raw = work / (track + ".f32")
        pcm.astype("<f4").tofile(raw)
        shaped = raw.with_suffix(".wav")
        ff("-f", "f32le", "-ar", RATE, "-ac", 2, "-i", raw, "-c:a", "pcm_f32le", shaped)
        files = master(shaped, dst / "main.wav", track_frames(track))
        receipt.update(parent_sha256=meta["files"]["main.wav"]["sha256"],
                       post_processing=dict(edit="Pattern C zero-phase high shelf", **edit))
        for name, info in files.items():
            check_pocket_balance(dst / name, original / name, edit)
            meta["files"][name] = dict(**info, sha256=digest(dst / name))
        save(dst / "audio_provenance.json", receipt)
        save(dst / "manifest.json", meta)
        check_pocket_revision(live, original, dst, receipt)

    for track in tracks:
        publish_files(work / track, PUBLIC / track)


def medley_final(work):
    """Publish only FINAL, after verifying the edit, chunks and old archive."""
    track = "final-remix"
    live = PUBLIC / track
    dst = work / track
    dst.mkdir()
    raw = work / "final-remix-guide.wav"
    receipt = guide.final_medley(raw)
    files = render_track(raw, dst, track)
    for name in files:
        files[name]["sha256"] = digest(dst / name)
    chunks = export_chunks(dst)
    save(dst / "audio_provenance.json", dict(provider="lyria4-medley", model="lyria-4", approved=False,
         track=track, guide_sha256=digest(raw), bpm=FINAL["bpm"], closing=FINAL["closing"], **receipt))
    save(dst / "tempoMap.json", {"ppq": 480, "segments": [{"beat": 0, "bpm": FINAL["bpm"]}]})
    save(dst / "manifest.json", dict(track=track, sampleRate=RATE, bars=FINAL["bars"], practiceBars=0,
         key="D Major / B Minor", files=files, chunks=chunks, **sound_lists(track)))
    if live.resolve() != PUBLIC.resolve() / track:
        raise ValueError("Refusing redirected FINAL destination")
    if (live / "main.wav").exists():
        old = json.loads((live / "manifest.json").read_text(encoding="utf8"))
        if old["bars"] == 60:
            archive = ROOT / ".work/m6-final-archive"
            if not archive.exists():
                shutil.copytree(live, archive)
            if any(digest(f) != digest(archive / f.name) for f in live.iterdir() if f.is_file()):
                raise ValueError("Old FINAL archive mismatch")
    live.mkdir(exist_ok=True)
    publish_files(dst, live)
    print(f"{len(chunks)} lossless chunks, {CHUNK_FRAMES} frames each, PCM verified")


def splice_transition(work):
    """Use the published studio PCM unchanged after the four-bar channel cut."""
    track = "m1-transition"
    dst = work / track
    dst.mkdir()
    (intro, intro_sha), (studio, studio_sha) = [guide.medley_source(t) for t in ("ch02", "ch06")]
    prefix = decode(intro)[:4*BAR].copy()
    prefix[-192:] *= np.linspace(1, 0, 192)[:, None]
    wav(dst / "main.wav", np.vstack((prefix, decode(studio))) * (32768/32767))
    ff("-i", dst / "main.wav", "-c:a", "libvorbis", "-q:a", "7", dst / "main.ogg")
    meta = json.loads((PUBLIC / track / "manifest.json").read_text(encoding="utf8"))
    for name in ("main.wav", "main.ogg"):
        path = dst / name
        meta["files"][name] = dict(**check(path, BARS[track]*BAR), sha256=digest(path))
    meta.update(bars=BARS[track], **sound_lists(track))
    save(dst / "manifest.json", meta)
    save(dst / "audio_provenance.json", dict(provider="local-splice", track=track, approved=False,
                                              cut_frame=4*BAR, sources=[intro_sha, studio_sha]))
    shutil.copytree(dst, PUBLIC / track, dirs_exist_ok=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--provider", choices=["fixture", "guide", "synthetic", "lyria4", "cached"], default="fixture")
    cli.add_argument("--publish-remix1", action="store_true")
    cli.add_argument("--publish-preview", action="store_true", help="Publish selected PART 3 previews or pilot guides")
    cli.add_argument("--release", action="store_true")
    cli.add_argument("--sfx-only", "--effects", action="store_true")
    cli.add_argument("--tts", action="store_true", help="Cache NPC voices and publish only effects")
    cli.add_argument("--tracks", nargs="+", choices=list(BARS))
    cli.add_argument("--splice-transition", action="store_true")
    cli.add_argument("--medley-final", action="store_true", help="Rebuild only FINAL from 150 BPM sources offline")
    cli.add_argument("--polish-pockets", action="store_true", help="Back up and polish CH.02 and Sebae mains offline")
    args = cli.parse_args()
    if args.polish_pockets and (args.provider != "fixture" or args.tracks or args.release or args.publish_preview
                                or args.publish_remix1 or args.tts or args.sfx_only or args.splice_transition or args.medley_final):
        cli.error("--polish-pockets runs independently")
    if args.medley_final and (args.provider != "fixture" or args.tracks or args.release or args.publish_preview
                             or args.publish_remix1 or args.tts or args.sfx_only or args.splice_transition):
        cli.error("--medley-final runs independently")
    if args.publish_preview and (args.tts or args.sfx_only or args.splice_transition or args.publish_remix1):
        cli.error("--publish-preview runs independently")
    if args.tts and (args.provider != "fixture" or args.splice_transition or args.sfx_only or args.release or args.publish_remix1):
        cli.error("--tts runs independently and publishes effects only")
    if args.publish_remix1 and (args.tracks != ["remix-1"] or args.provider != "fixture" or args.release):
        cli.error("--publish-remix1 needs --provider fixture --tracks remix-1")
    if args.splice_transition and (args.release or args.tracks or args.sfx_only):
        cli.error("--splice-transition runs independently")
    if (args.sfx_only or args.tts) and (args.release or args.provider != "fixture" or args.publish_remix1
                                      or any(t not in BANKS or t in MEDLEYS for t in args.tracks or [])):
        cli.error("Select standalone cue banks only for --sfx-only or --tts")
    if args.release and args.tracks:
        cli.error("Release requires the full approved set")
    try:
        with tempfile.TemporaryDirectory(dir=ROOT if args.medley_final else AUDIO) as scratch:
            if args.polish_pockets:
                polish_pockets(Path(scratch))
            elif args.medley_final:
                medley_final(Path(scratch))
            elif args.splice_transition:
                splice_transition(Path(scratch))
            elif args.tts or args.sfx_only:
                if args.tts:
                    selected = {key for track in args.tracks for key in BANKS[track]} if args.tracks else None
                    voices.generate_defaults(AUDIO, only=selected)
                publish_effects(Path(scratch), args.tracks)
            else:
                build(args.provider, args.release, Path(scratch), args.tracks, args.publish_remix1, args.publish_preview)
    except (OSError, ValueError, KeyError) as error:
        message = str(error)
        if args.tts:
            cue = next((name for name in voices.MANIFEST if str(error).startswith(name+":")), "NPC voices")
            message = cue + " failed. Check configuration, access and takes."
        elif args.provider == "lyria4" and ("Set " in message or isinstance(error, KeyError)):
            message = "Lyria configuration unavailable"
        cli.exit(1, f"Audio build failed: {message}\n")
