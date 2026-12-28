import type { AtlasManager } from '../engine/AtlasManager'
import type { Frame } from './StageRenderer'
import type { Lane } from '../engine/ChartLinter'
import type { defense } from './ch07_turret'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, text, type Context } from './Drawing'
import { keyGuide } from './KeyGuides'

const shadow='#070d19', rim='#919fb2', steel='#33445b'
export const intact='#55f891', danger='#ff4549'

export function bezel(c:Context,x:number,y:number,w:number,h:number,fill:string,border=rim) {
  rect(c,x,y,w,h,3,shadow)
  polygon(c,[x+2,y+2,x+w-2,y+2,x+w-8,y+8,x+8,y+h-8,x+2,y+h-2],border)
  polygon(c,[x+2,y+h-2,x+w-2,y+h-2,x+w-2,y+2,x+w-8,y+8,x+8,y+h-8],'#1b2436')
  rect(c,x+6,y+6,w-12,h-12,1,fill,shadow)
}

function wire(color:string) {
  return layer(-63,-64,126,114,c=>{
    c.shadowColor=color
    for(const shape of [
      [-50,26,-35,8,35,8,50,26,35,37,-35,37],[-26,11,-22,-22,22,-22,26,11,0,20],
      [-15,-15,-15,-35,15,-35,15,-15,0,-7],[-50,26,0,20,50,26,0,37]
    ]) polygon(c,shape,'#10242a',color,1.6)
    for(const k of [-1,1]) {
      polygon(c,[k*12,-15,k*12,-44,k*21,-51,k*44,-44,k*44,-16,k*31,-9],'#13242d',color,1.8)
      for(let i=0;i<4;i++) {
        const x=k*(22+i%2*11),y=-37+Math.floor(i/2)*11
        circle(c,x,y,4,'transparent',color,1.3)
      }
      for(let y=-4;y<=8;y+=6) rect(c,k*8-6,y,12,2,0,color)
    }
  })
}

function consoleFrame(c:Context) {
  bezel(c,0,536,1280,184,steel)
  for(const x of [14,219,1000,1265]) {
    for(const y of [554,702]) {
      circle(c,x,y,5,rim,shadow)
      rect(c,x-3,y-1,6,2,0,steel)
    }
    for(let i=0;i<16;i++) rect(c,x-5,574+i*7,10,4,1,shadow)
  }

  bezel(c,230,553,760,152,'#091824')
  for(let i=0;i<6;i++) rect(c,245,570+20*i,730,1,0,'#25405575')

  bezel(c,1010,540,242,172,'#133233')
  c.save()
  c.beginPath();c.rect(1018,548,226,156);c.clip()
  for(let x=1020;x<1250;x+=22) rect(c,x,548,1,156,0,'#226353')

  c.restore()
  bezel(c,28,548,180,154,'#0c1d21')
  c.save();c.translate(38,559)
  for(let i=0;i<8;i++) {
    rect(c,i*23,0,1,133,0,'#23403c')
    if(i<6) rect(c,0,i*23,160,1,0,'#23403c')
  }
  for(const k of [-1,1]) {
    c.save();c.translate(80,0);c.scale(k,1)
    polygon(c,[19,1,79,1,79,111,63,87,68,66,42,62,32,43,38,24,18,20],'#35473e')
    polygon(c,[0,79,28,86,39,76,70,84,80,132,0,132],'#345147')
    rect(c,38,91,11,11,0,'#66ff83',shadow)
    c.restore()
  }

  c.restore()
}

function minimap(c:Context,f:Frame,state:ReturnType<typeof defense>) {
  c.save();c.translate(38,559)
  if(state.victory) {
    const age=f.sec-state.final!.at
    circle(c,80,51,10+40*((age*1.8)%1),'#57ff8722',mint,2)
    text(c,'PING!',80,52,19,mint)
  } else {
    c.fillStyle=danger
    for(const wave of state.waves) {
      const t=1-(wave.beat-f.beat)/wave.lead
      if(t<0 || t>1.15 || f.reactions.events.has(wave.index)) continue
      const side=wave.lane==='left'?-1:1
      c.fillRect(76+side*(11+26*t),7+71*t,7,7)
    }
  }
  rect(c,17,70,126,50,0,'transparent','#c4e9d8a8')
  c.restore()
}

function banner(win:boolean) {
  const half=win?70:56
  return layer(-216,-half,432,half*2,c=>{
    bezel(c,-216,-half,432,half*2,'#142139',win?gold:rim)
    rect(c,-203,13-half,406,half*2-26,1,'transparent','#586888')
    rect(c,-201,15-half,402,32,0,'#253859')
    for(const k of [-1,1]) {
      rect(c,k*133-54,30-half,108,2,1,'#8c734f')
      ellipse(c,k*66,31-half,4,4,gold)
    }
    text(c,win?'VICTORY':'DEFEAT',0,32-half,18,gold,900)
    if(win) {
      text(c,'우리마을의 영웅이야',0,1,32,gold,950)
      text(c,'31:23 패자전 생존! · 아군 터렛 2 / 상대 0',0,36,22,'white',900)
    } else text(c,'패자전 방어 실패 · 상대 거점 생존',0,18,22,'#ff9691',950)
  })
}

export class DefenseConsole {
  private frame=layer(0,536,1280,184,consoleFrame)
  private wires=[wire(intact),wire(danger)]
  private banners=[banner(false),banner(true)]
  private portraits

  constructor(atlas:AtlasManager) {
    // Match the eye line across poses. The ponytail extends to the right.
    const portrait=(pose:string,offset:number)=>layer(1018,548,226,156,c=>{
      atlas.draw(c,'commander/'+pose,1131+offset,766,216)
      for(let y=549;y<704;y+=4) rect(c,1018,y,226,1,0,'rgba(42,255,134,0.10)')
    },2)
    this.portraits={focus:portrait('focus',15),alert:portrait('alert',13),victory:portrait('victory',10)}
  }

  draw(c:Context,f:Frame,state:ReturnType<typeof defense>,focus:Lane|undefined) {
    const {victory,final,hp,lost,warning}=state
    const blink=Math.sin(f.sec*9)>0
    this.frame(c)
    minimap(c,f,state)
    for(const side of [-1,1]) {
      const lane=side<0?'left':'right'
      const x=610+side*300, bad=warning?.lane===lane, color=bad?danger:intact
      this.wires[+bad](c,x,615)
      text(c,hp[lane]+'%',x,677,23,color,900)
      keyGuide(c,f,610+side*115,663,lane,focus===lane)
      for(let i=0;i<5;i++) rect(c,610+side*(139+i*20)-5,597,11,8,1,i<4 || blink?gold:'#44362d')
    }
    text(c,'MISSILE TURRET    /    BASE DEFENSE',610,576,15,'#8fa9c1',760)
    text(c,lost?'상대 거점 생존':victory?'터렛 2기 생존!':warning?'위험! 터렛 피격 경고!':'터렛 2기 · 마인 매복',
      610,606,27,victory?mint:warning || lost?'#ff8476':gold,940)
    this.portraits[state.portrait](c)
    circle(c,1031,562,4,blink?mint:'#28745f')
    if(final) {
      c.save()
      const pop=.94+.06*clamp((f.sec-final.at)/.08)
      c.translate(610,153);c.scale(pop,pop)
      this.banners[+victory](c)
      c.restore()
    }
  }
}
