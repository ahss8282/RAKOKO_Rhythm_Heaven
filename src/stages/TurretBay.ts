import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import type { Frame } from './StageRenderer'
import { defense } from './ch07_turret'
import { bezel, danger, DefenseConsole, intact } from './DefenseConsole'
import { laneColor } from './KeyGuides'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'

const dark='#101627', steel='#536075', light='#abb9c8'
type Defense=ReturnType<typeof defense>
type Wave=Defense['waves'][number]
const lanes=['left','right'] as const
const direction=(lane:Wave['lane'])=>lane==='left'?-1:1
const mineX=(lane:Wave['lane'],slot:number)=>640+direction(lane)*(181-68*slot)
const mineY=(practice:boolean,slot:number)=>(practice?409:468)-slot*32

function launcherParts(lit:string,bore:string) {
  return {
    base:layer(-116,-94,232,118,c=>{
      polygon(c,[-110,-9,-77,-43,73,-43,110,-9,93,12,63,21,-77,21,-102,12],steel,dark,5)
      polygon(c,[-109,-9,-75,-44,74,-44,109,-9,78,0,-77,0],'#8e97a3',dark,4)
      rect(c,-64,-13,128,30,4,'#192638',dark)
      for(let i=-3;i<=3;i++) rect(c,i*17-5,-6,10,16,1,lit)
      polygon(c,[-54,-18,-39,-90,40,-90,54,-18,30,-10,-33,-10],steel,dark,4)
      for(let i=0;i<4;i++) rect(c,-42,-64+i*12,84,7,1,dark)
    }),
    head:layer(-104,-188,208,193,c=>{
      rect(c,-21,-176,42,93,5,light,dark)
      rect(c,-14,-164,28,50,4,dark)
      rect(c,-9,-158,18,9,2,lit)
      for(const side of [-1,1]) {
        c.save();c.scale(side,1)
        polygon(c,[9,-85,9,-165,27,-183,84,-173,99,-158,96,-77,71,-63,23,-65],steel,dark,5)
        polygon(c,[12,-163,28,-180,83,-170,93,-158,75,-151],light)
        polygon(c,[78,-151,96,-158,94,-80,77,-70],'#354056',dark,3)
        rect(c,13,-157,66,79,6,'#26304a',dark)
        for(let i=0;i<4;i++) {
          const x=32+i%2*28,y=-138+Math.floor(i/2)*34
          circle(c,x,y,13,dark,'#7f8ba0',2)
          circle(c,x,y,8,bore)
          circle(c,x-2,y-3,3,'#ffc6ac')
        }
        rect(c,24,-75,44,6,1,lit)
        rect(c,62,-45,22,34,3,steel,dark)
        for(let i=0;i<3;i++) polygon(c,[63,-40+i*9,80,-45+i*9,80,-40+i*9,63,-35+i*9],gold)
        circle(c,88,-3,5,light,dark)
        c.restore()
      }
      rect(c,-20,-118,40,40,5,light,dark)
      circle(c,0,-98,15,steel,dark,3)
      circle(c,0,-98,8,lit)
    },2)
  }
}
function launcherGlow(color:string) {
  return layer(-162,-66,324,132,c=>{
    c.shadowColor=color
    ellipse(c,0,0,129,35,'transparent',color,4)
  })
}

export class TurretBay {
  private hud:DefenseConsole
  private launchers=new Map<string,ReturnType<typeof launcherParts>>()
  private rings=new Map<string,ReturnType<typeof layer>>()

  constructor(private c:Context,private atlas:AtlasManager) {
    this.hud=new DefenseConsole(atlas)
    this.launchers.set(intact,launcherParts(intact,'#b54339'))
    for(const color of [danger,laneColor('left'),laneColor('right')]) {
      this.launchers.set(color,launcherParts(color,color))
      this.rings.set(color,launcherGlow(color))
    }
  }

