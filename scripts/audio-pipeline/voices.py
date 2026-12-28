"""Offline voice selection and mixing. Only generate_defaults makes requests."""
import base64
from dataclasses import dataclass
from http.client import HTTPException
import json
import math
from pathlib import Path
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np

from common import AUDIO, RATE, decode, fade, ff, wav
from lyria import api_key

MODEL = "gemini-3.8-flash-tts"
PERSONAS = {
    "Kore": "단호하고 친절한 방송국 진행자. 밝고 또렷한 큐 사인.",
    "Charon": "차분하고 정확한 모션 캡처 보정 안내 시스템.",
    "Puck": "발랄하고 장난기 많은 작은 마스코트 관객.",
    "CLOVA": "한국어 치즈 후원 알림을 읽는 중립적인 합성 안내 음성. 높낮이 변화는 작게, 무표정하고 정중하게, 자음과 어미를 또렷하게. 감탄하거나 연기하지 말고 평소 음높이를 유지하세요.",
}


@dataclass(frozen=True)
class VoiceCue:
    voice: str
    text: str
    ms: int = 320
    choir: bool = False


CALM = {
    "cue_ch03_west_calm": VoiceCue("Kore", "서부네요!", 640),
    "cue_ch03_east_calm": VoiceCue("Kore", "동부네요!", 640),
}
MANIFEST = {
    **CALM,
    "cue_ch03_climb_dragon": VoiceCue("Kore", "용띠는?", 520),
    "cue_ch03_climb_tiger": VoiceCue("Kore", "호랑이띠는?", 560),
    "react_bongpang_complete": VoiceCue("Kore", "포장 완료!", 490),
    "react_bongpang_college": VoiceCue("Puck", "대학 가자!", 580),
    "react_ch10_giteuk": VoiceCue("Puck", "기특해!", 520, True),
    "cue_ch11_vibrato": VoiceCue("Charon", "고음!", 310),
    "react_ch02_phrase_clear": VoiceCue("Puck", "와!", 280, True),
    "react_ch03_blue": VoiceCue("Puck", "올 블루!", 360, True),
    "cue_ch06_walk_call": VoiceCue("Charon", "걷기!"),
    "cue_ch06_once_more": VoiceCue("Charon", "한 번 더!", 350),
    "hit_ch06_complete": VoiceCue("Charon", "보정 완료!", 580),
    "hit_ch07_mine_boom": VoiceCue("Puck", "와아!", 350, True),
    "hit_ch05_imcha": VoiceCue("Kore", "잉쨔!"),
    "hit_ch05_yeongcha": VoiceCue("Kore", "영차!"),
    "hit_ch12_stamp": VoiceCue("Kore", "반려!"),
    "hit_ch12_encore": VoiceCue("Kore", "무사고 일일차! 라바!", 1650),
    "cue_ch05_dono_1": VoiceCue("CLOVA", "오늘 처음 왔어요!", 720),
    "cue_ch05_dono_2_v2": VoiceCue("CLOVA", "감기 조심하세요!", 720),
    "cue_ch05_meal": VoiceCue("CLOVA", "식사는 하셨나요?", 720),
    "hit_ch05_cringe_1": VoiceCue("Kore", "으악!", 230),
    "hit_ch05_cringe_2": VoiceCue("Kore", "양지 싫어!", 470),
    "cue_ch05_slip_1": VoiceCue("CLOVA", "초면인데 뿌뿌 주세요!", 740),
    "cue_ch05_slip_2": VoiceCue("CLOVA", "뉴비인데 엠포즈 해주세요!", 780),
    "react_ch03_boarded": VoiceCue("Kore", "서부 탑승!", 520),
}

