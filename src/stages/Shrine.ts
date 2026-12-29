import { stretch } from '../engine/Animation'
import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import type { Frame } from './StageRenderer'
import { phraseAt } from './Reactions'
import { spectator } from './Legion'
import { patterns } from './ch02_patterns.json'
import { bell, circle, clamp, ellipse, gold, layer, polygon, rect, smooth, spark, summoningCircle,
  tau, text, type Context } from './Drawing'

const seats=[[313,344,116],[175,392,121],[87,490,126],[108,624,132],[249,674,137]]
const red='#982e27', cream='#fff2ca'
const slots=(onyx:boolean)=>onyx ? [436,640,844] : [505,775]

function wellSprites(onyx:boolean) {
  const radius=onyx?93:114
  return [0,1,2].map(state=>layer(-174,-98,348,196,c=>{
    c.shadowColor=state===2?onyx?'#f5adff':'#fff07c':'#50201750'
    c.shadowBlur=state===2?2:1
    ellipse(c,0,0,radius,39,state?cream:'#f6dab1',onyx?'#7524a5':red,3)
  }))
}

export class Shrine {
  private seals=[summoningCircle(),summoningCircle(true)]
  private feverSeals=this.seals.map(seal=>layer(-280,-280,560,560,c=>{
    // The plate turns at about 72% scale. Preserve the 19 px screen bloom.
    c.shadowColor='#ffa400';c.shadowBlur=2
    c.drawImage(seal,-260,-260)
  }))
  private wells=[wellSprites(false),wellSprites(true)]
  private lantern=[false,true].map(bloom=>layer(-98,-105,196,210,c=>{
    c.shadowColor='#ff4d7d';c.shadowBlur=2
    ellipse(c,0,0,bloom?40:25,bloom?47:31,'#ff91aeac','#fff6bc',4)
    spark(c,0,0,bloom?40:23,'white')
  }))
  private halos=seats.map(([,,h])=>layer(-102,-48,204,96,c=>{
    c.shadowColor='#ff9d00';c.shadowBlur=2
    ellipse(c,0,0,h*.51,15,'#ffcb3488','#fff190',3)
  }))
  private glint=layer(-44,-44,88,88,c=>{
    c.shadowColor='#ff9d00';c.shadowBlur=2
    spark(c,0,0,10,gold)
  })
  private roseSpark=layer(-54,-54,108,108,c=>{
    c.shadowColor='#fd407e';c.shadowBlur=2
    spark(c,0,0,20,cream)
  })
  private trails=['#ffb51f','#b54bff','#ff5686'].map((color,index)=>
    Array.from({length:8},(_,i)=>layer(-38,-38,76,76,c=>{
      c.shadowColor=color;c.shadowBlur=2
      circle(c,0,0,(5-i*.5)*(index===2?2:1),index===2?'#ff88aa':'#fff5ba')
    })))
  constructor(private c:Context, private atlas:AtlasManager) {}

