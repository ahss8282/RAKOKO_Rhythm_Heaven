import type { Phrase } from '../engine/ChartLinter'
import { circle, clamp, gold, mint, rect, text, type Context } from './Drawing'
import { activeLane, keyLabels, spaceWarning } from './KeyGuides'
import type { Frame } from './StageRenderer'

export const dark='#191832', ivory='#fffaf0', coral='#ff8293'

export function currentCall(f:Frame,p:Phrase) {
  const beat=Math.max(p.beat,f.beat)
  const cues=f.chart.cues
  for(let i=cues.length-1;i>=0;i--) if(cues[i].beat<=beat) return cues[i]
  return cues[0]
}

export function meter(c:Context,x:number,y:number,w:number,value:number,tint:string) {
  rect(c,x,y,w,20,10,'#ffffff22')
  if(value>0) rect(c,x,y,w*clamp(value/100),20,10,tint)
  c.beginPath()
  for(let i=1;i<10;i++) c.rect(x+w*i/10-1,y,2,20)
  c.fillStyle=dark
  c.fill()
}

// The listening cue and action labels are always visible. The optional
// full-chart rail takes over the middle space in accessibility mode.
export function response(c:Context,f:Frame,p:Phrase,rail:boolean,action:string,left:string,right?:string) {
  const t=Math.max(f.beat,p.beat)
  const last=f.reactions.last
  const recent=last && f.sec-last.at<.29 && f.chart.notes[last.index].beat>=p.beat
  const lane=activeLane(f,p.beat,p.beat+p.length)
  const warning=right && spaceWarning(f)
  const key=(x:number,word:string,buttons:string,lit:boolean,tint:string)=>{
    if(warning) tint=gold
    const fill=lit?tint:dark
    rect(c,x-144,616,288,68,19,fill,tint)
    rect(c,x-134,626,128,48,12,lit?dark:'#ffffff18')
    text(c,buttons,x-70,652,right?25:22,lit?tint:ivory,920)
    text(c,word,x+66,652,26,lit?dark:tint,900)
  }
  rect(c,24,601,1232,98,26,'#111327f7','#ffffff41')
  key(186,left,right?keyLabels.left:'A / Space',lane==='left' || lane==='any',mint)
  if(right) key(1094,right,keyLabels.right,lane==='right',coral)
  else {
    text(c,'클릭 한 번에 한 박',1094,652,25,ivory,780)
  }
  if(rail || f.practice) return
  const emphasize=recent && last.grade!=='Miss'
  const color=emphasize?mint:recent?coral:gold
  const beat=Math.floor(t)
  const local=(beat-p.beat)%4
  for(let i=0;i<4;i++) {
    const current=local===i
    circle(c,410+i*49,650,current?19-5*(t-beat):13,current?color:'#42425a')
    text(c,String(i+1),410+i*49,651,current?21:17,current?dark:ivory,860)
  }
  rect(c,610,629,2,42,1,'#ffffff44')
  text(c,action,764,651,30,color,940)
}
