import { clamp } from './Drawing'
import type { Frame } from './StageRenderer'
import type { Phrase } from '../engine/ChartLinter'

// Input animation runs from the actual verdict timestamp, independent of
// the chart cursor used for incoming props and their lane previews.
export function impact(f:Frame,p:Phrase) {
  const {last}=f.reactions
  const note=last && f.chart.notes[last.index]
  const age=last && note && note.beat>=p.beat?f.sec-last.at:Infinity
  const active=age>=0 && age<.4
  const hit=active && last?.grade!=='Miss'
  const hop=hit?Math.sin(Math.PI*clamp(age/.38)):0
  return {age,active,hit,hop,note,miss:active && !hit}
}
