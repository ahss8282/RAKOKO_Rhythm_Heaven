import { chapterAt, isTwoButton, LOCK_SECONDS, type Chart, type NoteKind, type Lane } from './ChartLinter'
import { TempoMap } from './TempoMap'

export const windows = {
  normal: { perfect: 75, good: 145 },
  hard: { perfect: 28, good: 55 },
}
export const scoring = {
  normal: { good: .65, clear: 75, label:'노말' },
  hard: { good: .50, clear: 85, label:'어려움' },
}
export const rankThresholds={S:98,A:90} as const
export const gradeThresholds=(difficulty:Difficulty)=>({B:scoring[difficulty].clear,...rankThresholds})
export function difficultyFor(value:unknown):Difficulty {
  return value==='hard'||value==='veteran'||value==='expert'?'hard':'normal'
}
export type Difficulty = keyof typeof windows
export interface Input { sec: number; down: boolean; lane?:Lane }
export type Grade = 'Perfect' | 'Good' | 'Miss'
export interface Verdict { index: number; kind: NoteKind; grade: Grade; deltaMs: number | null; sec: number; lane?:Lane; wrongLane?:boolean }
export interface Whiff { grade:'Whiff'; sec:number; nearMiss?:number; lane?:Lane }
export interface LateCatch { grade:'LateCatch'; index:number; sec:number }
export interface Replay { chart: Chart; difficulty: Difficulty; inputs: Input[]; offsetMs: number }
export const CHORD_SECONDS = .020
const EPS = 1e-7

export class InputOwnershipLock {
  private downOwner: number | undefined
  constructor(private readonly cuts: number[]) {}
  owner(sec: number) {
    return this.cuts.filter(t => t <= sec).length
  }
  acceptsTap(sec:number) {
    return !this.cuts.some(t => Math.abs(t - sec) <= LOCK_SECONDS + EPS)
  }
  accept(sec: number, down: boolean) {
    const inLock = !this.acceptsTap(sec)
    const owner = this.owner(sec)
    if (down) {
      if (this.downOwner !== undefined) return false
      this.downOwner = inLock ? -1 : owner
      return !inLock
    }
    const valid = !inLock && this.downOwner === owner
    this.downOwner = undefined
    return valid
  }
}

// The controller, completion sound and stage all consume these scored rows.
// A tapped rest is a fault. An untouched rest has no row.
export function cleared(chart:Chart, rows:readonly Verdict[], start=0, end=chart.length) {
  const targets=chart.notes.flatMap((note,i)=>note.beat>=start && note.beat<end && note.kind!=='rest' ? [i] : [])
  return targets.length>0 && rows.length===targets.length && rows.every((row,i)=>
    row.index===targets[i] && row.kind===chart.notes[row.index].kind && row.grade!=='Miss')
}

