import type { AtlasManager } from '../engine/AtlasManager'
import { channelCode, finalOrder, finalSection, stageWindow, isRemix, isThirdSet, setFever, isTwoButton, sceneTitles, type Chapter, type Chart, type Pattern, type Phrase, type Scene, type Track } from '../engine/ChartLinter'
import { Bongpang } from './Bongpang'
import { QuizBell } from './QuizBell'
import { Karaoke, karaokeSplit } from './Karaoke'
import { petitionZones, Signoff } from './Signoff'
import { cycleGrid } from '../engine/CycleGrid'
import { Booth } from './Booth'
import { FieldNote } from './FieldNote'
import { TurretBay } from './TurretBay'
import { Interview } from './Interview'
import { Fortune } from './Fortune'
import { NewYear } from './NewYear'
import { demoButton, keyLabels, laneColor, spaceWarning } from './KeyGuides'
import { drawTimingGuide } from './TimingGuide'
import { chapterAt, guidePosition, phraseAt, type Reactions } from './Reactions'
import { bell, circle, gold, ink, mint, rect, spark, text, type Context } from './Drawing'
import { Shrine } from './Shrine'
import { Studio } from './Studio'
import type { PracticeController } from './PracticeController'

const labels: Record<Pattern,string> = {
  A:'기본 주문', B:'크리스탈 오닉스', C:'수줍은 엇박', cut:'채널 전환'
}
const compactHud=(id:string)=>id==='ch05' || id==='ch03' || id==='sebae' || isThirdSet(id)
const colors={bongpang:'#885019',ch10:'#143491',ch11:'#87257d',signoff:'#962f54'}
const rooms={
  ch01:Booth,ch02:Shrine,ch06:Studio,ch04:FieldNote,ch07:TurretBay,ch05:Interview,ch03:Fortune,sebae:NewYear,
  bongpang:Bongpang,ch10:QuizBell,ch11:Karaoke,signoff:Signoff
}
type Rooms={ [K in Chapter]?:InstanceType<(typeof rooms)[K]> }

export interface Frame {
  chart: Chart; beat: number; sec: number; beatSec: number; practice?: PracticeController; beatsLeft: number
  press?:{index:number;at:number}
  spaceAt?:number; stamp?: string; clears?:number; clear?:boolean; combo: number; reactions: Reactions
}

export class StageRenderer {
  private readonly c:Context
  private active:Rooms={}
  private section=-1
  private version=0
  private previous?:Frame
  private previousScene?:Scene
  private cutFrames=0

  constructor(private canvas:HTMLCanvasElement, private atlas:AtlasManager, private assistRail=()=>false,
              private onError:(error:unknown)=>void=console.error) {
    this.c=canvas.getContext('2d', {alpha:false})!
  }

  private room<K extends Chapter>(id:K):NonNullable<Rooms[K]> {
    if(!this.active[id]) Object.assign(this.active,{[id]:new rooms[id](this.c,this.atlas)})
    return this.active[id]!
  }

  release() {
    this.version++
    this.active={}
    this.section=-1
    this.previous=undefined
    this.previousScene=undefined
  }

  private retain(ids:readonly Chapter[]) {
    for(const id of Object.keys(this.active) as Chapter[]) if(!ids.includes(id)) delete this.active[id]
  }

  // The initial window is fully decoded before starting the clock.
  prepare(track:Track) {
    this.version++
    this.section=track==='final-remix'?0:-1
    const ids=stageWindow(track)
    this.retain(ids)
    for(const id of ids) this.room(id)
  }

  private slide(index:number) {
    const version=++this.version
    this.section=index
    const ids=stageWindow('final-remix',index)
    this.retain(ids)
    void this.atlas.prepare('final-remix',index).then(()=>{
      if(this.version!==version) return
      for(const id of ids) this.room(id)
      // Both sides of FEVER share the signoff set, but only the second
      // visit needs the extra LED and encore layers.
      if(index>=finalOrder.length-2) this.room('signoff').prepareFinale()
    }).catch(error=>{if(this.version===version) this.onError(error)})
  }

