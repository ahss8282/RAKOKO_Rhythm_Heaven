import type { Chart } from '../engine/ChartLinter'
import { cycleEvents } from '../engine/CycleGrid'
import { buildCycles } from './Cycles'
import { bpm, length, patterns } from './ch06_patterns.json'

type Calibration = keyof typeof patterns
export const CUT = 16
export const {main:ch06,steps:ch06Steps}=buildCycles('ch06')

// Remix sections reuse the lesson without inheriting the main show's staging.
export function cycle(chart:Chart, beat:number, pattern:Calibration, curtain=false) {
  const {notes,cues}=cycleEvents('ch06',pattern,beat)
  chart.phrases.push({beat,pattern,length,curtain})
  chart.cues.push(...cues)
  chart.notes.push(...notes)
}

export function addStudio(chart:Chart, offset=0) {
  if(chart.tempo.at(-1)?.bpm!==bpm || chart.length-offset!==ch06.length)
    throw Error('Studio tempo or duration mismatch')
  const shift=<T extends {beat:number}>(event:T)=>({...event,beat:offset+event.beat})
  chart.phrases.push(...ch06.phrases.map(shift))
  chart.cues.push(...ch06.cues.map(shift))
  chart.notes.push(...ch06.notes.map(shift))
}
