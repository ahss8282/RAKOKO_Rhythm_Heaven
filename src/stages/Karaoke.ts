import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { circle, clamp, ellipse, gold, layer, mint, rect, spark, tau, text, type Context } from './Drawing'
import { dark, ivory, response } from './Part2Hud'
import { impact } from './Part3Hud'
import type { Frame } from './StageRenderer'

const pink='#ff84cf', aqua='#79ffef', violet='#40175d'
const lyrics='♪ 통통 튀어라 짐볼 노래방 ♪'
const colors=[pink,aqua,gold]
const captions=['고음 준비!','메!','메-에!','메-에-에!']
const panelWidth=408, panelHeight=456, panelTop=80
const panelX=[20,436,852]
const crowd=[141,339,941,1139], frontRow=[494,786]
// Floor-relative registration of the gymball in each trimmed drawing.
// The raised arm and flailing leg make the silhouette center unreliable.
const singer={
  sit_neutral:[0,400], bounce_squash:[0,346], bounce_up:[16,405],
  high_note_vibrato:[30,390], wobble_miss:[14,370]
}

// Two five-beat windows per C phrase, also relative to the practice loop.
export function karaokeSplit(beat:number,p:Phrase) {
  return p.pattern==='C' && beat>=p.beat && beat<p.beat+p.length && (beat-p.beat)%8>=3
}

export class Karaoke {
  private sticks=[aqua,pink].map(color=>layer(-17,-106,34,110,c=>{
    rect(c,-12,-103,24,78,12,color+'44')
    rect(c,-7,-99,14,69,7,color,ivory)
    rect(c,-9,-30,18,33,5,dark,ivory)
  }))
  private remote=layer(11,482,176,99,c=>{
    rect(c,17,492,165,76,14,violet,pink)
    for(let i=0;i<6;i++) circle(c,35+23*(i%3),513+27*Math.floor(i/3),7,i%2?pink:aqua)
    circle(c,119,510,9,mint);circle(c,153,510,9,mint)
    ellipse(c,136,521,28,15,mint)
    for(const x of [119,153]) circle(c,x,510,4,dark)
    text(c,'코코구리',135,550,17,ivory,900)
  })
  private readonly badge=layer(0,0,138,40,c=>{
    rect(c,2,2,134,36,18,'#251848ef',gold)
    for(const [i,h] of [8,16,24,14,8].entries()) rect(c,14+i*5,20-h/2,3,h,1.5,gold)
    text(c,'염소 모드',84,21,21,ivory,920)
  })
  private readonly feed:Context
  constructor(private c:Context,private atlas:AtlasManager) {
    const camera=document.createElement('canvas')
    camera.width=panelWidth
    camera.height=panelHeight
    this.feed=camera.getContext('2d',{alpha:false})!
  }