  draw(f:Frame,phrase:Phrase) {
    const {c,atlas}=this
    const beat=Math.max(0,f.beat), b=Math.floor(beat), pulse=Math.exp(-(beat-b)*5)
    const act=phrase.pattern==='cut'?'A':phrase.pattern
    const state=defense(f.reactions,f.sec)
    const {final,hp,mines,warning}=state
    const cue=f.chart.cues.find(cue=>cue.beat===b && cue.name.startsWith('cue_ch07_'))
    const focus=cue?cue.name.includes('left')?'left':'right':state.waves.find(w=>w.beat===b)?.lane

    atlas.background(c,'ch07')
    for(const lane of lanes) {
      const side=direction(lane), x=640+side*324
      const active=focus===lane, color=laneColor(lane)
      const bad=warning?.lane===lane
      const age=bad?f.sec-f.reactions.events.get(warning.index)!.at:Infinity
      const flash=bad && Math.floor(age*14)%2===0
      const lit=flash?danger:active?color:intact
      const parts=this.launchers.get(lit)!
      const shake=bad?9*(1-age/.4)*Math.sin(age*106):0
      ellipse(c,x,458,124,29,'#151727ab')
      if(lit!==intact) this.rings.get(lit)!(c,x,454)
      parts.base(c,x+shake,458)
      parts.head(c,x+shake,458-(active?6*pulse:0))
      if(flash) this.damage(c,x+shake,458)
      this.labels[lane](c,x+side*137,247)
      this.health(c,x,247)
      if(active || bad) rect(c,x-108,230,216,34,4,'transparent',bad?danger:color)
      text(c,hp[lane]+'%',x+68,248,18,flash?'white':intact,900)

      const last=f.reactions.last
      const cheer=state.victory || (last?.chapter==='ch07' && last.grade!=='Miss' &&
        f.chart.notes[last.index].lane===lane && f.sec-last.at<.36)
      const spotter=bad || state.lost?'kimong/glare':cheer?'kimong/hd-success':'expr/idle_sparkle'
      ellipse(c,x+side*185,501,71,12,'#11142788')
      atlas.draw(c,spotter,x+side*185,498-pulse*(cheer?18:5),145,cheer?1:0,1,1,side>0,side*.04)

      // Each pair of lit caps marks a bank of buried mines. A hit empties
      // only its own slot. In drills the field sits above the timing guide.
      for(const [slot,count] of mines[lane].entries()) {
        if(!count) continue
        const mx=mineX(lane,slot),my=mineY(!!f.practice,slot)
        this.charges[Number(beat%1<.56)](c,mx,my)
      }
    }
    this.assault(f,state)
    this.transmission(f,act,state)
    if(!final) this.sequence(f,act==='C',act)
    this.hud.draw(c,f,state,focus)
  }

  // The second unit in B follows the first down the same approach. In C
  // each attacker enters on its own call, including FINAL's three-note tail.
  private assault(f:Frame,state:Defense) {
    const c=this.c, beat=Math.max(0,f.beat)
    let message=''
    for(let i=state.waves.length-1;i>=0;i--) {
      const wave=state.waves[i]
      const {index,lane,slot,lead,chain,followUp}=wave
      const row=f.reactions.events.get(index)
      const age=row?f.sec-row.at:Infinity
      const hero=state.victory && row===state.final
      if(row) {
        if(age<0 || age>=(hero?.965:.4)) continue
      } else if(beat<wave.beat-lead || beat>wave.beat+.5) continue
      const side=direction(lane), x=mineX(lane,slot), y=mineY(!!f.practice,slot)
      if(!row) {
        const t=clamp(1-(wave.beat-beat)/lead)
        const travel=followUp?1.28*t-.28:t
        const u=clamp(travel)
        this.swarm(640+side*67+(x-640-side*67)*u,211+u*(y-232)+Math.min(0,travel)*141,
          .54+.49*u,beat+i)
      } else if(row.grade==='Miss') {
        const t=smooth(age/.27)
        this.swarm(x+(640+side*275-x)*t,y-25-49*t,1.05,beat+i)
      } else {
        if(age<.13) {
          const t=clamp(age/.13)
          this.swarm(x,y-46-30*t,1,beat+i)
          this.atlas.draw(c,'scv/hero_mine',x,y-40*t,46+45*t,0,1,1,false,side*.12*t)
        }
        if(age>=.065) this.explosion(x,y-58,age-.065,hero)
        // Draw back to front, but let the most recent hit own the caption.
        if(!message && age<.4)
          message=chain?'펑! 영웅 마인 연쇄 폭발!':followUp?'펑! 후속 부대 요격!':'펑! 마인 요격!'
      }
    }
    if(state.warning) {
      const wrong=f.reactions.events.get(state.warning.index)!.wrongLane
      message=wrong?'반대쪽 터렛!':'위험! 터렛 피격 경고!'
    }
    if(message && !state.final) {
      const color=state.warning?'#ffa999':gold
      rect(c,475,164,330,44,8,state.warning?'#741831':'#101522ed',color)
      text(c,message,640,187,24,color,950)
    }
  }

