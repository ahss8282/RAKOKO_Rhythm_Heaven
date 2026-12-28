import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { circle, clamp, ellipse, gold, layer, mint, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { farewell } from './final_patterns.json'
import { coral, currentCall, ivory, response } from './Part2Hud'
import { FinaleStage } from './FinaleStage'
import { signoffTiming } from './Part3'
import { impact } from './Part3Hud'
import type { Frame } from './StageRenderer'

const plum='#55172e', rose='#ff88b7', red='#d32343', paper='#fff2d1'
const requests=['한 판만 더! 청원서','야근 연장 신청','오늘 밤새요!','방종 취소 청원!']
const doubleRequests=['야근 신청서!','방종 취소 청원!']

export const petitionZones={
  center:{x:640,y:433,w:604,h:302},
  discard:{x:1110,y:538,w:280,h:80},
  feedback:{x:164,y:538,w:264,h:80}
}

// Signoff calls and taps correspond one-to-one in order. Queue the second
// sheet behind the first and remove each sheet as soon as it is judged.
export function petitionState(f:Frame,p:Phrase) {
  const {notes,cues}=f.chart
  const call=currentCall(f,p)
  // Cue and note indices only correspond inside this petition phrase.
  const first=notes.findIndex(n=>n.beat>=p.beat)
  const firstCue=cues.findIndex(c=>c.beat>=p.beat)
  const latest=first+cues.indexOf(call)-firstCue
  const judged=(index:number)=>f.reactions.events.has(index)
  // A new call supersedes any older request, even after a skipped frame.
  // Only the first sheet in the same pair may stay in front of it.
  const paired=latest>first && notes[latest-1].beat+1===notes[latest].beat
  const current=paired && !judged(latest-1)?latest-1:latest
  const active=call.beat<=f.beat && !judged(latest)?notes[current]:undefined
  const left=active?.lane==='left', suits=p.pattern==='C'
  const peek=!!active && notes[current+1]?.beat===active.beat+1
  const title=!active?'':left?suits?'정중한 방종 뽀뽀 요청서':'오늘도 고생했어요':
    cues[firstCue+current-first].name==='cue_signoff_mic_click'?'마이크 다시 켜기':
    suits && active.beat===p.beat+14?'마지막 방송 연장 신청':
    p.pattern==='B'?doubleRequests[active.beat%2]:requests[Math.floor(active.beat/4)%4]
  const last=f.reactions.last
  const age=last?f.sec-last.at:Infinity
  const stamp=last && last.grade!=='Miss' && age>=0 && age<.28 ?
    {left:notes[last.index].lane==='left',impact:1-smooth(age/.1),fade:clamp((age-.1)/.18)}:undefined
  return {title,left,peek,stamp}
}

export class Signoff {
  private form=layer(-260,-109,520,218,c=>{
    rect(c,-246,-81,500,186,16,'#5d2729')
    rect(c,-252,-88,500,186,13,'#e5b181',plum)
    rect(c,-254,-95,500,186,10,paper,plum)
    rect(c,-240,-83,472,161,5,'transparent','#cf8652')
    rect(c,-103,-104,206,42,9,plum)
    text(c,'방종 민원 접수',0,-82,23,paper,920)
    rect(c,-202,3,405,3,2,'#d5b59a')
    rect(c,-202,63,218,3,2,'#d5b59a')
    text(c,'키몽이  (인)',137,61,18,'#9b6a55',810)
  })
  private stamps=[red,'#06766a'].map((color,i)=>layer(-164,-55,328,110,c=>{
    rect(c,-160,-50,320,100,13,i?'#e4fff2':'#fff2df',color)
    rect(c,-152,-42,304,84,7,'transparent',color)
    text(c,i?'[처리 완료♡]':'[반려!]',0,1,i?44:56,color,970)
  }))
  private stands=['방종 뽀뽀 요구','가지 마 코코야','한 판만 더!','방종 반대!'].map((label,i)=>layer(-128,0,256,66,c=>{
    rect(c,-125,48,250,15,5,'#42182b','#d79268')
    rect(c,-118,2,236,51,9,plum,paper)
    for(const side of [-1,1]) circle(c,side*103,27,3,gold)
    text(c,label,0,28,27,i%2?mint:rose,930)
  }))
  private heart=layer(-61,-61,122,122,c=>{
    for(const [k,color] of [[1,mint],[.88,rose]] as const) {
      c.save();c.scale(k,k)
      c.beginPath();c.moveTo(0,53)
      c.bezierCurveTo(-104,-20,-38,-81,0,-33)
      c.bezierCurveTo(38,-81,104,-20,0,53)
      c.fillStyle=color;c.fill()
      c.restore()
    }
    ellipse(c,-23,-28,10,6,ivory)
  })
  private lamp=layer(31,144,280,94,c=>{
    rect(c,38,151,263,80,20,'#44112a','#ff454f')
    rect(c,45,158,249,66,16,'#da2641','#ffac91')
    circle(c,79,190,10,ivory)
    text(c,'ON AIR',188,192,43,ivory,950)
  })
  private finale?:FinaleStage
  constructor(private c:Context,private atlas:AtlasManager) {}

  prepareFinale() {
    return this.finale??=new FinaleStage(this.c,this.atlas)
  }

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c,atlas}=this,{beat}=f
    const timing=signoffTiming(f.chart)
    if(beat>=timing.blackout) {
      if(f.chart.track==='final-remix') return this.prepareFinale().draw(f)
      return this.blackout(f,timing)
    }
    const local=Math.max(0,beat-p.beat)
    const suits=p.pattern==='C'
    const {hit,hop,age,miss}=impact(f,p)
    const {title,left,peek,stamp}=petitionState(f,p)
    const bob=4*Math.sin(beat*tau)
    atlas.background(c,'signoff')
    this.lamp(c)
    rect(c,973,100,249,82,15,plum,'#e79881')
    const progress=f.chart.track==='final-remix'?beat/(timing.blackout-1):beat/(f.chart.length-5)
    const seconds=Math.min(10800,10680+Math.floor(Math.max(0,progress)*120))
    const time=seconds>=10800?'03:00':'02:'+Math.floor(seconds/60)%60
    text(c,time,1098,142,53,gold,950)
    const accepted=hit && f.reactions.last?.lane==='left'
    const actor=suits && (accepted || left && !hit && !miss)?'flustered_kiss':
      hit && !accepted?'stamp_reject':'desk_listen'
    const press=actor==='stamp_reject'?10*(1-smooth(age/.15)):0
    atlas.draw(c,'ch12-signoff/'+actor,640,417,323+bob-press)
    for(const d of [-1,1]) {
      const x=640+d*(459+219*(1-smooth(local/1.6)))
      const y=420+bob-12*hop
      ellipse(c,x,423,97,10,'#461728aa')
      const suit=miss?'shock':hit?'cheer':left && d<0?'kiss':'ask'
      atlas.draw(c,suits?'kimong-suit/'+suit:hit?'kimong/hd-success':'expr/idle_grin',
        x,y,suits?200:170,1,1,1,d===1,.031*Math.sin(beat*Math.PI+d))
      this.stands[(suits?0:2)+Number(d===1)](c,x,434)
    }
    const {center,discard}=petitionZones
    c.save();c.translate(center.x,center.y)
    if(title) {
      c.translate(0,47)
      c.scale(.95,.95)
      if(peek) {
        this.form(c,42,6)
        rect(c,243,-78,45,56,10,plum,gold)
        text(c,'②',266,-49,27,gold,910)
        c.translate(-12,-6)
      }
      this.form(c)
      text(c,title,0,-30,33,plum,920)
      text(c,left?'A / ←   처리 완료♡':'D / J / →   반려!',0,32,28,left?'#006e5b':red,930)
    } else {
      rect(c,-249,-30,498,146,24,plum,'#d58180')
      text(c,'민원 접수 대기 중',0,44,32,paper,890)
    }
    c.restore()
    if(stamp) {
      c.save()
      c.globalAlpha=1-stamp.fade
      c.translate(discard.x+22*stamp.fade,discard.y)
      const k=.69+.076*stamp.impact
      c.scale(k,k)
      this.stamps[+stamp.left](c)
      c.restore()
    }
    if(stamp?.left) {
      this.heart(c,848,213-50*hop)
      spark(c,916,252-38*hop,21,ivory)
      spark(c,807,258-32*hop,15,mint)
      rect(c,315,198,185,56,25,plum,rose)
      text(c,suits?'내 아내임ㅋㅋ':'고마워요♡',407,226,29,ivory,930)
    }
    const action=!title?'접수 대기':peek?left?'뽀뽀 ×2':'반려 ×2':left?suits?'방종 뽀뽀♡':'감사 편지':'민원 반려!'
    response(c,f,p,rail,action,'처리♡','반려!')
  }

  private blackout(f:Frame,{blackout,click,cover}:ReturnType<typeof signoffTiming>) {
    const {c,atlas}=this,{beat,reactions}=f
    const final=reactions.onBeat(cover)
    const off=beat>=cover && final && final.grade!=='Miss'
    if(off) {
      const t=smooth((f.sec-final.at)/.38)
      rect(c,0,0,1280,720,0,'#bfffe3')
      rect(c,64,55,1152,610,51,'#fff9e3','#237866')
      rect(c,492,84,296,63,31,'#17594e')
      text(c,'●   OFFLINE',640,117,33,mint,940)
      for(const d of [-1,1]) {
        atlas.draw(c,'kimong/hd-success',640+d*239,459-45*t,189,1,1,1,d===1,d*.12)
        this.heart(c,640+d*399,251-20*t)
      }
      atlas.draw(c,'ch12-signoff/closeup_wave',640,467-13*t,291,0,1,1,false,.045*Math.sin(f.sec*6))
      text(c,'무사고 1일 차 달성!',640,521,63,'#126357',970)
      text(c,farewell,640,599,44,'#208c71',910)
      return 'signoff-offline'
    }
    const dim=smooth((beat-blackout)*1.9)
    if(dim<1) atlas.background(c,'signoff')
    rect(c,0,0,1280,720,0,'rgba(9,5,19,'+(.57+dim*.43)+')')
    if(beat<blackout+1) {
      const k=1-smooth(beat-blackout)
      ellipse(c,640,359,639*k,271*k**5+2,ivory)
    } else {
      const mic=beat>=click
      atlas.draw(c,'kimong/peek',640,395,155+36*smooth(beat-blackout-1))
      text(c,mic?'ON AIR?':'…',640,176,60,mic?coral:ivory,960)
      rect(c,389,449,502,79,18,plum,mic?coral:ivory)
      text(c,final?'내일 다시 만나요!':mic?'딸깍!   D / J / →   종료':'쉿… 마이크가…',640,489,37,ivory,940)
    }
    return beat<click?'signoff-blackout':'signoff-mic'
  }
}
