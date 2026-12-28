import { buildCycles } from './Cycles'
import type { Phrase } from '../engine/ChartLinter'

export const {main:ch05,steps:ch05Steps}=buildCycles('ch05')
export const {main:ch03,steps:ch03Steps}=buildCycles('ch03')
export const {main:sebae,steps:sebaeSteps}=buildCycles('sebae')

// A single bow counts on the downstroke. Group requests count one bow per
// recipient, with the audience growing from three to four per tap.
export function bowValue(p:Phrase,beat:number) {
  return p.pattern==='A'?Number((beat-p.beat)%8===2):p.pattern==='B'?3:4
}
