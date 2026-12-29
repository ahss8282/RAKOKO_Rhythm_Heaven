import type { AtlasManager } from '../engine/AtlasManager'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { confetti, night, sky, white } from './RemixStage'
import { closing, farewell } from './final_patterns.json'
import type { Frame } from './StageRenderer'

const cream='#fff1ce'

export class FinaleStage {
  constructor(private c:Context,private atlas:AtlasManager) {}

  draw(f:Frame) {
    const row=f.reactions.onBeat(closing.cover)
    if(f.beat>=closing.cover && row && row.grade!=='Miss') {
      this.encore(f,Math.max(0,f.sec-Math.max(closing.cover*f.beatSec,row.at)))
      return 'encore'
    }
    this.blackout(f,!!row && row.grade==='Miss')
    return f.beat<closing.click?'blackout':row?.grade==='Miss'?'offline':'mic'
  }

  private reject=layer(-109,-48,218,96,c=>{
    rect(c,-106,-43,212,86,10,'#fff6e7','#cc1636')
    rect(c,-98,-35,196,70,6,'transparent','#cc1636')
    text(c,'[반려!]',0,2,51,'#ca1736',980)
  })

  private led=layer(-72,-72,144,144,c=>{
    circle(c,0,0,28,'#ff123426')
    circle(c,0,0,19,'#ff1736')
    circle(c,0,0,17,'#ff2443','#ff9da1',3)
    circle(c,-4,-4,7,'#fff1ee')
  })

  private blackout(f:Frame,missed:boolean) {
    const {c,atlas}=this, elapsed=(f.beat-closing.blackout)*f.beatSec
    c.fillStyle='#000';c.fillRect(0,0,1280,720)
    if(elapsed<.19) {
      const y=1-smooth(elapsed/.091),x=1-smooth((elapsed-.084)/.106)
      const w=1280*x,h=4+716*y
      c.fillStyle='#aefff2';c.fillRect(640-w/2,360-h/2,w,h)
      c.fillStyle=white;c.fillRect(640-w*.46,358,w*.92,4)
      return
    }
    c.save()
    c.globalAlpha=smooth((elapsed-.19)/.18)
    text(c,missed?'방종 실패…':'방종 완료! 내일 또 봐!',640,312,34,'#b9bec6',680)
    if(f.beat>=closing.click && !missed) {
      const phase=clamp(f.beat-closing.click)
      c.globalAlpha=.82+.18*Math.cos(phase*tau)
      rect(c,424,383,432,110,22,'#21090e','#b83246')
      this.led(c,478,438)
      text(c,'ON AIR?',609,441,43,'#ff465b',960)
      text(c,'딸깍!',773,439,35,white,940)
      atlas.draw(c,'kimong/peek',996-108*smooth(phase),478-23*Math.sin(phase*Math.PI),125,0,1,1,true)
      text(c,'D / J / →    [반려!]  방송 재개 차단',640,559,27,white,840)
    } else if(missed && f.beat>=closing.cover+4) {
      text(c,'방종 후에 이모챗을 안 열었어요! 내일은 무사고가 가능할까요?',640,409,31,'#a3a8b5',700)
    }
    c.restore()
  }

  private encore(f:Frame,age:number) {
    const {c,atlas}=this, turn=smooth((age-.31)/.24)
    const lastBar=f.beat>=closing.cover+4
    if(age<.31) {
      c.fillStyle='#030406';c.fillRect(0,0,1280,720)
      const shut=smooth(age/.084)
      rect(c,424,383,432,110,22,'#301922','#ff5269')
      this.led(c,478,438)
      text(c,'ON AIR?',650,441,43,'#ff465b',960)
      rect(c,414,371,452,134*shut,15,'#19283cff',mint)
      for(const x of [438,778]) rect(c,x,363,63,19,5,'#95a5bb',night)
      if(shut>.97) {
        text(c,'🔒  OFFLINE',640,446,48,mint,940)
        text(c,'탁!',640,303,74,white,980)
      }
      return
    }
    sky(c,'#ffce71','#6ff5cb')
    c.save()
    c.translate(640,353);c.rotate(age*.23)
    // One path for all the rays avoids retaining a full-screen bitmap.
    c.beginPath()
    for(let i=0;i<20;i++) {
      c.rotate(tau/20)
      c.moveTo(0,0);c.lineTo(-93,-810);c.lineTo(56,-810);c.closePath()
    }
    c.fillStyle='#ffffec59';c.fill()
    c.restore()
    c.save()
    c.translate(640,360)
    c.rotate((turn-1)*Math.PI)
    const scale=.32+.68*turn+.08*Math.sin(clamp(age/.54)*Math.PI)
    c.scale(scale,scale)
    for(const d of [-1,1]) {
      const x=d*396
      polygon(c,[x,-202,x+d*178,-253,x+d*126,-171,x+d*172,-81,x,-114],gold,night,4)
      spark(c,d*525,-45,31,white)
    }
    rect(c,-460,-275,920,133,29,night)
    rect(c,-451,-266,902,115,22,'transparent',mint)
    text(c,'무사고 1일 차 달성!',0,-205,81,white,980)
    ellipse(c,0,247,535,47,'#10b883')
    const bob=Math.sin((f.beat%1)*Math.PI)
    const wave=lastBar?'group_wave':'closeup_wave'
    atlas.draw(c,'ch12-signoff/'+wave,0,lastBar?242-12*bob:265,lastBar?356:386+5*bob,
      0,1,1,false,.045*Math.sin(age*9))
    for(let i=0;i<6;i++) {
      const dx=169+(i%3)*152, dir=i<3?1:-1
      const bounce=Math.sin(Math.PI*((f.beat+i/5)%1))
      atlas.draw(c,lastBar?'kimong/hd-success':'kimong/success',dir*dx,
        247-bounce*(lastBar?67:31),160+(i%3)*10,Math.floor(f.beat*4),1,1,dir>0)
    }
    c.save()
    c.translate(-374,-33); c.rotate(-8*Math.PI/180)
    c.scale(1.5,1.5)
    this.reject(c,0,0)
    c.restore()
    c.save()
    c.translate(367,-30);c.rotate(.065)
    rect(c,-158,-45,316,90,23,night,cream)
    text(c,'●  OFFLINE',0,3,44,mint,980)
    c.restore()
    c.restore()
    confetti(c,age,[gold,'#ff6685','#6b5edc',white])
    rect(c,270,605,740,84,42,night)
    text(c,farewell,640,649,48,mint,960)
    if(age<1.35) {
      c.save()
      c.translate(640,403);c.rotate(-8*Math.PI/180)
      rect(c,-422,-57,844,114,18,cream,'#c91b3b')
      text(c,'[민원 반려! 방종 확정!]',0,1,67,'#c91b3b',980)
      c.restore()
    }
  }
}
