import { checked, lintOnboarding, transitionSamplesFor, type Pattern } from '../engine/ChartLinter'
import { cycleEvents, cycleGrid, cycleSection, type CycleTrack } from '../engine/CycleGrid'
import { emptyChart } from './ch02_spell'

export function buildCycles(track:CycleTrack) {
  const grid=cycleGrid(track)!
  function build(sequence:typeof grid.sections) {
    const chart=emptyChart(track,grid.length*sequence.length,grid.bpm)
    const drums=transitionSamplesFor(track).includes('trn_drum_fill')
    sequence.forEach((section,i)=>{
      const {pattern:id,...flags}=cycleSection(section)
      const beat=i*grid.length, pattern=id as Pattern
      const previous=chart.phrases.at(-1)
      if(drums && previous && previous.pattern!==pattern) {
        // Studio B/C finish with a 564 ms spoken response on beat 14.
        const pickup=beat-1+(track==='ch06' && previous.pattern!=='A' ? .45 : 0)
        if(!chart.notes.some(n=>n.beat===pickup) && !chart.cues.some(c=>c.beat===pickup))
          (chart.transitions??=[]).push({beat:pickup,sound:'trn_drum_fill',gain:.60})
      }
      const {notes,cues}=cycleEvents(track,pattern,beat)
      chart.phrases.push({beat,pattern,length:grid.length,...flags})
      chart.notes.push(...notes)
      chart.cues.push(...cues)
    })
    return checked(chart)
  }
  const main=build(grid.sections)
  const steps=Object.entries(grid.patterns).map(([id,{title,hint}])=>({
    title,hint,requiredClears:1,chart:build([id])
  }))
  const errors=lintOnboarding(steps,main)
  if(errors.length) throw Error(errors.join(', '))
  return {main,steps}
}
