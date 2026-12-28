export const PPQ = 480
export const onGrid = (beat: number) => Number.isSafeInteger(Math.round(beat * PPQ))
  && Math.abs(Math.round(beat * PPQ) - beat * PPQ) < 1e-7
export interface TempoPoint { beat: number; bpm: number }
interface Segment extends TempoPoint { sec: number }

export class TempoMap {
  static readonly PPQ = PPQ
  private readonly segments: Segment[] = []

  constructor(points: readonly TempoPoint[] = [{ beat: 0, bpm: 150 }]) {
    if (points[0]?.beat !== 0) throw Error('TempoMap must start at beat zero')
    let sec = 0, correction = 0
    for (const { beat, bpm } of points) {
      const prev = this.segments.at(-1)
      if (!Number.isFinite(bpm) || bpm <= 0 || !onGrid(beat) || (prev && beat <= prev.beat))
        throw Error('Invalid BPM, off-grid tick or inverted TempoMap')
      if (prev) {
        // Anchor each segment once with compensated summation. Never integrate frame deltas.
        const duration = (beat - prev.beat) * 60 / prev.bpm - correction
        const next = sec + duration
        correction = (next - sec) - duration
        sec = next
      }
      this.segments.push({ beat, bpm, sec })
    }
  }

  private at(value: number, key: 'beat' | 'sec') {
    let lo = 0, hi = this.segments.length
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1
      if (this.segments[mid][key] <= value) lo = mid
      else hi = mid
    }
    return this.segments[lo]
  }
  beatToSec(beat: number) {
    const s = this.at(beat, 'beat')
    return s.sec + (beat - s.beat) * 60 / s.bpm
  }
  secToBeat(sec: number) {
    const s = this.at(sec, 'sec')
    return s.beat + (sec - s.sec) * s.bpm / 60
  }
  beatToSample(beat: number, sampleRate = 48000) {
    return Math.round(this.beatToSec(beat) * sampleRate)
  }
}