  draw(f:Frame,p:Phrase) {
    const c=this.c, b=f.beat, local=b-p.beat, r=f.reactions
    const onyx=p.pattern==='B', hush=onyx && local>=3 && local<4
    const age=r.last?f.sec-r.last.at:Infinity
    const happy=r.last?.grade==='Perfect', panic=r.last?.grade==='Miss'
    const zoom=1+(happy ? .025*(1-smooth(age/.24)) : panic && age<.15 ? .014 : 0)
    const shake=panic?5*clamp(1-age/.15):0
    c.translate(640,360)
    if(shake) c.translate(shake*Math.sin(age*176),shake*Math.cos(age*221))
    c.scale(zoom,zoom); c.translate(-640,-360)
    this.atlas.background(c,'ch02')
    // Mirror the clean half of the floor over the old off-centre target.
    c.save()
    c.beginPath(); c.rect(640,498,640,222); c.clip()
    c.translate(1280,0); c.scale(-1,1); this.atlas.background(c,'ch02'); c.restore()
    const swung=p.pattern==='C'
    const timing=swung?patterns.C:onyx?patterns.B:patterns.A
    const shy=swung && local>=1 && local<timing.calls[1]
    this.altar(b,onyx,r.streak>=8,swung?local:-1)
    const cut=p.pattern==='cut'
    const casting=(p.pattern==='A'||swung) && timing.calls.some(offset=>local>=offset && local<offset+.5)
    const pose=hush||shy?'shy':onyx && local<3?'onyx':casting?'cast':
      age<.39 && r.last ? happy?'success':'shy':'idle'
    const available=this.atlas.hasExtendedPoses || (pose!=='onyx' && pose!=='success')
    const body=stretch(hush || cut?1:(b%1)*f.beatSec,.055)
    // The jacket-on cut shares the idle cel's scale and foot line, even
    // when the preceding response is still within its reaction window.
    const height=!cut && pose==='cast'?263:296
    this.atlas.draw(c,cut?'ch02-shrine/lower':'rakoko/'+(available?pose:'idle'),640,385,height,0,body.scaleX*(shy?1.055:1),
      body.scaleY*(shy?.945:1),false,shy?Math.sin(local*54)*.027:!cut && panic && age<.36 ? Math.sin(age*42)*.065 : 0)
    if(shy) {
      rect(c,752,167,92,52,24,'#fff4e0','#c54864')
      polygon(c,[760,199,741,222,781,215],'#fff4e0')
      text(c,'어…?',798,194,26,'#ae314e',920)
    }
    if(hush) {
      rect(c,733,177,99,56,23,'#522664','#ffdfff')
      polygon(c,[740,212,719,232,750,226],'#522664')
      text(c,'쉿!',782,207,32,'#fff4c1',920)
    }
    if(!cut && panic && age<.6) this.talisman(700+age*415,200-Math.sin(age*6)*95+age*100,age*14,false)
    this.choir(f)
    if(isFinite(f.beatsLeft)) return
    if(cut) {
      rect(c,408,493,464,89,25,'#261c36ec',gold)
      text(c,local<2?'다음 채널 준비!':'CH.02    →    CH.03',640,539,36,cream)
      return
    }
    const targets=slots(onyx)
    const delta=r.flinch?f.sec-r.flinch.at:Infinity
    const flinchIndex=delta<.16 ? targets.findIndex((_,i)=>{
      const slot=r.summon(p,i,b)
      return slot && !slot.event && slot.target>=r.flinch!.beat-.1
    }) : -1
    for(const [slot,x] of targets.entries()) {
      const data=r.summon(p,slot,b)
      const target=p.beat+timing.responses[slot]
      const callBeat=p.beat+timing.calls[slot]
      const rose=swung && slot===1
      const flinch=delta<.16 && slot===flinchIndex ? Math.sin(delta/.16*Math.PI) : 0
      this.well(x,onyx,local,target-b,hush,!!data?.event,b>=callBeat)
      if(data) {
        const {event,state}=data
        const t=event?f.sec-event.at:0
        if(rose && local>=3 && b<target && !event) {
          this.atlas.draw(c,'kimong/peek',x,580,86)
          for(const side of [-1,1]) ellipse(c,x+side*35,549,11,5,'#ff7384b0')
          spark(c,x,479,12,'#ed648c')
        } else if(state==='jump' || state==='barely') this.land(x,t,state==='jump',event!.deltaMs!<0)
        else if(state==='smoke'||state==='splat') this.fail(x,t,state==='splat',slot)
        else if((state==='peek' && (!rose || local>=3)) || flinch || (onyx && local>=4)) {
          const ready=state==='peek'
          const depth=hush?1:clamp((b-target+.75)*5)
          const wiggle=hush?0:Math.sin(f.sec*65)*2.1
          const h=(ready?74+depth*33:55)-flinch*16
          this.atlas.draw(c,'kimong/peek',x+wiggle,577,h,0,1,1,false,flinch*.1)
          if(ready && !hush) {
            const close=clamp(1-(target-b)/.75)
            spark(c,x,557-h-16,9+close*9,onyx?'#8029ba':'#bb3520')
          }
        }
      }
      if(b>=callBeat && b<callBeat+1.16) this.pulse(x,(b-callBeat)/1.16,onyx,rose)
      if(rose && b>=target) {
        const k=clamp((b-target)*2)
        c.save(); c.globalAlpha=1-k;c.shadowColor='#fd407e';c.shadowBlur=2
        ellipse(c,x,560,110+k*43,37+k*22,'#ffd18955','#ff6393',7)
        c.shadowBlur=0
        for(let i=0;i<8;i++) this.roseSpark(c,x+Math.cos(i*tau/8)*120,560+Math.sin(i*tau/8)*44)
        c.restore()
      }
    }
    // An off-beat last tap leaves only 200 ms before the next call. Draw the
    // previous reaction above the new wells until its landing or puff ends.
    const last=r.last
    if(last && age<.62 && f.chart.notes[last.index].beat<p.beat) {
      const previous=phraseAt(f.chart,f.chart.notes[last.index].beat)
      const x=slots(previous.pattern==='B')[last.slot]
      if(last.grade==='Miss') this.fail(x,age,last.wrongTap,last.slot)
      else this.land(x,age,last.grade==='Perfect',last.deltaMs!<0)
    }
    if(!f.practice && f.chart.track==='ch02' && f.sec>=20.6 && f.sec<22.4) {
      c.save();c.translate(1172,190);c.rotate(.17)
      rect(c,-52,-51,104,102,3,'#fff8dd','#a87446')
      text(c,'폐기',0,-20,20,'#b33023');text(c,'00:21',0,17,24,'#784830')
      c.restore()
    }
  }