  render(f:Frame) {
    const c=this.c, {beat,chart,reactions}=f
    const chapter=chapterAt(chart,beat)
    const studio=chapter==='ch06'
    const rail=guidePosition(!!f.practice,f.beatsLeft,!f.practice && this.assistRail())
    const phrase=phraseAt(chart,beat)
    if(chart.track==='final-remix' && this.section>=0) {
      const index=finalSection(beat)
      if(index!==this.section) this.slide(index)
      // A background tab can skip several cuts. Keep the last complete
      // frame until the requested window is decoded, without pausing audio.
      const room=finalOrder[index]
      if(!this.active[room==='fever'?'ch01':room]) return phrase.pattern
    }
    const state=studio ? reactions.calibration(phrase,beat) : undefined
    if(this.previous!==f) this.cutFrames=0
    else if(studio && this.previousScene==='ch02') this.cutFrames=2
    else if(isRemix(chart.track) && this.previousScene!==chapter) this.cutFrames=1
    this.previous=f
    this.previousScene=chapter
    let special:string|undefined
    c.save()
    if(isThirdSet(chapter)) special=this.room(chapter).draw(f,phrase,rail<1)||undefined
    else if(chapter==='ch05') this.room('ch05').draw(f,phrase,rail<1)
    else if(chapter==='ch03') this.room('ch03').draw(f,phrase,rail<1)
    else if(chapter==='sebae') this.room('sebae').draw(f,phrase,rail<1)
    else if(chapter==='fever'||setFever(chart,beat)) {this.room('ch01').fever(f);special='fever'}
    else if(state) this.room('ch06').draw(f,state)
    else if(chapter==='ch01') this.room('ch01').draw(f)
    else if(chapter==='ch04') this.room('ch04').draw(f)
    else if(chapter==='ch07') this.room('ch07').draw(f,phrase)
    else this.room('ch02').draw(f,phrase)
    c.restore()
    if(this.cutFrames>0) {
      c.fillStyle='#efeaff70'; c.fillRect(0,0,1280,720)
      for(let i=0;i<10;i++) {
        c.fillStyle=i%2?'#20ffeacc':'#e32cd8bc'
        c.fillRect(0,67*i+23,260+i*127,5+i%3*4)
      }
      this.cutFrames--
    }
    if(!special) this.hud(f,phrase,studio)
    const slide=special?1:rail
    if(slide<1) this.guide(f,phrase,slide)
    if(f.practice) this.tutorial(f,f.practice,studio)
    else if(f.beatsLeft<=4) this.stamp(f,studio)
    const data=this.canvas.dataset
    const warning=isTwoButton(chapter) && spaceWarning(f)
    if(warning) {
      rect(c,400,93,480,53,14,'#101825','#ffde66')
      text(c,'2버튼 스테이지! '+keyLabels.left+' 또는 '+keyLabels.right,640,121,26,'#ffde66')
    }
    const scene=special?special:chapter==='ch10'?(phrase.pattern==='C'?'launcher':'quiz'):
      chapter==='ch11'?'karaoke':isThirdSet(chapter)?chapter:setFever(chart,beat)?'fever':chapter==='ch05'?'interview':chapter==='ch03'?'fortune':
      chapter==='sebae'?'sebae':chapter==='ch01'?'booth':chapter==='ch04'?'fieldnote':chapter==='ch07'?'turret':
      state?.curtain?'curtain':studio?'studio':f.practice?'practice':'spell'
    const last=reactions.last
    const reaction=state?.failed?'tracking-lost':state?.success?'wave':
      !studio && reactions.choir(f.sec)==='glare' ? reactions.failedSpell?.wrongTap?'splat':'smoke' :
      last && f.sec-last.at<.4 ? last.wrongLane?'wrong-lane':last.grade : 'idle'
    const attributes:Record<string,string>={
      space:String(warning),lane:last?.lane??'',scene,reaction,chapter,
      bows:String(reactions.bows),pressure:String(reactions.pressure),pattern:phrase.pattern,
      legion:String(reactions.legionCount),rail:String(slide<1),
      studio:state?.phase??'',steps:String(state?.hits??0),prompt:state?.prompt??'',
      phase:isFinite(f.beatsLeft)?'count':f.practice?.mode??'main',
      step:String(f.practice?f.practice.index+1:0),clears:String(f.clears??0),
      required:String(f.practice?.step.requiredClears??0),rescue:String(!!f.practice?.rescue)
    }
    for(const key in attributes) if(data[key]!==attributes[key]) data[key]=attributes[key]
    return phrase.pattern
  }

  private stamp(f:Frame,studio:boolean) {
    const count=f.beatsLeft<=4
    const label=count?'본방송   '+(5-Math.ceil(f.beatsLeft)):f.stamp
    if(!label) return
    const c=this.c, accent=studio?mint:gold, dark='#171625f2'
    c.save()
    if(f.chart.track==='signoff') {
      const {x,y}=petitionZones.feedback
      c.translate(x,y)
      c.scale(.86,.76)
    } else {
      c.translate(640,520)
      if(!count) c.rotate(-.09)
    }
    rect(c,-145,-49,290,98,24,dark,accent)
    rect(c,-137,-41,274,82,18,'transparent',accent)
    text(c,label,0,3,44,accent,950)
    c.restore()
  }

