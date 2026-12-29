import type { AtlasManager } from '../engine/AtlasManager'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { floorCrew } from './Legion'
import { badge, confetti, cueStrip } from './RemixStage'
import { isRemix } from '../engine/ChartLinter'
import type { Frame } from './StageRenderer'

const red='#ff3453', dark='#110f21', cream='#fffae8'

// A late rest fault still has to complete the entire gag inside this bar.
export function cameraTake(f:Frame) {
  const beat=Math.max(0,f.beat), base=Math.floor(beat/4)*4, local=beat-base
  const stop=f.chart.notes.find(n=>n.beat===base+3)?.kind==='rest'
  const event=f.reactions.onBeat(base+3), age=event?f.sec-event.at:Infinity
  const hold=stop && local>=2
  const t=event?age/Math.max(.01,age+(4-local)*f.beatSec):0
  const phase=!event?hold && local<3?'peek':'locked':
    !stop?event.grade==='Miss'?'late':'greet':
    t<.22?'flinch':t<.62?'cover_face':t<.79?'blackout':'standby'
  return {phase,local,age,hold}
}

export class Booth {
  constructor(private c:Context,private atlas:AtlasManager) {}

  draw(f:Frame) {
    const {c,atlas}=this, {sec}=f
    const first=f.chart.track==='remix-1'
    const nextCut=f.chart.cuts.find(cut=>cut>f.beat)
    if(isRemix(f.chart.track) && (f.beat<0 || nextCut && f.beat>=nextCut-4)) {
      atlas.background(c,'ch01')
      const ready=f.beat<0
      rect(c,0,0,1280,720,0,'#181027b8')
      this.stand(ready?String(Math.min(4,Math.ceil(-f.beat))):'쉿!',f.beat%1+1,mint)
      atlas.draw(c,ready?'ch01-debut/greet':'ch01-debut/wait',640,618,466)
      floorCrew(c,atlas,f.beat,false,true)
      rect(c,833,262,412,153,22,dark,gold)
      text(c,ready?first?'REMIX 1':'FINAL REMIX':'다음   CH.02',1039,315,43,gold,950)
      text(c,ready?first?'1부 종합':'최종 종합':first && f.beat>=64?'오닉스 → 쉬고 A 세 번':'종 두 번 → A 두 번',1039,381,30,cream)
      return
    }
    const take=cameraTake(f)
    const {phase,local,age,hold}=take
    const caught=phase==='flinch'||phase==='cover_face', ok=phase==='greet'
    const go=!hold && (ok||local>=3)
    const color=caught || go?red:hold?gold:mint
    if(phase==='blackout'||phase==='standby') {
      rect(c,0,0,1280,720,0,'#04040a')
      if(phase==='standby') this.standby(c)
      this.chat(true,true,false,local)
      return
    }
    // Only the optical layer zooms. Tally, chat, key guides and timing rail
    // keep the same anchors across the bad cut and the normal reveal.
    const wide=caught||ok?smooth(age/.065):0
    c.save()
    c.translate(490,370)
    c.scale(1.28-.28*wide,1.28-.28*wide)
    c.translate(-490,-370)
    atlas.background(c,'chapel')
    const x=487-73*wide
    ellipse(c,x,487,288,20,'#090a2177')
    atlas.draw(c,'props/coffin',x,486,214)
    if(local>=1) {
      for(const d of [-1,1]) {
        this.lights(c,x+d*287,503)
        for(let i=-1;i<=1;i++) {
          const y=394+26*Math.abs(i)-Math.sin(sec*14+i)*3
          ellipse(c,x+d*287+i*22,y,6,12,'#ffae36')
          ellipse(c,x+d*287+i*22,y+3,4,7,cream)
        }
      }
    }
    c.restore()
    if(phase==='peek') {
      // Expose just the coat hem beyond the focus bracket, never the face.
      c.save()
      c.beginPath();c.rect(852,385,62,135);c.clip()
      atlas.draw(c,'ch01-debut/wait',968-20*Math.sin((local-2)*Math.PI),600,434)
      c.restore()
    }
    if(ok||caught) {
      const u=724-56*wide
      ellipse(c,u,596,101,15,'#080b21aa')
      atlas.draw(c,'ch01-debut/'+phase,u,598,418+16*wide)
    }
    this.monitor(c)
    if(local>=1) {
      const w=354+52*wide, h=164+55*wide
      c.beginPath()
      for(const d of [-1,1]) for(const q of [-1,1]) {
        const a=478+d*w, b=369+q*h
        c.moveTo(a-d*39,b);c.lineTo(a,b);c.lineTo(a,b-q*39)
      }
      c.strokeStyle=caught?red:hold?gold:cream;c.lineWidth=5;c.stroke()
    }
    const title=caught?'카메라 NG':hold?local<3?'아직!':'대기 유지':go?'ON AIR':local>=2?'REC  /  대기등':'CAM 01   ·   '+(3-Math.floor(local))
    rect(c,337,94,282,58,13,go||caught?red:dark,color)
    circle(c,370,123,9,go||caught?cream:local>=2?red:'#65667c')
    text(c,title,493,125,30,go||caught?cream:color,950)
    if(caught) this.bubble('아 나 카메라!!',398,216,242,'#b12a4e')
    else if(ok) {
      this.bubble('짜잔!',428,220,155,'#bb2857')
      for(let i=0;i<8;i++) spark(c,674+Math.cos(i*tau/8)*152,332+Math.sin(i*tau/8)*163,15*(1-clamp(age/.53)),gold)
    } else if(phase==='late') this.bubble('지금 나오셔야죠!',478,494,285,'#9d243e')
    else if(hold) this.bubble(local<3?'아직!  누르지 마요':'초점 고정  ✓',479,566,286,'#483452')
    this.chat(hold,caught||phase==='late',ok,local)
    rect(c,928,464,314,94,17,dark,color)
    text(c,hold?'아직!  ·  쉬기':go?'지금!  ·  A':'공개까지  '+(3-Math.floor(local))+'박',1085,496,26,color,950)
    for(let i=0;i<4;i++) rect(c,952+i*68,524,60,10,4,i<=local?color:'#53556a')
  }

