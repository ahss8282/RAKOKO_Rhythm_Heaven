import type { Chart } from '../engine/ChartLinter'
import { closing } from './final_patterns.json'
import { buildCycles } from './Cycles'

export const {main:bongpang,steps:bongpangSteps}=buildCycles('bongpang')
export const {main:ch10,steps:ch10Steps}=buildCycles('ch10')
export const {main:ch11,steps:ch11Steps}=buildCycles('ch11')
export const {main:signoff,steps:signoffSteps}=buildCycles('signoff')

// Only the standalone main and FINAL's second visit have a CRT sequence.
export function signoffTiming(chart:Chart) {
  if(chart.track==='final-remix') return closing
  const end=chart.track==='signoff' && chart.length===signoff.length?chart.length:Infinity
  return {blackout:end-4,click:end-2,cover:end-1}
}
