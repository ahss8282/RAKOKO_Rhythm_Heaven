import { checked, secondSet, type Pattern } from '../engine/ChartLinter'
import { cycleEvents } from '../engine/CycleGrid'
import { emptyChart } from './ch02_spell'
import grid from './remix2_patterns.json'

const chart=emptyChart('remix-2',grid.bars*4)
chart.tempo[0].bpm=grid.bpm
const order=grid.sections.map(({channel})=>{
  const id=secondSet.find(id=>id===channel)
  if(!id) throw Error('Unknown PART 2 channel '+channel)
  return id
})
chart.chapterOrder=order
chart.cuts=grid.sections.slice(1).map(s=>s.beat)
// Hold the first zodiac cut back a sixteenth for the optional blue cheer.
chart.transitions=[15,31,47.25,63,71,79,95,111].map(beat=>({beat,sound:'trn_channel_zap',gain:.65}))

// Short exchanges use the first eight beats of a lesson as a unit, so a
// transition never drops the second tap or leaves an unanswered call.
for(const [i,{beat,patterns,zodiacDeck}] of grid.sections.entries()) {
  const length=((chart.cuts[i]??chart.length)-beat)/patterns.length
  if(length!==8 && length!==16) throw Error('Invalid PART 2 phrase length')
  patterns.forEach((key,j)=>{
    const base=beat+j*length, pattern=key as Pattern
    const events=cycleEvents(order[i],pattern,base,zodiacDeck)
    chart.phrases.push({beat:base,length,pattern})
    chart.cues.push(...events.cues.filter(c=>c.beat<base+length))
    chart.notes.push(...events.notes.filter(n=>n.beat<base+length))
  })
}
export const remix2=checked(chart)
