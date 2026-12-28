import { chapterAt, type Chart } from '../engine/ChartLinter'
import type { Reactions } from './Reactions'
import { scoring } from '../engine/Judgement'
import { rankFor } from '../engine/SaveStore'
import { buildCycles } from './Cycles'

export const {main:ch07,steps:ch07Steps}=buildCycles('ch07')

type Wave={
  index:number;beat:number;lane:'left'|'right';slot:number;lead:number
  chain:boolean;followUp:boolean
}
const schedules=new WeakMap<Chart,Wave[]>()

// Each tap has an attacker and a buried charge from the start. Bind them
// to the actual chart indices, including the truncated exchanges in remixes.
function wavesFor(chart:Chart) {
  const cached=schedules.get(chart)
  if(cached) return cached
  const waves:Wave[]=[], next={left:0,right:0}
  chart.notes.forEach(({beat,lane},index)=>{
    if(!lane || lane==='any' || chapterAt(chart,beat)!=='ch07') return
    const phrase=chart.phrases.find(p=>beat>=p.beat && beat<p.beat+p.length)!
    const chain=phrase.pattern==='C'
    const followUp=phrase.pattern==='B' && (beat-phrase.beat)%4===3
    const lead=chain?4:followUp?3:2
    waves.push({index,beat,lane,slot:next[lane]++%2,lead,chain,followUp})
  })
  schedules.set(chart,waves)
  return waves
}

export function defense(reactions:Reactions,sec=reactions.last?.at??0) {
  const {chart,events,difficulty}=reactions
  const waves=wavesFor(chart)
  const hp={left:100,right:100}
  const mines={left:[0,0],right:[0,0]}
  let perfect=0, good=0, hits=0, total=0
  let warning:Wave|undefined
  for(const wave of waves) {
    const row=events.get(wave.index)
    if(wave.chain) total++
    if(!row || row.grade==='Miss') {
      mines[wave.lane][wave.slot]++
      // Wrong-side presses threaten the target, never the pressed lane.
      if(row && sec>=row.at && sec-row.at<.4) warning=wave
      continue
    }
    if(row.grade==='Perfect') perfect++
    else good++
    if(wave.chain) hits++
  }
  // Practice and REMIX 2 cut away without a final assault. In FINAL the
  // local defense result counts only taps in this room.
  const end=waves.at(-1)
  const finish=end?.chain && (chart.track==='final-remix' ||
    chart.track==='ch07' && chart.length===ch07.length)
  const finisher=finish?end.beat:Infinity
  const final=finish?events.get(end.index):undefined
  const accuracy=waves.length?Math.round((perfect+scoring[difficulty].good*good)/waves.length*10000)/100:0
  const victory=!!final && rankFor(accuracy,difficulty)!=='C'
  const lost=!!final && !victory
  const portrait:'victory'|'alert'|'focus'=victory?'victory':lost || warning?'alert':'focus'
  // Even a flawless drill leaves the last building standing.
  const enemyHP=victory?0:Math.max(1,Math.round(100*(1-hits/Math.max(total,1))))
  return {waves,hp,mines,warning,final,victory,lost,finisher,portrait,enemyHP,hits}
}