  private damage=layer(-113,-195,226,220,c=>{
    polygon(c,[-110,-10,-75,-45,-92,-78,-96,-154,-74,-181,-20,-166,
      0,-180,20,-166,74,-181,96,-154,92,-78,75,-45,110,-10,70,19,-70,19],
      '#ff273964',danger,4)
  })
  private health=layer(-109,-18,218,36,c=>{
    rect(c,-107,-16,214,32,3,dark,steel)
    for(let i=0;i<20;i++) rect(c,-99+i*7,-8,5,16,1,intact)
  })

  private labels={left:this.label('①','left'),right:this.label('②','right')}
  private label(number:string,lane:'left'|'right') {
    return layer(-27,-27,54,54,c=>{
      circle(c,0,0,25,dark,laneColor(lane))
      text(c,number,0,1,37,'white',960)
    })
  }

  private inset=layer(840,83,427,144,c=>{
    bezel(c,843,86,420,136,'#291f32','#cf8b76')
    rect(c,851,94,404,36,0,'#4e2337')
    text(c,'상대 진영 (엘리전)',942,113,20,'#ffede0',920)
    for(let i=0;i<8;i++) {
      const x=851+48*i
      polygon(c,[x,198,x+32,170-i%3*8,x+53,204,x+19,212],'#532c45')
    }
    for(let i=0;i<26;i++) rect(c,860+i*15,147+33*(i%2),6,2,0,'#d6867a41')
    rect(c,858,204,388,6,2,'#130e21')
  })
  private column=layer(-5,-31,115,42,c=>{
    for(const [x,y] of [[0,-12],[28,3],[59,-8]]) {
      rect(c,x,y-11,31,15,6,'#3595ca',dark)
      for(let j=0;j<4;j++) circle(c,x+5+7*j,y+1,3,'#27384d','#74dcff',1)
      rect(c,x+6,y-18,19,10,3,'#80e1ff',dark)
      rect(c,x+19,y-15,22,4,1,'#d6fbff')
      rect(c,x+10,y-17,7,5,1,'#1677db')
    }
  },2)
  private hive=layer(-47,-67,94,73,c=>{
    ellipse(c,0,-3,43,8,'#110d1e')
    for(const d of [-1,1]) {
      polygon(c,[0,-36,d*29,-40,d*35,-58,d*42,-26,d*25,-2,0,0],'#a82040',dark,3)
      polygon(c,[d*25,-14,d*35,-30,d*36,-41,d*39,-26],'#ff8c6a')
    }
    ellipse(c,0,-23,27,24,'#d52e47',dark,3)
    polygon(c,[-20,-20,0,-61,20,-20,0,-6],'#70213b',dark,3)
    ellipse(c,0,-28,9,15,'#ff675e','#2e1830',3)
    ellipse(c,0,-29,4,9,'#ffdf6b')
    for(let j=-2;j<=2;j++) circle(c,14*j,-6,7,'#bc293e','#40152b',2)
  },2)
  private fire=layer(-25,-64,50,70,c=>{
    for(const d of [-1,1]) circle(c,5*d,-43+d*8,10,'#c8928f8a')
    polygon(c,[-19,-4,-18,-27,-11,-18,0,-42,7,-19,20,-31,14,-3,0,3],'#ff6624')
    polygon(c,[-9,-4,-9,-15,0,-11,6,-27,11,-4,0,1],'#ffe271')
  })
  private smoke=layer(-25,-22,50,44,c=>{
    circle(c,-9,2,11,'#a88b9ca8')
    circle(c,4,-4,14,'#deaaaa9c')
    circle(c,10,7,9,'#b58ba4ba')
  })
  private target=layer(-45,-39,90,78,c=>{
    circle(c,0,0,29,'transparent',gold,2)
    for(const d of [-1,1]) {
      rect(c,d*32-9,-1,18,3,0,gold)
      rect(c,-1,d*27-9,3,18,0,gold)
    }
  })
  private baseStatus=layer(24,151,342,65,c=>{
    rect(c,27,154,336,57,5,'#0a101def','#95795b')
    text(c,'본진 전소 · 터렛 2기 생존',195,184,25,gold,900)
  })