  private tutorial(f:Frame,p:PracticeController,studio:boolean) {
    const c=this.c, leaving=isFinite(f.beatsLeft)
    const accent=studio?mint:gold, dark='#171625f2'
    const button=demoButton(f.chart.track),compact=button.top
    if(!leaving) drawTimingGuide(c,f)
    if(!leaving && p.demo) {
      const edge=c.createLinearGradient(0,0,1280,720)
      edge.addColorStop(0,'#fff29c');edge.addColorStop(.32,gold);edge.addColorStop(1,mint)
      c.strokeStyle=edge; c.lineWidth=8
      c.beginPath();c.roundRect(6,6,1268,708,18);c.stroke()
      if(!compact) {
        rect(c,1073,23,183,51,12,dark,accent)
        circle(c,1100,49,7,'#ff6875')
        text(c,'REC',1135,50,17,'white')
        text(c,'DEMO',1202,50,24,accent,900)
      }
    }
    if(f.stamp && (leaving || f.sec<.62)) this.stamp(f,studio)
    if(leaving) return
    const rescue=p.rescue && !p.demo
    c.save()
    c.translate(button.x,button.y)
    rect(c,-button.width/2,-button.height/2,button.width,button.height,28,
      rescue?mint:compact?'#171625':dark,rescue?'white':accent)
    text(c,'H / 우클릭 꾹',-57,1,20,rescue?ink:accent)
    text(c,'시범 보기',65,1,23,rescue?ink:'white')
    c.restore()
    if(compact) {
      const x=f.chart.track==='ch04'?899:875
      rect(c,x-67,24,134,48,16,dark)
      text(c,p.demo?'▶ DEMO':f.clears?'성공!':'따라 하기',x,49,21,p.demo?gold:mint)
    } else {
      rect(c,39,644,258,53,27,dark,accent)
      text(c,p.demo?'▶ DEMO':'따라 하기',127,672,23,p.demo?gold:'white')
      const goal=p.step.requiredClears
      const gap=Math.min(41,81/goal)
      for(let i=0;i<goal;i++) {
        const x=232+(i-(goal-1)/2)*gap
        const earned=i<(f.clears??0)
        circle(c,x,671,Math.min(14,gap*.4),earned?accent:'#ffffff18',accent)
        if(earned) text(c,'✓',x,672,20,ink)
      }
    }
  }

