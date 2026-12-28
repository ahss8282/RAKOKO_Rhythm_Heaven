import type { Lane, Track } from '../engine/ChartLinter'
import { mint, rect, text, type Context } from './Drawing'
import type { Frame } from './StageRenderer'

export const laneColor=(lane?:Lane)=>lane==='left'?'#b39cff':lane==='right'?'#ff687b':mint
const primary={left:'A',right:'D'}
export const keyLabels={left:primary.left+' / ←',right:primary.right+' / J / →'}
const launcherKeys={left:{key:primary.left,label:'설치'},right:{key:primary.right,label:'확인'}}
const quizKeys={left:{key:undefined,label:'O'},right:{key:undefined,label:'X'}}
export const quizKey=(lane:Lane|undefined,launcher:boolean)=>
  (launcher?launcherKeys:quizKeys)[lane==='left'?'left':'right']
export function demoButton(track:Track) {
  const top=track!=='ch01' && track!=='ch02' && track!=='ch06'
  return {x:1115,y:top?48:672,width:282,height:56,top}
}

// At 150 BPM the lead is 50 ms. A printed card can teach the sequence
// earlier, but the physical buttons only light inside the actual hit window.
export function activeLane(f:Frame,start=0,end=f.chart.length):Lane|undefined {
  const last=f.reactions.last
  if(last && last.kind==='tap' && last.deltaMs!==null && f.sec-last.at>=0 && f.sec-last.at<.19 &&
      f.chart.notes[last.index].beat>=start) return last.lane??'any'
  const active=f.chart.notes.find((n,i)=>n.kind==='tap' && n.beat>=start && n.beat<end &&
    n.beat-f.beat<=.125 && f.beat-n.beat<=.25 && !f.reactions.events.has(i))
  return active && (active.lane??'any')
}
export function spaceWarning(f:Frame) {
  return f.spaceAt!==undefined && f.sec-f.spaceAt<1.25
}

export function keyGuide(c:Context,f:Frame,x:number,y:number,lane:'left'|'right',active:boolean,tint=laneColor(lane)) {
  const pulse=spaceWarning(f)?(1+Math.cos((f.sec-f.spaceAt!)*17))/2:0
  active=active && activeLane(f)===lane
  const lit=active
  const dark='#0e1626', color=pulse>.15?'#ffde66':tint
  const s=1+.08*pulse
  c.save();c.translate(x,y);c.scale(s,s)
  rect(c,-95,-24,190,48,9,lit?color:dark,color)
  rect(c,-86,-16,38,32,6,lit?dark:color)
  text(c,lane==='left'?'L':'R',-67,1,21,lit?color:dark,950)
  text(c,keyLabels[lane],21,2,lane==='left'?28:26,lit?dark:'white',930)
  c.restore()
}