def synthesize(spec):
    persona = ("눈부신 햇빛을 피해 움찔하는 장난스러운 여성 방송인. 짧고 경쾌한 코믹 리액션."
               if spec.text in ("으악!", "양지 싫어!") else PERSONAS[spec.voice])
    style = (persona + " 한국어 리듬 게임의 독창적인 NPC. 실제 인물이나 기존 캐릭터를 모방하지 마세요. "
             f"즉시 시작해 {spec.ms}밀리초 안에 자연스럽고 빠르게 한 번만 발음하세요. 음악, 효과음, 잔향 없이.")
    if spec in CALM.values():
        style = ("편안하고 상냥한 한국어 방송 진행자. 실제 인물이나 기존 캐릭터를 모방하지 마세요. "
                 "첫 두 음절의 방향을 또렷하게 강조하고 서두르지 말고 자연스럽게 말끝을 풀어 주세요. "
                 "바로 시작해 네 음절을 약 620밀리초에 한 번만 발음하세요. 음악, 효과음, 잔향 없이.")
    body = {
        "model": MODEL,
        "input": [{"type": "user_input", "content": [{
            "type": "text", "text": spec.text,
            "annotations": [{"type": "speech_metadata", "style": style}]
        }]}],
        "response_format": {"type": "audio", "mime_type": "audio/wav"},
        "generation_config": {"speech_config": [{"voice": "Kore" if spec.voice == "CLOVA" else spec.voice}]}
    }
    request = Request("https://generativelanguage.googleapis.com/v1beta/interactions",
                      data=json.dumps(body).encode(), headers={
                          "Content-Type": "application/json", "x-goog-api-key": api_key()})
    try:
        with urlopen(request, timeout=90) as response:
            reply = json.load(response)
        chunks = [p["data"] for step in reply["steps"] if step["type"] == "model_output"
                  for p in step["content"] if p.get("type") == "audio" and p.get("data")]
        data = base64.b64decode(chunks[-1], validate=True)
        if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
            raise ValueError()
        return data
    except HTTPError as exc:
        raise ValueError(f"Speech request failed (HTTP {exc.code})") from None
    except (HTTPException, OSError, IndexError, TypeError, ValueError, KeyError, AttributeError):
        raise ValueError("Speech request failed or returned invalid WAV data") from None


def resolve(cue_id, root=AUDIO):
    name = cue_id + ".wav"
    override = root / "voice-overrides" / name
    if override.is_file():
        return override
    # Older local caches may still contain the retired beat-by-beat takes.
    default = root / "voice-defaults" / name
    if cue_id in MANIFEST and default.is_file():
        return default
    return None


def generate_defaults(root=AUDIO, *, only=None):
    # Cache dry takes. Failed runs resume without paying for completed lines.
    folder = root / "voice-defaults"
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        for name, spec in MANIFEST.items():
            if only is not None and name not in only:
                continue
            dest = folder / (name + ".wav")
            if dest.exists():
                continue
            try:
                path = Path(tmp) / dest.name
                raw = None
                for attempt in range(4):
                    try:
                        raw = synthesize(spec)
                        break
                    except ValueError as err:
                        if attempt == 3 or ("429" not in str(err) and "503" not in str(err) and "500" not in str(err)):
                            raise
                        time.sleep(15 * (attempt + 1))
                path.write_bytes(raw)
                samples = decode(path)
                if len(samples) > 12*RATE or not np.any(abs(samples) > .006):
                    raise ValueError("Empty or oversized take")
                wav(path, samples)
                process_voice(path, name)
                path.replace(dest)
                time.sleep(3.5)
            except (ValueError, OSError) as exc:
                raise ValueError(f"{name}: {exc}") from None
            print("Cached NPC take", name)


def sidecar(path, cue_id):
    spec = MANIFEST.get(cue_id)
    # Preserve short response windows for recordings without a default take.
    limit = spec.ms if spec else {"hit_ch02_perfect_2": 175, "react_ch04_pass": 285}.get(cue_id, 320)
    defaults = dict(onsetMs=0, pitchSemitones=0, gainDb=0, maxDurationMs=limit)
    bounds = dict(onsetMs=(0,60000), pitchSemitones=(-12,12), gainDb=(-24,12), maxDurationMs=(55,60000))
    meta = path.with_suffix(".json")
    if meta.exists():
        data = json.loads(meta.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict) or data.keys()-defaults.keys():
            raise ValueError(f"{cue_id}: invalid voice sidecar fields")
        for name,value in data.items():
            low,high = bounds[name]
            if type(value) not in (int,float) or not math.isfinite(value) or not low <= value <= high:
                raise ValueError(f"{cue_id}: invalid {name}")
            defaults[name] = value
    defaults["maxDurationMs"] = min(limit, defaults["maxDurationMs"])
    return defaults