  private transmission(f:Frame,act:'A'|'B'|'C',state:Defense) {
    const c=this.c, beat=Math.max(0,f.beat)
    const {victory,final,enemyHP,hits}=state
    const chain=act==='C', buildings=victory?0:chain?1:act==='B' || f.chart.track==='remix-2'?2:3
    const listen=chain && beat%8<4 && !final
    const at=chain?1010:buildings===2?944:870
    const u=at+(chain?Math.min(39,hits*3):35*smooth((beat%16)/16))
    const status='건물 '+buildings+(chain && !victory?' · '+enemyHP+'%':'')
    this.baseStatus(c)
    this.inset(c)
    text(c,status,1237,113,20,victory?mint:gold,900,'right')
    this.column(c,u,184+2*Math.sin(beat*tau))
    if(!victory) {
      if(buildings===3) this.hive(c,1032,198)
      if(!chain) this.hive(c,1120,194)
      this.hive(c,1202,197)
      if(beat%1<.55) {
        rect(c,u+100,165,Math.max(3,1193-u-100-(chain?0:buildings===2?82:170)),3,1,'#80dbff')
      }
      if(chain) this.target(c,listen?1124+78*smooth((beat%8)/3):1202,166)
    }
    const burn=chain?1168:buildings===2?1086:1000
    this.fire(c,burn,194+3*Math.cos(f.sec*17))
    if(victory || hits>0) {
      this.fire(c,burn+60,196+4*Math.sin(f.sec*14))
      this.smoke(c,burn+5,168-15*((beat%1)+Math.min(hits,5)/5))
    }
    if(!victory) rect(c,858,204,Math.max(3,3.88*enemyHP),6,2,'#ff5262')
  }

  private memoryPanel=layer(454,89,372,69,c=>bezel(c,455,90,370,67,'#101629'))

  private sequence(f:Frame,chain:boolean,act:string) {
    const c=this.c, beat=Math.max(0,f.beat), length=chain?8:4
    const start=Math.floor(beat/length)*length, i=Math.floor(beat-start)
    const group=f.chart.notes.filter(n=>n.beat>=start && n.beat<start+length)
    const listen=i<length/2
    const label=listen?chain?'기억!':'경보!':chain?'연쇄!':act==='B' && i===3?'후속!':'요격!'
    this.memoryPanel(c)
    text(c,label,526,125,25,listen?gold:mint,930)
    group.forEach((n,j)=>{
      const color=laneColor(n.lane), result=f.reactions.onBeat(n.beat)
      const x=692+(j-(group.length-1)/2)*53
      const lit=listen?(!chain || j===i):n.beat===Math.floor(beat)
      rect(c,x-21,105,42,38,6,lit?color:'#222a45',color)
      text(c,result?result.grade==='Miss'?'×':'✓':n.lane==='left'?'L':'R',x,125,24,
        lit?dark:result?.grade==='Miss'?'#ff877a':'white',930)
    })
  }

