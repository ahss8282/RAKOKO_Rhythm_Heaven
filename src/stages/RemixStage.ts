import { channelCode, finalCameos, sceneTitles, type Cameo, type Scene } from '../engine/ChartLinter'
import type { Frame } from './StageRenderer'
import { circle, gold, mint, rect, text, type Context } from './Drawing'

export const night='#101728', white='#fffefa', red='#ff6477'
export function sky(c:Context,top:string,bottom:string,end=720) {
  const shade=c.createLinearGradient(0,0,0,end)
  shade.addColorStop(0,top)
  shade.addColorStop(1,bottom)
  c.fillStyle=shade
  c.fillRect(0,0,1280,720)
}

export function badge(c:Context,f:Frame,id:Scene) {
  const fever=id==='fever'
  const accent=fever?gold:mint
  rect(c,27,24,fever?460:446,54,13,night)
  rect(c,34,31,fever?152:99,40,8,accent)
  text(c,fever?'FEVER LIVE':channelCode(id),fever?110:84,52,22,night,950)
  const title=id in finalCameos?finalCameos[id as Cameo]:sceneTitles[id]
  text(c,title,fever?201:149,52,24,white,850,'left')
  rect(c,1054,24,198,54,13,night)
  text(c,'COMBO',1114,52,20,white)
  text(c,String(f.combo).padStart(2,'0'),1202,52,32,accent,940)
}

// The two listening beats and all responses are visible from the first
// frame. Preserve a fixed eight-beat ruler even when there is an empty bar.
export function cueStrip(c:Context,f:Frame,left:string,right?:string) {
  const base=Math.floor(f.beat/8)*8
  const local=f.beat-base
  rect(c,34,608,1212,86,27,night,'#ffffff70')
  const active=f.chart.notes.find(n=>n.beat>=f.beat-.28 && n.beat<base+8)
  for(let i=0;i<8;i++) {
    const x=416+i*64, b=base+i
    const n=f.chart.notes.find(n=>n.beat===b)
    const hit=n && f.reactions.onBeat(b)
    const tint=n?.lane==='left'?mint:n?.lane==='right'?red:gold
    const on=Math.floor(local)===i
    const color=hit?(hit.grade==='Miss'?red:mint):n?tint:'#788098'
    if(i===4) rect(c,x-33,630,2,42,1,'#59607a')
    if(on) rect(c,x-24,681,48,5,2,white)
    if(n || on) {
      circle(c,x,650,24,hit || on?color:night,color,3)
      text(c,hit?hit.grade==='Miss'?'×':'✓':n?.lane==='left'?'L':n?.lane==='right'?'R':n?'A':'·',
        x,652,26,hit || on?night:color,950)
    } else circle(c,x,650,6,color)
  }
  const label=(x:number,word:string,key:string,tint:string,lit:boolean)=>{
    rect(c,x-144,622,288,58,16,lit?tint:'#222d43')
    text(c,word,x-59,652,25,lit?night:white,900)
    text(c,key,x+69,652,23,lit?night:tint,850)
  }
  label(207,left,right?'A / ←':'A / Space',right?mint:gold,!!active && active.lane!=='right')
  if(right) label(1073,right,'D / J / →',red,active?.lane==='right')
  else {
    const last=f.reactions.last
    const recent=last && f.sec-last.at<.36
    text(c,recent?last.grade.toUpperCase():active?'박자에 맞춰!':'다음 박 준비',1073,652,26,
      recent && last.grade==='Miss'?red:mint,930)
  }
}

export function confetti(c:Context,time:number,colors:string[]) {
  // Batch colored foil into just four fills. Ballistic launch gives way to
  // drifting pieces during the two curtain-call bars.
  for(const [j,col] of colors.entries()) {
    c.beginPath()
    for(let i=j;i<100;i+=colors.length) {
      const v=60+(i*37)%121
      const x=(i*193+57*Math.sin(time*2+i*71)+1280)%1280
      const y=(i*127%800+v*time+800-240*Math.sin(Math.min(time*3,Math.PI)))%800-50
      c.rect(x,y,11*Math.cos(i+time*6),5+(i%3)*3)
    }
    c.fillStyle=col
    c.fill()
  }
}