def onset_frame(samples):
    # The loudest syllable may come last. Measure the first audible 1 ms.
    energies = np.convolve(np.mean(samples**2, axis=1), np.ones(48)/48, "valid")
    frames = np.flatnonzero(energies >= 10**(-45/10))
    if not len(frames):
        raise ValueError("No audible voice above -45 dB RMS")
    return int(frames[0])


def _read(path, filters):
    pcm = ff("-i",path,"-vn","-af",filters,"-ar",RATE,"-ac",2,"-f","f32le","-").stdout
    return np.frombuffer(pcm, "<f4").reshape(-1,2).copy()


def _choir(samples):
    # Keep the first consonant centered in time and spread three registers.
    out = np.zeros_like(samples)
    for semitones,pan in [(2,-.65),(3,0),(5,.65)]:
        positions = np.arange(len(samples)) * 2**(semitones/12)
        for i,ch in enumerate(samples.T):
            out[:,i] += (1+pan*(2*i-1))*np.interp(positions,np.arange(len(ch)),ch,right=0)
    return out/3


def process_voice(path, cue_id, settings=None):
    meta = sidecar(path, cue_id) if settings is None else settings
    cap = int(meta["maxDurationMs"] * 48)
    pitch = round(RATE * 2**(meta["pitchSemitones"]/12))
    chain = (f"atrim=start={meta['onsetMs']/1000:.6f}:duration=12,asetpts=PTS-STARTPTS,"
             f"aresample={RATE},asetrate={pitch},aresample={RATE},highpass=f=80,"
             "equalizer=f=2000:t=o:w=2:g=3,"
             "silenceremove=start_periods=1:start_duration=0.002:start_threshold=-45dB:"
             "start_silence=0.001:detection=rms:window=0.002")
    x = _read(path, chain)
    active = np.flatnonzero(abs(x).max(axis=1) > 10**(-45/20))
    if len(active) < 48 or not np.isfinite(x).all():
        raise ValueError(f"{cue_id}: silent or invalid clip")
    length = min(len(x), int(active[-1])+480)
    calm = cue_id in CALM and cap >= 600*48
    if length > cap or (calm and 310*48 <= length < 600*48):
        # Fit the whole phrase without shifting pitch or clipping its ending.
        ratio = length / (cap*.965)
        filters = [f"atrim=end_sample={length}"]
        while ratio > 2:
            filters.append("atempo=2")
            ratio /= 2
        filters.append(f"atempo={ratio:.8f}")
        x = _read(path, ",".join([chain,*filters]))
    else:
        x = x[:length]
    if not len(x):
        raise ValueError(f"{cue_id}: clip too short after compression")
    x = x[max(0,onset_frame(x)-24):][:cap]
    if calm and len(x) < 600*48:
        x = np.pad(x, ((0, 600*48-len(x)), (0, 0)))
    if MANIFEST.get(cue_id) and MANIFEST[cue_id].choir:
        x = _choir(x)
    if len(x) < 2640:
        x = np.pad(x, ((0,2640-len(x)),(0,0)))
    # Short calls cannot fill an EBU 400 ms block. Match active 10 ms RMS
    # before the per-take adjustment, with independent peak protection.
    power = (x[:len(x)//480*480].reshape(-1,480,2)**2).mean(axis=(1,2))
    rms = np.sqrt(power[power>power.max()*.01].mean())
    x *= min(.68/abs(x).max(), .092*10**(meta["gainDb"]/20)/rms)
    fade(x,24)
    x[-240:] *= np.linspace(1,0,240)[:,None]
    if not np.isfinite(x).all() or onset_frame(x) > 240:
        raise ValueError(f"{cue_id}: speech onset beyond 5 ms")
    return x
