"""Read-only timing check. Run from the game root with NumPy and ffmpeg."""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / 'public/audio'
CHART = json.loads((ROOT / 'src/stages/ch06_patterns.json').read_text(encoding='utf8'))
MS = 48
PERIOD = 400
assert CHART['bpm'] == 150


def audio(name):
    with wave.open(str(AUDIO / (name+'.wav'))) as w:
        assert w.getparams()[:3] == (2, 2, 48000)
        return np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2).astype(float)/32768


def flux(x, ms, low, high):
    # Centered Hann STFT, 1 ms hop. Center the 4 ms difference too.
    n = ms*MS
    window = np.hanning(n)
    hz = np.fft.rfftfreq(n, 1/48000)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(x, (n//2, n//2-1)), n)[::MS]
    a = np.concatenate([np.abs(np.fft.rfft(f*window))[:, (hz>=low)&(hz<high)]
                        for f in np.array_split(frames, 64)])
    b = a**.68
    df = np.pad(np.maximum(0, b[4:]-b[:-4]).sum(axis=1), (2, 2))
    return df/np.percentile(df, 98)


def timing(x):
    power = np.convolve((x**2).mean(1), np.ones(MS)/MS, 'valid')
    return np.flatnonzero(power >= 10**(-45/10))[0]/MS, power[:30*MS].argmax()/MS, power.argmax()/MS


def events(field, grid, radius):
    index = grid[:, None]+np.arange(-radius, radius+1)
    peaks = np.where((index>=0)&(index<len(field)), field[index.clip(0,len(field)-1)], -1)
    return grid + peaks.argmax(axis=1)-radius


def lag(field, train):
    # Linear correlation with a zero-padded reference train. Include both half-beat competitors.
    padded = np.pad(field, 210)
    values = np.correlate(padded, train, 'valid')
    return values.argmax()-210


def measure(x):
    grid = np.arange(len(x)//MS//PERIOD)*PERIOD
    k = flux(x, 50, 30, 95)
    b = flux(x, 44, 95, 180)
    h = flux(x, 12, 2000, 14000)
    low = flux(x, 44, 30, 165)
    pulse = low+h
    loc = events(pulse, grid, 55)
    off = events(h, grid+200, 45)
    pos = events(h, grid, 55)
    sub = events(low, grid+200, 50)
    train = np.zeros_like(h)
    train[grid] = 1
    return dict(grid=grid, k=events(k,grid,55), b=events(b,grid,55), h=pos, loc=loc, off=off,
                strong=h[off]>h[pos], ratio=h[off]/h[pos], bass=low[sub]>low[events(low,grid,55)],
                bass_flux=b, pulse=pulse, train=train)


def timeline():
    """Absolute beats for the installed six-cycle chart, with no invented count-in on C."""
    calls, taps = {}, []
    for i, section in enumerate(CHART['sections']):
        base = i*CHART['length']
        spec = CHART['patterns'][section['pattern']]
        for name, slots in spec['calls'].items():
            for slot in slots:
                assert base+slot not in calls
                calls[base+slot] = name
        taps.extend(base+slot for slot in spec['taps'])
    assert len(taps) == len(set(taps)) == 36 and not set(taps).intersection(calls)
    return calls, taps


def report():
    main = audio('ch06/main').mean(1)
    practice = audio('ch06/practice').mean(1)
    sections, length = CHART['sections'], CHART['length']
    count = length*len(sections)
    calls, taps = timeline()
    assert count == 96 and len(main) == count*PERIOD*MS and len(practice) == length*PERIOD*MS
    m, p = measure(main), measure(practice)
    ogg = np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',
        str(AUDIO/'ch06/main.ogg'),'-ac','1','-ar','48000','-f','f32le','-']),'<f4')
    assert len(ogg) == len(main)

    def codec(i):
        n = i*PERIOD*MS
        return np.correlate(ogg[n-480:n+5280],main[n:n+4800],'valid').argmax()-480

    def delta(d):
        return d['loc']-d['grid']

    hits = ['hit_ch06_'+mode+'_'+side for mode in ('step','curtain') for side in ('l','r')]
    names = dict.fromkeys([*calls.values(), 'hit_ch06_npose', *hits, 'hit_ch06_complete'])
    samples = {name:audio('cues/'+name) for name in names}
    sfx = {name:timing(x) for name,x in samples.items()}
    train = np.zeros(count*PERIOD)
    for beat,name in calls.items():
        train[beat*PERIOD+round(sfx[name][0])] = 1
    walk = np.isin(np.arange(count)%length, CHART['patterns']['A']['taps'])
    slope = np.polyfit(np.arange(count),delta(m),1)[0]
    receipt = json.loads((AUDIO/'ch06/audio_provenance.json').read_text(encoding='utf8'))
    source = receipt.get('model', receipt['provider'])
    if 'analysis' in receipt:
        analysis = receipt['analysis']
        source += f" · 원본 {analysis['bpm']:.2f} BPM · onsetFrame {analysis['onsetFrame']}"
    once = 'cue_ch06_once_more'
    duration = len(samples[once])/MS
    lines = [f"""# CH.03 분명히 N포즈입니다 · 박자 진단

{source} · {CHART['bpm']} BPM · {count//4}마디 · {count}박 · {len(main)/48000:.3f}초 · 입력 {len(taps)}회
연습은 {length}박, {len(practice)/48000:.3f}초입니다. 박 번호는 0부터 시작합니다.

- 정박 결합 피크의 평균 오차는 본편 {delta(m).mean():+.2f} ms, 연습 {delta(p).mean():+.2f} ms입니다. 양수는 기준보다 늦은 시점입니다.
- 정박 교차상관 시차는 본편 {lag(m['pulse'],m['train']):+d} ms, 연습 {lag(p['pulse'],p['train']):+d} ms입니다. 호출음의 실제 시작점을 반영한 시차는 {lag(m['pulse'],train):+d} ms입니다.
- 본편 오차 추세는 박당 {slope:+.4f} ms입니다. WAV와 OGG의 1·48·95박 시차는 각각 {' / '.join(str(codec(i)) for i in (1,48,95))} 샘플입니다.
- 정박보다 강한 엇박은 타악 {m['strong'].sum()}/{count}회, 저역 {m['bass'].sum()}/{count}회입니다. 걷기 구간에서 타악 엇박이 더 강한 경우는 {m['strong'][walk].sum()}/{walk.sum()}회입니다.
- 한 번 더! 호출은 {'·'.join(str(b) for b,name in calls.items() if name==once)}박입니다. 길이는 {duration:.2f} ms로 다음 띵까지 {PERIOD-duration:.2f} ms 남습니다. 350 ms 기준 {'통과' if duration<=350 else '초과'}.

## 사이클별 결과

| 회차 | 패턴 | 시작 박 | 입력 박 | 결합 평균 ms | 걷기 타악 최대 오차 ms | 걷기 엇박/정박 최대 비율 |
|---:|---|---:|---|---:|---:|---:|"""]
    for i, section in enumerate(sections):
        base = i*length
        label = section['pattern'] + (' 커튼' if section.get('curtain') else ' 피날레' if section.get('finale') else '')
        targets = '·'.join(str(t) for t in taps if base<=t<base+length)
        steps = np.flatnonzero(walk & (np.arange(count)//length==i))
        error = abs(m['h'][steps]-m['grid'][steps]).max()
        lines.append(f"| {i+1} | {label} | {base} | {targets} | {delta(m)[base:base+length].mean():+.2f} | "
                     f"{error} | {m['ratio'][steps].max():.3f} |")
    lines.append("""
## 효과음

파일 시작부터 1 ms RMS 창이 −45 dBFS를 처음 넘는 시점과 최대 시점을 측정했습니다. 기기의 출력 지연은 포함하지 않습니다.

| 효과음 | 길이 ms | 첫 유효 창 ms | 첫 30 ms 내 최대 | 전체 최대 |
|---|---:|---:|---:|---:|""")
    for name,(start,edge,peak) in sfx.items():
        lines.append(f"| {name} | {len(samples[name])/MS:.2f} | {start:.2f} | {edge:.2f} | {peak:.2f} |")
    lines.append("""
## 박별 온셋 추정 시각

48 kHz 스테레오 평균에 중심 정렬 Hann 창을 적용해 1 ms마다 4 ms 간격의 양의 스펙트럼 변화량을 측정했습니다. 킥은 30–95 Hz, 베이스는 95–180 Hz, 타악은 2–14 kHz입니다. 결합 피크는 30–165 Hz와 타악 대역을 각각 98백분위로 정규화한 합에서 구합니다. 다른 악기와 분석 창 길이도 추정값에 영향을 줍니다.

| 박 | 기준 ms | 호출 또는 입력 | 킥 / 베이스 / 타악 ms | 본편 결합 Δ ms | 연습 결합 Δ ms |
|---:|---:|---|---:|---:|---:|""")
    for i in range(count):
        action = 'A' if i in taps else calls.get(i,'—')
        trial = f"{delta(p)[i]:+d}" if i<length else '—'
        lines.append(f"| {i} | {PERIOD*i} | {action} | {m['k'][i]} / {m['b'][i]} / {m['h'][i]} | "
                     f"{delta(m)[i]:+d} | {trial} |")
    return '\n'.join(lines)+'\n'


if __name__ == '__main__':
    destination = ROOT/'test-results/ch03-sync-audit.md'
    destination.parent.mkdir(exist_ok=True)
    destination.write_text(report(),encoding='utf8')
    print(destination)
