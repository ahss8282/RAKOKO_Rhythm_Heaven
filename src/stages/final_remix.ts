import { checked, type Pattern, type Scene } from '../engine/ChartLinter'
import { cycleEvents, type CycleTrack } from '../engine/CycleGrid'
import { emptyChart, spell, type Spell } from './ch02_spell'
import { cycle } from './ch06_npose'
import grid from './final_patterns.json'

export const {closing}=grid
const chart=emptyChart('final-remix',grid.bars*4)
chart.tempo[0].bpm=grid.bpm
chart.chapterOrder=grid.sections.map(s=>s.channel as Scene)
chart.cuts=grid.sections.slice(1).map(s=>s.beat)

for(const {channel,beat,patterns,zodiacDeck,curtain} of grid.sections) {
  let base=beat
  for(const id of patterns) {
    const pattern=id as Pattern
    if(channel==='ch02') {
      if(pattern==='cut') {
        chart.phrases.push({beat:base,pattern,length:4})
        for(let k=0;k<4;k++) chart.cues.push({beat:base+k,name:'anchor_ch02_tick',gain:.56})
      } else spell(chart,base,pattern as Spell)
    } else if(channel==='ch06') {
      cycle(chart,base,id as 'B'|'C',curtain)
    } else if(pattern==='cut') {
      chart.phrases.push({beat:base,pattern,length:16,finale:true})
      chart.cues.push({beat:closing.blackout,name:'sfx_ch12_crt_off'},
        {beat:closing.click,name:'cue_ch12_mic_click'})
      chart.notes.push({beat:closing.cover,kind:'tap',lane:'right'})
    } else {
      // Reuse the actual lesson (including deck 1's dragon). Shorten complete
      // call/response pairs at cuts so no orphan cue invites an unsafe tap.
      const source=channel==='fever'?'ch01':channel as CycleTrack
      const {notes,cues}=cycleEvents(source,pattern,base,zodiacDeck??1)
      chart.phrases.push({beat:base,length:16,pattern})
      if(base>beat && source==='ch01') {
        notes.pop()
        cues.splice(-3)
        if(channel==='fever') {
          cues.push({beat:base+12,name:'cue_ch01_tick_3'})
          notes.push({beat:base+13,kind:'tap'})
        }
      } else if(channel==='ch07' && pattern==='C') {
        notes.pop()
        cues.pop()
      } else if(channel==='ch05' && pattern==='C') {
        // Finish with the two telltale veteran requests in successive bars.
        notes.splice(2,1)
        cues.splice(2,1)
        notes[2].beat-=4
        cues[2].beat-=4
      } else if(channel==='signoff' && pattern==='C') {
        // Save the mic for the blackout and reject one last extension first.
        cues[cues.length-1]={beat:base+12,name:'cue_signoff_paper'}
        notes[notes.length-1]={beat:base+14,kind:'tap',lane:'right'}
      }
      chart.notes.push(...notes)
      chart.cues.push(...cues)
    }
    base+=chart.phrases.at(-1)!.length
  }
  if(base!==beat+grid.sectionBars*4) throw Error('Incomplete section '+channel)
}
chart.cues.sort((a,b)=>a.beat-b.beat)
export const finalRemix=checked(chart)
