import type { Chart, Lane } from '../engine/ChartLinter'
import { ellipse, gold, mint, rect, spark, text, type Context } from './Drawing'
import { quizKey } from './KeyGuides'
import type { Frame } from './StageRenderer'

// The frame beat already follows AudioClock's output timestamp. All practice
// charts are 150 BPM, so two beats of travel take exactly 800 ms.
const travel=2
const number=['①','②','③','④','⑤','⑥','⑦','⑧']
const dark='#121528', coral='#ff91a6'

export interface TimingSlot {
  beat:number
  count:string
  label:string
  key?:string
  lane?:Lane
  approach?:number
  flash:boolean
  pressed:boolean
  missed:boolean
}

// A lesson can contain several independent calls, even when the chart has
// just one 16-beat phrase. Split only where the next bar starts a fresh
// call and can still show the entire approach to its first input.
function guideWindow({notes,cues,length}:Chart,beat:number) {
  let start=0
  while(true) {
    const middle=start+4
    const answer=notes.find(n=>n.beat>=middle && n.beat<middle+4)
    const approach=answer?.kind==='tap'?answer.beat-travel:middle
    const crosses=answer && (!cues.some(c=>c.beat>=middle && c.beat<answer.beat && !c.name.startsWith('anchor_')) ||
      notes.some(n=>n.beat>=approach && n.beat<middle))
    const span=crosses?8:4
    let next=start+span
    // Five-beat packing runs restart on the latch/glass cue, not halfway
    // through the next row of bottles. Keep the lead-in visible on both pages.
    if(crosses && notes.some(n=>n.beat>=next && n.beat<next+travel)) {
      const restart=cues.find(c=>c.beat>answer.beat && c.beat<next && !c.name.startsWith('anchor_'))
      if(restart) next=restart.beat
    }
    // If beat four is empty, a fresh four-count may show its first ring
    // there (packing A). The underlying beat numbers stay on the chart grid.
    const switchAt=crosses?next:Math.min(next,approach)
    if(beat<switchAt || next>=length) return {start,span}
    start=next
  }
}

export function timingSlots(f:Frame):TimingSlot[] {
  const p=f.practice
  if(!p || Number.isFinite(f.beatsLeft)) return []
  const {notes,cues,track,phrases}=p.step.chart
  const {start,span}=guideWindow(p.step.chart,f.beat)
  const slots:TimingSlot[]=[]
  for(let beat=start;beat<start+span;beat+=.5) {
    const index=notes.findIndex(n=>n.beat===beat)
    const note=notes[index]
    const call=cues.some(c=>c.beat===beat && !c.name.startsWith('anchor_'))
    const half=!Number.isInteger(beat)
    if(half && !note && !call) continue
    const tap=note?.kind==='tap', lane=tap?note.lane??'any':undefined
    const quiz=tap && track==='ch10'?quizKey(lane,phrases[0].pattern==='C'):undefined
    const label=!tap?note?.kind==='rest'?'쉿!':call?'♪':'·':quiz?quiz.label:
      lane==='left'?'←':lane==='right'?'→':'A'
    const remaining=beat-f.beat
    const flash=tap && remaining<=0 && remaining>-.36
    const result=f.reactions.events.get(index)
    const down=f.press?.index===index && f.sec-f.press.at<.145
    const missed=result?.grade==='Miss'
    const pressed=tap && (p.demo?flash:!!down || !!result && result.deltaMs!==null && f.sec-result.at<.145)
    slots.push({beat,count:half?'&':number[beat-start],label,key:quiz?.key,lane,
      approach:tap && remaining>0 && remaining<=travel && !result?remaining/travel:undefined,
      flash,pressed,missed})
  }
  return slots
}

export function drawTimingGuide(c:Context,f:Frame) {
  const slots=timingSlots(f)
  if(!slots.length) return
  const turret=f.chart.track==='ch07'
  c.save()
  c.translate(640,turret?484:651)
  rect(c,-296,-52,592,104,20,dark,'#646783')
  const half=slots.some(slot=>slot.count==='&')
  const long=slots.some(slot=>slot.count==='⑤')
  const width=long?69:142
  if(long) rect(c,-1,-39,2,78,1,'#767997')
  slots.forEach(({beat,count,label,key,lane,approach,flash,pressed,missed},i)=>{
    const offset=beat-slots[0].beat
    const x=-284+(offset+(half?.25:.5))*width+(offset>=4?16:0)
    const current=f.beat>=beat && f.beat<(slots[i+1]?.beat??beat+1)
    const color=missed?coral:lane==='right'?'#ff9da9':mint
    const light=current?gold:'#c3cae2'
    text(c,count,x,-30,current?27:23,light,900)
    if(!lane) {
      text(c,label,x,14,label==='쉿!'?23:31,label==='쉿!'?coral:current?gold:'#878ba6',900)
      return
    }
    const y=pressed?17:13
    const w=key?88:label.length>1?58:48
    if(key && slots[i+1]?.key) text(c,'→',x+width/2,14,22,gold,900)
    if(approach!==undefined || flash) {
      const k=approach??0
      ellipse(c,x,y,w/2+5+8*k,23+10*k,'transparent',flash?'#fffbe6':gold,flash?5:3)
      if(flash) for(const side of [-1,1]) spark(c,x+side*(w/2+11),y-3,8,gold)
    }
    if(!pressed) rect(c,x-w/2,y-14,w,36,11,missed?'#93364a':'#50516b')
    rect(c,x-w/2,y-17,w,35,11,pressed?'white':flash?gold:color)
    if(key) {
      rect(c,x-38,y-13,27,27,5,dark)
      text(c,key,x-24,y+1,20,pressed?'white':color,950)
      if(missed) text(c,'×',x+24,-30,23,coral,950)
    }
    text(c,missed && !key?'×':label,x+(key?16:0),y+2,label.length>1?20:27,dark,950)
  })
  c.restore()
}
