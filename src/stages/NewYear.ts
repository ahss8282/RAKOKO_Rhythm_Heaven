import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { clamp, circle, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { ivory, meter, response } from './Part2Hud'
import { bowValue } from './Part2'
import type { Frame } from './StageRenderer'

const plum='#521f29', silk='#ffdd88'
function panel(c:Context,x:number,label:string) {
  rect(c,x,211,334,145,16,'#66222052')
  rect(c,x,202,334,145,16,plum,silk)
  rect(c,x+7,209,320,131,10,'transparent','#ca8448')
  for(const side of [27,307]) {
    spark(c,x+side,232,12,silk)
    spark(c,x+side,318,12,silk)
  }
  text(c,label,x+167,238,27,silk,900)
}

export function bowStatus(f:Frame,p:Phrase) {
  const {bows}=f.reactions
  const beat=Math.max(f.beat,0)
  const solo=f.chart.track==='sebae' && !f.practice
  const group=p.pattern==='B', rush=p.pattern==='C'
  const t=Math.floor(beat-p.beat)%8
  const wave=group?[5,18,42][t]:undefined
  // Count requests once per queue bell, subtract the recipients already greeted.
  const groups=solo?Math.max(0,Math.min(4,Math.floor((beat-32)/8))):group?Math.floor((beat-p.beat)/8):0
  const requests=(solo?4:rush?65:group?0:2)+groups*65+(group?[5,23,65][Math.min(2,t)]:0)
  const queue=Math.max(0,requests-bows)
  const effort=solo?beat/96:rush?.72+(beat-p.beat)/58:group?.44:.05
  const stamina=Math.max(0,100-Math.round(78*clamp(effort)+22*clamp(bows/108)))
  return {bows,stamina,queue,wave}
}

// Heights and horizontal offsets align each full drawing to the same mat.
// The lower poses keep the knees under the hips while the hands reach left.
export const bowCells={
  stand:[401,11],hands_together:[401,11],kneel_down:[329,13],kneel_ready:[300,14],
  deep_bow:[157,-49],rise_kneel:[263,-29],tired:[302,2],miss:[280,-8]
} as const

export function bowPose(f:Frame,p:Phrase):keyof typeof bowCells {
  const t=(Math.max(f.beat,p.beat)-p.beat)%8
  const last=f.reactions.last
  const age=last?f.sec-last.at:Infinity
  const ready=f.reactions.bows>108?'tired':'kneel_ready'
  if(f.clear) return 'tired'
  if(last?.chapter==='sebae' && age<.55 && f.chart.notes[last.index].beat>=p.beat) {
    const at=f.chart.notes[last.index].beat
    if(age<.38) {
      if(last.grade==='Miss') return 'miss'
      if(!bowValue(p,at)) return age<.09?'kneel_down':'stand'
      if(age<.19) return 'deep_bow'
      if(age<.32) return 'rise_kneel'
    }
    // Only the last bow of each eight-beat group has time to stand up.
    if(p.pattern!=='A' && (at-p.beat)%8===6) return 'kneel_down'
  }
  if(p.pattern==='A') {
    if(t<.45 || t>=3.45) return 'stand'
    if(t<1.12) return 'hands_together'
    if(t<1.7) return 'kneel_down'
  } else {
    // Stay up across the bar line, then prepare for the next group's first tap.
    const lead=(p.pattern==='B'?4:2)-t
    if(t>=7 || lead>1.5) return 'stand'
    if(lead>.9) return 'hands_together'
    if(lead>.35) return 'kneel_down'
  }
  return ready
}

export class NewYear {
  private title=layer(480,98,320,56,c=>{
    rect(c,482,100,316,52,26,plum,silk)
    text(c,'2월 설날  ·  세배 방송',640,127,25,silk,940)
  })
  private panels=layer(55,198,1170,168,c=>{
    panel(c,64,'세배 카운터')
    panel(c,882,'체력 게이지')
  })
  private pouch=layer(-42,-53,84,105,c=>{
    polygon(c,[-15,-19,-30,-45,-4,-39,2,-49,26,-44,15,-19],gold,plum,3)
    ellipse(c,0,9,34,32,'#ffc63e',plum,3)
    rect(c,-22,-24,44,10,5,'#dd3540',plum)
    circle(c,0,9,23,'#d82b3d',ivory)
    text(c,'복',0,10,30,ivory,940)
  })
  private drop=layer(-13,-21,26,36,c=>{
    polygon(c,[0,-19,10,1,-10,1],'#57cfff')
    circle(c,0,2,10,'#57cfff')
    circle(c,-4,2,3,ivory)
  })

  constructor(private c:Context,private atlas:AtlasManager) {}

  private cheer(ending:number) {
    const {c,atlas}=this
    const rush=smooth(ending/.63), lift=smooth((ending-.36)/.47)
    for(const side of [-1,1]) {
      for(let j=0;j<2;j++) {
        const x=640+side*(553-j*128)
        ellipse(c,x,575,54,9,'#8131274d')
        atlas.draw(c,'kimong/hd-success',x,575-22*rush*Math.abs(Math.sin(ending*9+j*2+side)),116,0,1,1,side>0)
      }
      // Approach below the side labels, then jump up beside her, behind the performer.
      const x=640+side*(300-106*rush)
      ellipse(c,x,580-21*rush,59,10,'#8131274d')
      atlas.draw(c,'kimong/hd-success',x,580-21*rush-31*lift,133+50*lift,1,1,1,side>0,-side*.14*lift)
    }
  }

  private dizzy(x:number,top:number,ending:number) {
    const {c}=this
    // Leave room for the front star above the hair and the back star below the banner.
    const y=top-30, rx=76, ry=14
    c.save()
    ellipse(c,x,y,rx,ry,'transparent','#67262da8',4)
    ellipse(c,x,y,rx,ry,'transparent','#ffe98bdb',2)
    c.lineJoin='round'
    c.strokeStyle=plum
    c.lineWidth=1.5
    for(let i=0;i<3;i++) {
      const angle=ending*5.6+i*tau/3
      const sx=x+rx*Math.cos(angle), sy=y+ry*Math.sin(angle)
      spark(c,sx,sy,10.5+Math.sin(angle),gold)
      c.stroke()
      spark(c,sx,sy,4,ivory)
    }
    for(const side of [-1,1]) {
      const t=(ending*1.6+side*.25+1)%1
      c.globalAlpha=Math.sin(t*Math.PI)
      this.drop(c,x+side*(92+16*t),top+48+73*t*t)
    }
    c.restore()
  }

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c,atlas}=this, {beat,sec,clear}=f
    const {bows,stamina,queue,wave}=bowStatus(f,p)
    const rush=p.pattern==='C'
    const low=stamina<27
    const pulse=Math.cos(tau*beat)
    const last=f.reactions.last?.chapter==='sebae'?f.reactions.last:undefined
    const dt=last?sec-last.at:Infinity
    const recent=last && dt<.38
    const missed=recent && last.grade==='Miss'
    const up=recent && p.pattern==='A' && !bowValue(p,f.chart.notes[last.index].beat)
    const perfect=recent && last.grade==='Perfect'
    const hit=recent && !missed?Math.sin(Math.PI*clamp(dt/.38)):0
    const bow=up?0:hit
    const ending=Math.max(0,sec-f.chart.length*f.beatSec)
    atlas.background(c,'sebae')
    if(!clear) this.title(c)
    this.panels(c)
    text(c,String(bows).padStart(3,'0'),175,294,62,bows>=108?gold:ivory,960)
    text(c,'/ 108배',302,300,34,silk,850)
    const tint=low?(Math.cos(sec*14)>0?'#ff912f':'#ffdd48'):mint
    meter(c,926,287,167,stamina,tint)
    text(c,stamina+'%',1139,297,29,tint,930)
    const n=Math.min(10,2+Math.ceil(queue/8))
    if(clear) this.cheer(ending)
    else for(let i=0;i<n;i++) {
      const side=i%2?1:-1, j=Math.floor(i/2)
      const x=640+side*(544-j*84)
      const y=520+(j%2)*54+8*pulse
      const nod=bow*(j%2?.8:1)
      ellipse(c,x,y,62,9,'#8131274d')
      atlas.draw(c,j%2?'expr/idle_sparkle':'expr/idle_grin',x,y,127+j*4,0,1,1-nod*.23,side===1,-side*nod*.18)
    }
    const label=wave?'+'+wave+'명'+(wave===42?'!':''):'대기 '+queue+'명'
    rect(c,118,367,224,49,24,plum,silk)
    text(c,label,230,393,27,wave?gold:ivory,930)
    const status=clear?'이제 쉬세요!':bows>=108?'108배 돌파!!':low?'다리가 후들후들…':rush?'네 명씩 꾸벅!':p.pattern==='B'?'세 명씩 꾸벅!':'한 번만 할게요!'
    rect(c,903,367,292,49,24,plum,silk)
    text(c,status,1049,393,25,low?gold:ivory,900)
    const actor=bowPose(f,p)
    const [height,dx]=bowCells[actor]
    const flat=actor==='deep_bow'
    const wobble=clear?Math.sin(ending*5.2):0
    const x=640+dx+4*wobble, tilt=.045*wobble
    ellipse(c,640+dx,553,flat?156:86,13,'#77262967')
    atlas.draw(c,'ch08-sebae/'+actor,x,554,height,0,1,1,false,tilt)
    if(low && !clear) {
      for(let i=0;i<3;i++) {
        const t=(i*.31+sec*1.9)%1
        this.drop(c,flat?456-27*t:744+27*t,581-height+t*87)
      }
    }
    if(perfect) for(const k of [-1,1]) {
      const x=640+k*(153+dt*157), y=449-dt*301
      this.pouch(c,x,y)
      for(let j=0;j<4;j++) spark(c,x+59*Math.cos(j*1.6+dt),y+59*Math.sin(j*1.6+dt),9+hit*7,ivory)
    }
    if(clear) {
      this.dizzy(x+height*Math.sin(tilt),554-height,ending)
      rect(c,281,106,718,82,34,plum,gold)
      text(c,'세배 그만!! 코코야 좀 쉬어!!',640,148,43,ivory,940)
    }
    const action=clear?'새해 복 듬뿍!':missed?'아이쿠!':recent?up?'기립!':'꾸벅!':rush?'다섯 번!':p.pattern==='B'?'세 번!':'꾸벅 · 기립'
    response(c,f,p,rail,action,'세배')
  }
}