  private monitor=layer(0,0,1280,720,c=>{
    rect(c,0,0,1280,720,0,'#0b133233')
    rect(c,912,0,368,720,0,'#070c2194')
    rect(c,44,165,858,450,15,'transparent','#d0daee6b')
    for(const x of [65,868]) {
      rect(c,x,161,16,8,1,cream)
      rect(c,x,611,16,8,1,cream)
    }
  })
  private standby=layer(97,175,747,344,c=>{
    rect(c,100,180,740,332,18,'#232346',gold)
    rect(c,114,194,712,304,14,'transparent','#b49472')
    text(c,'✦   STAND BY   ✦',470,290,44,gold,950)
    text(c,'잠시만 기다려 주세요',470,384,55,cream,920)
  })
  private lights=layer(-51,-164,102,170,c=>{
    rect(c,-6,-151,12,144,2,'#dec68b',dark)
    rect(c,-34,-134,68,11,2,'#ffdd97',dark)
    for(let i=-1;i<=1;i++) {
      const x=22*i,y=-96+26*Math.abs(i)
      ellipse(c,x,y-13,24,36,'#ffb54930')
      rect(c,x-8,y,16,-y-21,5,'#ffc87e',dark)
      rect(c,x-6,y+1,8,-y-27,3,cream)
      rect(c,x-10,-27,20,10,3,'#edbb6f',dark)
    }
    rect(c,-38,-17,76,12,4,'#a66c3d',dark)
    ellipse(c,0,-4,46,7,'#edbe75',dark)
  })

  private stack=layer(-100,-221,200,224,c=>{
    rect(c,-95,-216,190,215,13,dark,gold)
    for(const y of [-157,-59]) {
      circle(c,0,y,46,'#244052',mint,4)
      circle(c,0,y,34,dark,'#6183a0')
      circle(c,0,y,18,'#254668',cream)
    }
  })

  fever(f:Frame) {
    const {c,atlas}=this, beat=f.beat
    const hop=Math.sin(Math.PI*(beat%1)), pulse=1-hop
    const last=f.reactions.last
    const live=last && (last.chapter==='fever'||last.chapter==='ch01') && last.grade!=='Miss' && f.sec-last.at<.37
    atlas.background(c,'ch01')
    rect(c,0,0,1280,720,0,'#170b35aa')
    for(let i=0;i<8;i++) {
      const x=82+159*i, end=x+170*Math.sin(beat*1.57+i*2)
      polygon(c,[x-13,0,x+13,0,end+111,590,end-113,590],i%2?'#00ffb844':'#ffcf613f')
      circle(c,x,92,10+pulse*4,i%2?mint:gold)
    }
    ellipse(c,640,532,614,72,'#213859',mint,5)
    ellipse(c,640,523,522,51,'#157574',gold,3)
    for(const d of [-1,1]) {
      this.stack(c,640+d*504,473)
      for(let i=0;i<3;i++) {
        const x=640+d*(192+i*128)
        atlas.draw(c,i===0?'expr/idle_sparkle':i===1?'expr/idle_grin':'kimong/hd-success',
          x,413-26*hop,149,0,1,1,d>0)
      }
      for(let i=0;i<2;i++) {
        const x=640+d*(233+110*i)
        rect(c,x-52,372,104,74,15,i?red:'#634bad',cream)
        ellipse(c,x,375+6*pulse,52,13,cream,dark)
        circle(c,x,419,12,gold)
      }
      for(let i=0;i<4;i++) {
        const x=640+d*(154+i*128)
        atlas.draw(c,live?'kimong/hd-success':'kimong/jump_rise',x,578-37*Math.sin((beat+i*.2)%1*Math.PI),
          134,Math.floor(beat*4+i),1,1,d>0)
      }
    }
    atlas.draw(c,'fever-live/fever_mic',640,547-18*hop,337,0,1,1,false,.045*Math.sin(beat*tau))
    rect(c,287,97,706,95,28,live?red:dark,gold)
    rect(c,295,105,690,79,22,'transparent',mint)
    text(c,'★  ON AIR!  ★',640,148,62+pulse*4,live?cream:gold,980)
    const start=f.chart.cuts.filter(b=>b<=beat).at(-1)??0
    const end=f.chart.cuts.find(b=>b>beat)??f.chart.length
    const next=f.chart.notes.find(n=>n.beat>=beat-.08 && n.beat<end)
    for(const d of [-1,1]) {
      const label=live?'♪':next?String(Math.max(1,Math.ceil(next.beat-beat))):'♥'
      circle(c,640+d*512,194,42,dark,mint,4)
      text(c,label,640+d*512,197,46,cream,960)
    }
    confetti(c,f.sec-start*f.beatSec,[gold,mint,'#ff83b3',cream])
    badge(c,f,'fever')
    cueStrip(c,f,'ON AIR')
  }