export class Judgement {
  readonly results: Verdict[] = []
  readonly inputs: Input[] = []
  readonly times: number[]
  readonly lock: InputOwnershipLock
  readonly done = new Set<number>()
  readonly skipped = new Set<number>()
  private readonly map: TempoMap
  private readonly limits
  private activeRelease = -1
  private recovery?: { start:number; release:number; until:number }
  private cursor = 0
  private lastPress?:Input
  constructor(readonly chart: Chart, readonly difficulty: Difficulty, readonly offsetMs = 0) {
    const map = this.map = new TempoMap(chart.tempo)
    this.times = chart.notes.map(n => map.beatToSec(n.beat))
    this.lock = new InputOwnershipLock(chart.cuts.map(b => map.beatToSec(b)))
    this.limits = windows[difficulty]
  }
  get holding() { return this.activeRelease >= 0 }
  private pairedRelease(start:number) {
    return this.chart.notes.findIndex((n,i)=>i>start && n.kind==='hold_release')
  }
  private mark(index: number, sec: number, grade: Grade, deltaMs: number | null, lane?:Lane, wrongLane=false) {
    this.done.add(index)
    if (index === this.activeRelease) this.activeRelease = -1
    const row:Verdict = { index, sec, grade, kind: this.chart.notes[index].kind, deltaMs }
    if(lane && lane!=='any') row.lane=lane
    if(wrongLane) row.wrongLane=true
    this.results.push(row)
    return row
  }
  // Finalize at the note deadline, never at the frame which happened to observe it.
  advance(sec: number) {
    while (this.cursor < this.times.length) {
      const index = this.cursor
      const deadline = this.times[index] + this.limits.good / 1000
      if (sec <= deadline + EPS) break
      this.cursor++
      const {kind}=this.chart.notes[index]
      if (this.done.has(index) || kind==='rest') continue
      if (kind==='hold_release' && this.activeRelease!==index) {
        // An unplayed pair costs one miss. Still resolve its end for practice.
        this.skipped.add(index)
        this.done.add(index)
        continue
      }
      this.mark(index, deadline, 'Miss', null)
      if(kind==='hold_start') {
        const release=this.pairedRelease(index)
        const until=this.map.beatToSec(this.chart.notes[release].beat-.35)
        this.recovery={start:index,release,until}
      }
    }
    if(this.recovery && sec>=this.recovery.until-EPS) this.recovery=undefined
  }
  input(sec: number, down: boolean, lane:Lane='any'): Verdict | Whiff | LateCatch | undefined {
    this.advance(sec)
    const input=lane==='any'?{sec,down}:{sec,down,lane}
    this.inputs.push(input)
    let chord=false
    if(down && !this.lock.acceptsTap(sec)) return
    if(down && lane!=='any' && isTwoButton(chapterAt(this.chart,this.map.secToBeat(sec)))) {
      const prior=this.lastPress
      this.lastPress=input
      chord=!!prior && prior.lane!==lane && Math.abs(sec-prior.sec)<=CHORD_SECONDS+EPS
      const last=this.results.at(-1)
      // Both orders of a chord own the same single note. Retain the original
      // timestamp so a replay, even at the late edge, gets the same verdict.
      if(chord && last && last.deltaMs!==null && Math.abs(sec-last.sec)<=CHORD_SECONDS+EPS) {
        if(last.grade!=='Miss') {
          last.grade='Miss'
          last.wrongLane=true
          last.lane=lane
        }
        return last
      }
    }
    // Only a real hold owns a release. Taps and whiffs cannot latch the next
    // key or pointer, even when the previous source is still physically down.
    if(!down && !this.lock.accept(sec,false)) return
    if(down && this.holding) return
    if(down && this.recovery) {
      if(!this.lock.accept(sec,true)) return
      const {start,release}=this.recovery
      this.activeRelease=release
      this.recovery=undefined
      // A latch is an input event, never a replacement verdict or free combo.
      return {grade:'LateCatch',index:start,sec}
    }
    let index = this.activeRelease
    if (down) {
      index = -1
      let best = this.limits.good + EPS
      for (let i = this.cursor; i < this.times.length; i++) {
        const delta = (this.times[i] - sec) * 1000
        if (delta > best) break
        if (this.done.has(i) || this.chart.notes[i].kind === 'hold_release') continue
        if (Math.abs(delta) <= best) { index = i; best = Math.abs(delta) }
      }
    }
    if (index === -1) {
      if (!down) return
      // A tap just beyond a deadline can change the timeout's animation,
      // never its score. Whiffs stay out of the scored verdict stream.
      const last=this.results.at(-1)
      const nearMiss=last?.grade==='Miss' && last.deltaMs===null &&
        last.kind==='tap' && sec-last.sec<=.11 ? last.index : undefined
      return { grade:'Whiff',sec,nearMiss,lane }
    }
    const error = (sec - this.times[index]) * 1000
    const {kind,minGapMs,lane:target='any'} = this.chart.notes[index]
    const wrongLane=target!=='any' && (lane!==target || chord)
    if(kind==='hold_start' && !this.lock.accept(sec,true)) return
    const rushed=minGapMs!==undefined && (sec-(this.results.at(-1)?.sec??-Infinity))*1000 < minGapMs-EPS
    const grade = wrongLane || rushed || kind === 'rest' || Math.abs(error) > this.limits.good + EPS ? 'Miss'
      : Math.abs(error) <= this.limits.perfect + EPS ? 'Perfect' : 'Good'
    if (kind === 'hold_start' && grade !== 'Miss')
      this.activeRelease = this.pairedRelease(index)
    return this.mark(index, sec, grade, Math.round(error * 1000) / 1000,lane,wrongLane)
  }
  score() {
    let perfect = 0, good = 0, miss = 0, combo = 0, best = 0
    for (const row of this.results) {
      if (row.grade === 'Miss') { miss++; combo = 0; continue }
      if (row.grade === 'Perfect') perfect++
      else good++
      best = Math.max(best, ++combo)
    }
    const total = perfect + good + miss
    const accuracy = total ? Math.round((perfect + scoring[this.difficulty].good * good) / total * 10000) / 100 : 0
    return { perfect, good, miss, combo, best, accuracy }
  }
  exportLog() {
    const { chart, difficulty, inputs, offsetMs, results } = this
    return JSON.stringify({ chart, difficulty, offsetMs, inputs, results, skipped:[...this.skipped], score: this.score() }, null, 2)
  }
  static replay(log: Replay) {
    const judge = new Judgement(log.chart, difficultyFor(log.difficulty), log.offsetMs)
    for (const event of log.inputs) judge.input(event.sec, event.down,event.lane)
    judge.advance(Infinity)
    return judge
  }
}