  private charges=[false,true].map(hot=>layer(-39,-37,78,55,c=>{
    ellipse(c,0,0,35,12,'#16111dcc',hot?'#ffba55':'#886149',2)
    ellipse(c,0,-3,24,8,'#292539',dark)
    rect(c,-15,-14,30,12,3,steel,dark)
    rect(c,-3,-22,6,12,1,light,dark)
    circle(c,0,-22,hot?13:9,'#ff483938')
    circle(c,0,-22,7,hot?'#ff4839':'#ad3434',dark)
    circle(c,-1,-24,3,hot?'#fffaa0':'#ff986c')
    for(const side of [-1,1])
      polygon(c,[side*6,2,side*14,-7,side*28,1,side*23,6],'#a57961','#452e39',2)
  },2))

  private enemy=layer(-58,-55,116,104,c=>{
    // Hooked foreclaws, jointed legs and a ridged carapace.
    for(const k of [-1,1]) {
      c.save();c.scale(k,1)
      polygon(c,[9,-12,33,-35,48,-20,39,-21,32,-18,22,2,42,-6,53,22,41,14,32,5,15,20],'#713857',dark,4)
      polygon(c,[8,1,28,-16,42,8,27,38,26,17,11,11],'#9c526e',dark,4)
      polygon(c,[41,9,27,38,28,17],'#ffdb9b')
      c.restore()
    }
    ellipse(c,0,-12,23,30,'#4d2345',dark,4)
    for(let j=0;j<3;j++) {
      const y=-30+j*11
      polygon(c,[-21,y+6,0,y-12,21,y+6,0,y-1],'#b8658f',dark,2)
    }
    polygon(c,[-18,6,0,-4,18,6,10,32,0,22,-10,32],'#462344',dark,3)
    for(const k of [-1,1]) polygon(c,[k*3,14,k*15,7,k*10,17,k*4,18],'#ff8956')
  },2)

  private swarm(x:number,y:number,scale:number,t:number) {
    const c=this.c
    c.save();c.translate(x,y);c.scale(scale,scale)
    ellipse(c,0,25,47,12,'#20142b99')
    c.rotate(.1*Math.sin(11*t))
    this.enemy(c,0,-4*Math.abs(Math.sin(11*t)))
    c.restore()
  }

  private fireball=layer(-126,-108,252,216,c=>{
    for(const [r,col] of [[81,'#dc4115'],[67,'#ff8d17'],[50,'#ffe06a'],[38,'#fff9ce']] as const) {
      for(let i=0;i<9;i++) {
        const a=tau*i/9
        circle(c,r*.87*Math.cos(a),r*.64*Math.sin(a),r*.63,col)
      }
      circle(c,0,0,r*.88,col)
    }
    spark(c,0,0,84,'white')
  },2)

  private explosion(x:number,y:number,age:number,hero:boolean) {
    const c=this.c, t=clamp(age/(hero?.9:.36))
    c.save();c.translate(x,y)
    const scale=(hero?1.03:.74)*(.48+.52*smooth(t*4))
    c.scale(scale,scale)
    c.globalAlpha=1-smooth((t-.53)/.47)
    circle(c,0,0,83+t*110,'#ff662722','#ffb632',4)
    for(let i=0;i<28;i++) {
      c.rotate(tau/28)
      const r=68+(i%5)*14+t*130
      polygon(c,[-11,-51,0,-r,11,-53],i%2?gold:'#ff6524')
    }
    c.beginPath()
    for(let i=0;i<28;i++) {
      c.rotate(tau/28)
      const r=77+(i%5)*14+t*130
      c.moveTo(2+i%5,-r);c.arc(0,-r,2+i%5,0,tau)
    }
    c.fillStyle='#fffaac';c.fill()
    this.fireball(c)
    c.restore()
  }
}
