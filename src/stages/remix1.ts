import { checked, type Scene } from '../engine/ChartLinter'
import { cycleEvents } from '../engine/CycleGrid'
import { emptyChart, spell, type Spell } from './ch02_spell'
import { cycle } from './ch06_npose'
import grid from './remix1_patterns.json'

const chart=emptyChart('remix-1',grid.bars*4)
chart.tempo[0].bpm=grid.bpm
chart.chapterOrder=grid.sections.map(s=>s.channel as Scene)
chart.cuts=grid.sections.slice(1).map(s=>s.beat)
// The shrine owns 31 and 79. Both studio exits leave room for completion.
chart.transitions=[
  {beat:15,sound:'trn_channel_zap',gain:.65},
  {beat:47.35,sound:'trn_cymbal_rise',gain:.58},
  {beat:63,sound:'trn_channel_zap',gain:.65},
  {beat:71,sound:'trn_channel_zap',gain:.65},
  {beat:95.35,sound:'trn_cymbal_rise',gain:.58},
  {beat:111,sound:'trn_channel_zap',gain:.65}
]

for(const [i,section] of grid.sections.entries()) {
  const {channel,beat,patterns}=section
  const length=(chart.cuts[i]??chart.length)-beat
  switch(channel) {
    case 'ch01':
      chart.phrases.push({beat,length,pattern:section.rests?'B':'A'})
      for(const target of [...section.taps!,...section.rests??[]]) {
        const rest=section.rests?.includes(target)
        chart.cues.push({beat:target-3,name:'cue_ch01_tick_1'}, {beat:target-2,name:'cue_ch01_tick_2'},
          {beat:target-1,name:rest?'cue_ch01_hold':'cue_ch01_tick_3'})
        chart.notes.push({beat:target,kind:rest?'rest':'tap'})
      }
      break
    case 'ch02': {
      let at=beat
      for(const key of patterns!) {
        spell(chart,at,key as Spell)
        at+=chart.phrases.at(-1)!.length
      }
      break
    }
    case 'ch06':
      cycle(chart,beat,patterns![0] as 'B'|'C',section.curtain)
      break
    case 'ch04': {
      const pattern=patterns![0] as 'A'|'C'
      chart.phrases.push({beat,length,pattern})
      const events=cycleEvents(channel,pattern,beat)
      chart.cues.push(...events.cues)
      chart.notes.push(...events.notes)
      break
    }
  }
}
chart.notes.sort((a,b)=>a.beat-b.beat)
chart.cues.sort((a,b)=>a.beat-b.beat)
export const remix1=checked(chart)
