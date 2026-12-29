import { checked, type Chart, type Track } from '../engine/ChartLinter'
import { bpm, patterns, sections } from './ch02_patterns.json'

export function emptyChart(track: Track, length: number, bpm = 150): Chart {
  return { track, length, tempo: [{ beat: 0, bpm }], cues: [], notes: [], phrases: [], cuts: [] }
}

export type Spell = keyof typeof patterns

export function spell(chart: Chart, beat: number, pattern: Spell, practice=false) {
  const p = patterns[pattern]
  chart.phrases.push({ beat, pattern, length:p.length })
  p.calls.forEach((offset,i)=>chart.cues.push({
    beat:beat+offset, name:pattern==='B'?'cue_ch02_onyx':pattern==='C'?'cue_ch02_shy':
      (i?'cue_ch02_bell_2':'cue_ch02_bell_1')
  }))
  if ('rest' in p) {
    chart.notes.push({beat:beat+p.rest,kind:'rest'})
    chart.cues.push({beat:beat+p.rest,name:'cue_ch02_hush'})
  }
  for(const offset of p.responses) chart.notes.push({beat:beat+offset,kind:'tap'})
  for(let i=practice?0:p.responses[0];i<p.length;i++) {
    // Leave the straight quarter empty before either off-beat.
    if(('rest' in p && i===p.rest) || [...p.calls,...p.responses].includes(i+.5)) continue
    chart.cues.push({beat:beat+i,name:'anchor_ch02_tick',gain:practice?.86:.56})
  }
  if(practice) chart.cues.sort((a,b)=>a.beat-b.beat)
}

export function spellPractice(pattern:Spell) {
  const chart=emptyChart('ch02',patterns[pattern].length,bpm)
  spell(chart,0,pattern,true)
  // Judge a rushed offbeat immediately so the visible grade also determines the clear.
  if(pattern==='C') chart.notes[1].minGapMs=480
  return checked(chart)
}

export const ch02 = emptyChart('ch02', 128, bpm)
let beat=0
for(const section of sections) {
  const pattern=section.pattern as Spell
  for(let i=0;i<section.count;i++) {
    spell(ch02,beat,pattern)
    beat+=patterns[pattern].length
  }
}
if(beat!==ch02.length) throw Error('Incorrect shrine length')
checked(ch02)