  // Keep the complete room in stage coordinates. The sensor crops the
  // middle of the room, with enough overscan for a small vibrato shake.
  private camera(c:Context,f:Frame,p:Phrase,split:boolean,local:number) {
    const {beat,sec}=f
    const {hit,miss,age,hop}=impact(f,p)
    let echo=0
    for(let i=f.chart.cues.length-1;i>=0;i--) {
      const cue=f.chart.cues[i]
      if(cue.beat<p.beat || beat-cue.beat>=1) break
      if(cue.beat<=beat) {echo=Math.sin(Math.PI*(beat-cue.beat));break}
    }
    const lift=hop||.54*echo
    const actor=miss?'wobble_miss':split?'high_note_vibrato':
      hit?age<.105?'bounce_squash':'bounce_up':
      echo>.25?beat%1<.35?'bounce_squash':'bounce_up':'sit_neutral'
    const phase=Math.cos(beat*tau)
    c.save()
    if(split) {
      const shake=local>=4?1+2.2*hop:0
      c.translate(-panelX[1]+shake*Math.sin(sec*47),-panelTop+shake*Math.cos(sec*38))
    }
    this.atlas.background(c,'ch11')
    for(let j=0;j<4;j++) {
      const x=128+j*342+143*Math.sin(sec*2.1+j*.55)
      c.beginPath()
      c.moveTo(629,179);c.lineTo(651,179);c.lineTo(x+128,566);c.lineTo(x-128,566)
      c.fillStyle=j%2?'#ff75e333':'#78ffff33'
      c.fill()
    }
    spark(c,640+49*Math.cos(sec*5),139+42*Math.sin(sec*5),21,ivory)
    for(let i=0;i<(split?2:5);i++) {
      const t=(i*.37+Math.max(0,sec)*.61)%1
      const x=split?489+i*302:100+i*266
      text(c,i%2?'♪':'♫',x+27*Math.cos(t*tau),475-327*t,39+10*Math.sin(t*Math.PI),colors[i%3],970)
    }
    const [dx,h]=singer[actor], scale=split?.92:1, floor=split?466:525
    ellipse(c,640,floor-5,actor==='bounce_squash'?123:99,12,'#160a42aa')
    this.atlas.draw(c,'ch11-karaoke/'+actor,640+dx*scale,floor,(h+lift*7)*scale,0,1,1,false)
    const fans=split?frontRow:crowd
    for(let i=0;i<fans.length;i++) {
      const x=fans[i], d=x<640?1:-1
      const bottom=(split?521:553)+(i%2?8:0)-29*lift+5*phase
      c.save();c.translate(x+d*(split?42:72),bottom-26)
      c.rotate(d*.36+.42*Math.sin(beat*Math.PI+i))
      this.sticks[i%2](c);c.restore()
      this.atlas.draw(c,hit?'kimong/hd-success':i%2?'expr/idle_sparkle':'expr/idle_grin',
        x,bottom,split?100:145,i,1,1,d<0,d*phase*.047)
    }
    if(split) {
      const y=489+4*Math.sin(sec*7)
      c.beginPath()
      for(let i=0;i<=100;i++) {
        c.lineTo(440+i*4,y+Math.sin(i*.65-sec*27)*(13+19*hop)*Math.sin(i*Math.PI/100))
      }
      c.lineWidth=4;c.strokeStyle=ivory;c.stroke()
      rect(c,541,y-26,198,52,24,violet,pink)
      text(c,captions[Math.min(3,Math.floor(local)-3)],640,y+1,32+3*hop,gold,970)
    }
    c.restore()
    if(split) this.badge(c,12,12)
  }

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c}=this
    const local=Math.max(0,f.beat-p.beat)%8
    const high=p.pattern==='C', double=p.pattern==='B'
    if(karaokeSplit(f.beat,p)) {
      this.camera(this.feed,f,p,true,local)
      c.fillStyle='#1e103b';c.fillRect(0,0,1280,720)
      c.strokeStyle='#ff88df';c.lineWidth=2
      for(let i=0;i<panelX.length;i++) {
        const x=panelX[i]
        c.strokeRect(x-1,panelTop-1,panelWidth+2,panelHeight+2)
        c.drawImage(this.feed.canvas,x,panelTop)
      }
      circle(c,139,568,7,'#ff4168')
      text(c,'LIVE · 3분할',222,569,23,ivory,900)
    } else {
      this.camera(c,f,p,false,local)
      rect(c,810,179,354,73,25,dark,pink)
      text(c,high?'고음 준비!':double?'통통!  퉁퉁!':'통 · 통 · 쉬고 · 통',987,217,37,ivory,940)
      this.remote(c)
    }
    rect(c,387,542,506,52,22,dark,pink)
    text(c,lyrics,640,569,34,ivory,920)
    c.save()
    c.beginPath();c.rect(413,543,454*clamp(local/8),51);c.clip()
    text(c,lyrics,640,569,34,pink,920)
    c.restore()
    const listen=double?local%4<2:local<4
    const action=listen?'먼저 듣기':high?'메–에–에!':double?'퉁! 퉁!':local>=6&&local<7?'한 박 쉬고!':'통통 · 통!'
    response(c,f,p,rail,action,high?'비브라토':'바운스')
  }
}