  private hud(f:Frame,phrase:Phrase,studio:boolean) {
    const c=this.c
    const chapter=chapterAt(f.chart,f.beat),grid=cycleGrid(chapter)
    const top=studio?'#140e2beb':grid?'#111627ed':'#351e1bea'
    const accent=studio || chapter==='ch01' || chapter==='ch05'?mint:gold
    const p=f.practice
    const title=chapter==='ch05' && setFever(f.chart,f.beat)?'FEVER LIVE  ·  잉쨔!':
      p?(isFinite(f.beatsLeft)?'본방송 시작!':'STEP '+(p.index+1)+'/'+p.steps.length+' · '+p.step.title) :
      studio && phrase.finale?'오픈더도어!!!':studio && phrase.curtain?'와루도 버퍼링':
      grid?grid.patterns[phrase.pattern].title:labels[phrase.pattern]
    if(chapter==='ch04') {
      if(p) {
        rect(c,476,20,350,53,12,'#187444')
        text(c,title,651,48,p.index===0?17:19,'white')
      } else {
        text(c,'CH.04   /   '+title,495,47,21,'#188038',810,'left')
        text(c,'COMBO   '+String(f.combo).padStart(2,'0'),1092,46,24,'#176939',880,'right')
      }
      c.fillStyle='#188038';c.fillRect(36,88,1204*Math.max(0,f.beat/f.chart.length),6)
      return
    }
    rect(c,24,23,grid?364:331,51,12,top)
    text(c,channelCode(chapter),77,50,22,accent,900)
    text(c,sceneTitles[chapter],131,50,grid?22:23,'#fff',780,'left')
    const compact=!!p && (chapter==='ch07'||compactHud(chapter))
    const lessonWidth=chapter==='ch07'?386:compact?370:470
    const width=studio?p?490:314:grid?p?lessonWidth:chapter==='ch07'?416:342:p?368:210
    const fill=isThirdSet(chapter)?colors[chapter]:chapter==='ch01'?'#80314a':chapter==='ch07'?'#312f5b':studio?'#5126aa':
      chapter==='ch05'?'#692f80':chapter==='ch03'?'#373172':'#952d25'
    const midpoint=compact?600:640
    rect(c,midpoint-width/2,23,width,49,25,fill,studio || chapter==='ch07'?'#dba8ff':'#ffcf78')
    text(c,title,midpoint,49,compact?chapter==='ch07'?17:20:23,'#fff')
    if(!p?.demo && !(p && (isTwoButton(chapter)||compactHud(chapter)))) {
      rect(c,1073,23,183,51,12,top)
      text(c,p?(p.step.requiredClears===1?'성공':'연속 성공'):'COMBO',1130,50,19,'#fff1ed',760)
      text(c,p?(f.clears??0)+' / '+p.step.requiredClears:String(f.combo).padStart(2,'0'),1205,50,p?23:31,accent,900)
    }
    const last=f.reactions.last
    if(last && f.sec-last.at<.4 && !p?.demo) {
      // Keep all 408 × 456 broadcast pixels free of shared overlays.
      const split=chapter==='ch11' && karaokeSplit(f.beat,phrase)
      const age=f.sec-last.at, x=split?1076:studio || grid?172:912
      const y=split?569:(compactHud(chapter)?111:121)-36*age
      const color=last.grade==='Miss'?'#ff9a97':last.grade==='Good'?mint:'#ffe17c'
      c.save()
      c.globalAlpha=Math.min(1,(.4-age)*8)
      rect(c,x-89,y-21,178,42,21,top,color)
      text(c,last.wrongLane?'MISS · 방향':last.kind==='rest'?'MISS · 쉬기':p && last.grade==='Miss'?'MISS · '+last.hint:last.grade==='Good' ? (last.deltaMs!<0?'GOOD · EARLY':'GOOD · LATE')
        : last.grade.toUpperCase(),x,y+1,22,color,900)
      c.restore()
    }
    c.fillStyle='#180f2344';c.fillRect(0,0,1280,6)
    c.fillStyle=accent;c.fillRect(0,0,1280*Math.max(0,f.beat/f.chart.length),6)
  }

  private guide(f:Frame, p:Phrase, slide:number) {
    const c=this.c, left=416, width=584
    const x=(b:number)=>left+(b-p.beat)/p.length*width
    c.save()
    const channel=chapterAt(f.chart,f.beat)
    const two=isTwoButton(channel)
    const compact=compactHud(channel)
    if(compact) {
      c.translate(640,650)
      c.scale(.7,.7)
      c.translate(-640,-665)
    } else if(two) {
      // Leave both fixed key guides visible when the optional rail is on.
      c.translate(640,channel==='ch07'?511:696)
      c.scale(.72,.72)
      c.translate(-640,-665)
    } else c.translate(f.practice?-115:0,slide*96)
    const opacity=two || compact?1-slide:1
    c.globalAlpha=.85*opacity
    rect(c,220,633,840,64,32,ink)
    c.globalAlpha=opacity
    const notes=f.chart.notes.filter(n=>n.beat>=p.beat && n.beat<p.beat+p.length)
    const next=notes.find(n=>n.beat>=f.beat-.2)
    const label=next?.kind==='rest'?'쉬기':next && next.beat-f.beat<=.125?'누르기':'잘 듣기'
    text(c,label,310,666,22,'#fff')
    rect(c,left,663,width,4,2,'#ffffff55')
    for(const cue of f.chart.cues) {
      if(cue.beat<p.beat || cue.beat>=p.beat+p.length || cue.name.endsWith('hush')) continue
      const cx=x(cue.beat)
      if(cue.name.startsWith('anchor_ch02')) continue
      if(cue.name.includes('bell')||cue.name.endsWith('shy')) bell(c,cx,665,gold)
      else if(cue.name.endsWith('onyx')) spark(c,cx,665,18,'#e7bbff')
      else circle(c,cx,665,8,cue.name.startsWith('cue_ch07_')?laneColor(cue.name.includes('left')?'left':'right'):gold)
    }
    for(const n of notes) {
      const color=n.kind==='rest'?'#ffa99b':laneColor(n.lane)
      const active=f.beat>=n.beat && f.beat<n.beat+.5
      circle(c,x(n.beat),665,p.length===16?16:19,active?color:ink,color,3)
      text(c,n.kind==='rest'?'×':n.lane==='left'?'L':n.lane==='right'?'R':'A',x(n.beat),666,22,active?ink:color)
    }
    rect(c,Math.max(left,x(f.beat))-2,639,4,52,2,'white')
    c.restore()
  }
}