  private altar(b:number,onyx:boolean,aura:boolean,bridge:number) {
    const c=this.c
    c.save(); c.translate(640,250);c.rotate(b*.085)
    const size=.71+.025*(1-b%1)**2
    c.scale(size,size);c.globalAlpha=aura?.87:.48
    if(aura) this.feverSeals[+onyx](c)
    else c.drawImage(this.seals[+onyx],-260,-260)
    c.restore()
    for(let i=0;i<33;i++) {
      const y=508-((i*107+b*21)%414)
      spark(c,185+(i*137%910)+Math.sin(b+i)*8,y,4+Math.sin(i+b)*3.5,i%2?'#ffb934':'#fff')
    }
    ellipse(c,640,476,334,26,'#6c301829')
    for(let i=0;i<3;i++) {
      const x=355+42*i,y=447-36*i,w=1280-2*x
      rect(c,x,y,w,33,6,'#802e29','#69221c')
      polygon(c,[x,y,x+37,y-24,1280-x-37,y-24,1280-x,y],'#d56540','#823127')
      rect(c,x-3,y,w+6,7,2,'#ffc16a')
      rect(c,x+7,y+25,w-14,2,1,'#d48346')
      for(const pos of [x+19,1280-x-19]) spark(c,pos,y+17,8,gold)
    }
    ellipse(c,640,379,95,12,'#33142269')
    for(const side of [-1,1]) {
      const x=640+side*164
      rect(c,x-6,324,12,46,4,'#6e2522')
      rect(c,x-22,363,44,7,3,'#75211d')
      ellipse(c,x,306,25,32,'#f97342',red,3)
      ellipse(c,x,306,14,31,'#ffc667','#fc8c36')
      rect(c,x-16,271,32,7,2,'#73231c')
      rect(c,x-16,335,32,6,2,'#73231c')
      spark(c,x,306,14+3*Math.cos(b*tau),cream)
      if(side===1 && bridge>=1 && bridge<2) {
        const bloom=bridge>=patterns.C.calls[1]
        c.save(); c.globalAlpha=bloom?clamp(2*(2-bridge)):clamp(1-4*(bridge-1))
        this.lantern[+bloom](c,x,306)
        c.restore()
      }
    }
  }

  private choir(f:Frame) {
    const c=this.c,r=f.reactions,mode=r.choir(f.sec)
    const age=r.last?f.sec-r.last.at:Infinity
    const alert=mode==='glare'
    const flinchAge=r.flinch ? f.sec-r.flinch.at : Infinity
    for(let i=0;i<10;i++) {
      const right=i%2===1
      const [dx,base,h]=seats[Math.floor(i/2)]
      const y=f.practice && i>=8 ? base-42 : base
      const x=right?1280-dx:dx
      const run=r.runners
      const fled=run && i>=run.from && i<run.from+run.count && f.sec-run.at<.62 && i>=r.legionCount
      if(run && i>=run.from && i<run.from+run.count && i>=r.legionCount && !fled) continue
      const t=age-(mode==='wave'?i*.018:0)
      const jump=(mode==='hop'||mode==='wave')?Math.sin(Math.PI*clamp(t/.235)):0
      const tilt=mode==='tilt'?(right?-.16:.16)*Math.sin(Math.PI*clamp(age/.4)):0
      const bob=alert?0:4*Math.cos(f.beat*tau+i*.2)
      const flinch=i===r.legionCount-1 && !alert && flinchAge<.145 ? Math.sin(flinchAge/.145*Math.PI) : 0
      ellipse(c,x,y,h*.48,12,'#682b2344')
      if(fled) {
        const d=f.sec-run.at
        this.atlas.draw(c,'kimong/run',x+(right?1:-1)*d*860,y,h,Math.floor(d*22),1,1,!right)
        continue
      }
      const height=y-bob-jump*(mode==='wave'?51:32)
      const frame=jump>.04?1:Math.floor(f.beat*2+i)
      if(r.streak>=8) {
        this.halos[Math.floor(i/2)](c,x,y)
        c.save();c.translate(x+(right?1:-1)*h*.39,height-h*.89)
        const size=1+.4*Math.cos(f.beat*5+i)
        c.scale(size,size)
        this.glint(c)
        c.restore()
      }
      if(alert || (mode==='wave' && jump>.04))
        this.atlas.draw(c,alert?'kimong/glare':'kimong/hd-success',x,height,h,frame,1,1,alert?!right:right,tilt)
      else spectator(c,this.atlas,i,f.beat,x,height+bob,h,right,false,tilt,flinch)
      if(alert) {
        const px=x+(right?-1:1)*h*.4
        text(c,'!',px,y-h-7,34,'#be241f',950)
      }
    }
  }