  private easel=layer(-144,-14,288,365,c=>{
    for(const k of [-1,1]) {
      polygon(c,[k*39,110,k*57,110,k*100,343,k*78,343],'#ac7045',dark,4)
      polygon(c,[k*43,110,k*48,110,k*90,341,k*84,341],'#ffc584')
      rect(c,k*89-15,333,30,15,4,dark)
    }
    rect(c,-79,252,158,15,3,'#efad64',dark)
    rect(c,-134,-11,268,195,15,'#3e2938',dark)
    rect(c,-127,3,254,166,10,'#d3bda9',dark)
    rect(c,-141,168,282,19,5,'#ebaa65',dark)
    rect(c,-136,170,272,5,2,'#ffe1ad')
  })
  private binding=layer(-90,-25,180,50,c=>{
    for(const x of [-81,-53,53,81]) {
      circle(c,x,15,7,dark)
      rect(c,x-5,-22,10,41,5,'#8392a2',dark)
      rect(c,x-3,-20,4,31,2,'#f8ffff')
    }
  })

  private stand(page:string,phase:number,accent:string) {
    const c=this.c
    c.save()
    c.translate(242,236)
    this.easel(c)
    const go=page==='ON AIR!', caution=page==='아직!!'
    c.save()
    // A turning leaf foreshortens around its top binding.
    const flip=smooth(phase/.32)
    c.scale(1,.06+.94*Math.sin(flip*Math.PI/2))
    rect(c,-125,0,250,160,9,go?red:cream,dark)
    rect(c,-115,10,230,140,6,'transparent',go?'#ffb8af':'#d8c9b0')
    text(c,page,0,88,go?52:page.length===1?110:62,go?'white':caution?'#bc2145':dark,950)
    c.restore()
    if(flip<1) {
      const h=92*Math.sin(flip*Math.PI)
      polygon(c,[-124,1,-116,-h,116,-h,124,1],'#eee4d3',dark)
    }
    this.binding(c)
    rect(c,-75,-67,150,42,9,dark,accent)
    text(c,'CUE  CARD',0,-45,22,accent,900)
    c.restore()
  }

  private chat(hold:boolean,fault:boolean,ok:boolean,local:number) {
    const c=this.c
    const lines=['머리카락 움직이는데?','숨 쉬는데?','대본이 휴짓조각 ㅋㅋ','아직 나오시면 안 됩니다!!','짜잔 등장 ㅋㅋ']
    const active=fault?3:ok?4:hold?2:Math.min(1,Math.floor(local))
    const accent=fault?'#ff7b87':ok?mint:hold?gold:undefined
    c.save()
    c.globalAlpha=.88
    rect(c,927,175,316,254,18,'#090d19',accent??'#62718d')
    if(accent) {
      c.strokeStyle=accent+'35';c.lineWidth=7;c.stroke()
    }
    circle(c,953,204,6,red)
    text(c,'데뷔 LIVE',970,205,20,mint,900,'left')
    text(c,'01/18 11:52',1222,205,18,'white',760,'right')
    rect(c,946,227,278,1,0,'#81849b')
    lines.forEach((line,i)=>{
      const y=252+i*37
      if(i===active) rect(c,938,y-16,294,32,8,(accent??'#ffffff')+'20')
      circle(c,955,y,4,[mint,'#f7aedc',gold,'#f7736f','#94b7ff'][i])
      text(c,line,970,y,20,i===active?accent??mint:'white',i===active?840:640,'left')
    })
    c.restore()
  }

  private bubble(s:string,x:number,y:number,w:number,fill:string) {
    const c=this.c
    rect(c,x-w/2,y-27,w,54,26,fill,cream)
    text(c,s,x,y+2,28,cream,930)
  }
}