  private well(x:number,onyx:boolean,b:number,until:number,hush:boolean,done:boolean,called:boolean) {
    const c=this.c, radius=onyx?93:114
    const color=onyx?'#7524a5':red,light=onyx?'#f5adff':'#fff07c'
    const ready=called && !done && until<=.75 && !hush
    c.save();c.translate(x,565)
    this.wells[+onyx][ready?2:+called](c)
    c.save(); c.scale(radius/220,.17); c.rotate(hush?.63:b*.21)
    c.drawImage(this.seals[+onyx],-260,-260); c.restore()
    ellipse(c,0,0,radius*.69,25,called && !done?color:'#9d553e88','#ffe499',4)
    if(ready) {
      const k=1+clamp(until/.75)*.32
      ellipse(c,0,0,radius*k,39*k,'transparent',light,6)
      for(const s of [-1,1]) spark(c,s*radius*k,0,16,light)
    } else if(!done) {
      if(onyx) spark(c,0,0,16,light)
      else bell(c,0,0,cream)
    }
    c.restore()
  }

  private talisman(x:number,y:number,angle:number,violet:boolean,rose=false) {
    const c=this.c
    c.save(); c.translate(x,y); c.rotate(angle)
    rect(c,-17,-30,34,60,3,rose?'#ff7991':violet?'#663090':'#ffdd79',rose?'#ffe8a3':violet?'#ffa9ff':red)
    const color=violet||rose?cream:red
    if(violet) spark(c,0,0,16,color)
    else bell(c,0,0,color)
    for(const y of [-24,22]) rect(c,-11,y,22,2,1,color)
    c.restore()
  }

  private pulse(x:number,t:number,violet:boolean,rose:boolean) {
    const c=this.c,color=rose?'#ff5686':violet?'#b54bff':'#ffb51f'
    const pos=(t:number)=>[640+(x-640)*t,260+305*t-64*(rose?1.35:1)*Math.sin(t*Math.PI)]
    const trail=this.trails[rose?2:+violet]
    for(let i=7;i>=0;i--) {
      const [px,py]=pos(Math.max(0,t-i*.038))
      trail[i](c,px,py)
    }
    const [px,py]=pos(t)
    c.save(); c.shadowColor=color;c.shadowBlur=2
    ellipse(c,px,py,32+31*t,35-12*t,'#ffffee44',color,5)
    c.beginPath();c.ellipse(px,py,25+31*t,28-12*t,0,0,tau)
    c.strokeStyle=cream;c.lineWidth=2;c.stroke()
    c.restore()
    this.talisman(px,py,(x-640)*.0016+t*.26,violet,rose)
  }

  private land(x:number,t:number,perfect:boolean,early:boolean) {
    const c=this.c
    if(t>.52) return
    const peak=Math.sin(Math.PI*clamp(t/.29))
    const y=563-peak*(perfect?93:44)
    const body=stretch(t-.27,.26,.2)
    c.save()
    c.globalAlpha=1-smooth((t-.36)/.16)
    const pose=perfect?t<.103?'jump_rise':'hd-success':'barely'
    this.atlas.draw(c,'kimong/'+pose,x,y,perfect?168:147,1,body.scaleX,body.scaleY,x>640,
      perfect?0:(early?.21:-.21)*(1.25-peak*.5))
    if(perfect) for(let i=0;i<11;i++) {
      const theta=i*tau/11+t, r=83+66*t+i%3*5
      spark(c,x+Math.cos(theta)*r,y-84+Math.sin(theta)*r,7+i%4*3,i%2?'#ffad00':'#fff59a')
    }
    c.restore()
  }

  private fail(x:number,t:number,splat:boolean,slot:number) {
    if(t>.62) return
    const c=this.c
    c.save()
    c.globalAlpha=1-smooth((t-.44)/.18)
    if(!splat && t<.13) this.atlas.draw(c,'kimong/peek',x,569,91*clamp(1-t/.13))
    for(let i=0;i<10;i++) {
      const a=i*tau/10,d=26+t*137
      circle(c,x+Math.cos(a)*d,544+Math.sin(a)*d*.4-t*110,16+t*31,
        splat?'#ffc9aa91':'#918b85a1')
    }
    if(splat) {
      const dx=slot?25:-25
      this.atlas.draw(c,'kimong/splat',x+dx,591,137,0,1,1,!slot)
    }
    c.translate(x,splat?431:489)
    c.rotate(splat?-.18:0)
    rect(c,-53,-26,106,52,7,splat?'#fff4df':'#5d5653',splat?'#cf2420':cream)
    text(c,splat?'폐기':'푸쉬',0,2,34,splat?'#ce221d':'white',940)
    c.restore()
  }
}
