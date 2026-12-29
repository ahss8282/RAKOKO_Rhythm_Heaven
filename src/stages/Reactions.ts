import { chapterAt, type Chart, type Phrase, type Lane, type Scene } from '../engine/ChartLinter'
import { cleared, type Difficulty, type Verdict, type Whiff } from '../engine/Judgement'
import { TempoMap } from '../engine/TempoMap'
import { packingOrder } from '../engine/CycleGrid'
import { reviewAt } from './ch04_ecology'
import { bowValue } from './Part2'
import { closing } from './final_patterns.json'
import { patterns } from './ch06_patterns.json'

export function phraseAt(chart:Chart, beat:number) {
  for(let i=chart.phrases.length-1;i>=0;i--) if(beat>=chart.phrases[i].beat) return chart.phrases[i]
  return chart.phrases[0]
}

export { chapterAt }

export function phrasesIn(chart:Chart,scene:Scene) {
  return chart.chapterOrder?chart.phrases.filter(p=>chapterAt(chart,p.beat)===scene):chart.phrases
}

export function guidePosition(practice:boolean, beatsLeft:number, assistRail=false) {
  if(!assistRail) return 1
  if(!practice) return 0
  const t=Math.max(0,Math.min(1,2-beatsLeft))
  return t*t*(3-2*t)
}

interface Reaction extends Verdict {
  at:number
  hint?:'빨라요'|'느려요'
  slot:number
  wrongTap:boolean
  chapter:Scene
}
export type Feedback = { sound:string; clear?:string; clearDelay?:number }
// Score and choreography use note time. Animations use the actual moment the
// player acted (or the timeout appeared), including latency compensation.
export class Reactions {
  readonly events = new Map<number,Reaction>()
  last?:Reaction
  failedSpell?:Reaction
  flinch?:{at:number;beat:number;lane?:Lane}
  runners?:{at:number;from:number;count:number}
  private rushedSlot=-1
  legionCount=0
  bows=0
  readonly shipments=new Set<number>()
  pressure=0
  streak=0
  private readonly calls:number[]
  private readonly tempo:TempoMap
  constructor(readonly chart:Chart,readonly difficulty:Difficulty='normal') {
    this.tempo=new TempoMap(chart.tempo)
    this.calls=chart.cues.filter(c=>!c.name.startsWith('anchor_')).map(c=>this.tempo.beatToSec(c.beat))
  }

  nextCall(sec:number) {
    return this.calls.find(t=>t>=sec-.015)??Infinity
  }

  onBeat(beat:number) {
    return this.events.get(this.chart.notes.findIndex(n=>n.beat===beat))
  }

  whiff(event:Whiff,beat:number,at:number) {
    const late=event.nearMiss===undefined ? undefined : this.events.get(event.nearMiss)
    if(late && !late.wrongTap) {
      late.wrongTap=true
      late.at=at
      late.hint='느려요'
      return
    }
    this.flinch={at,beat,lane:event.lane}
    // An out-of-window attempt is harmless if the player corrects it.
    // Only a later timeout can turn a rushed tap into a faceplant.
    this.rushedSlot=this.chart.notes.findIndex((n,i)=>n.kind==='tap' && !this.events.has(i)
      && n.beat>beat && n.beat-beat<=.5)
    const chapter=chapterAt(this.chart,beat)
    if(chapter==='fever') return 'hit_ch01_whiff'
    if(this.chart.track==='final-remix' && beat>=closing.blackout) return
    return chapter==='ch06'?'hit_ch06_barely':'hit_'+chapter+'_whiff'
  }

  respond(row:Verdict,at:number):Feedback {
    const {notes}=this.chart
    const beat=notes[row.index].beat
    const chapter=chapterAt(this.chart,beat)
    const phrase=phraseAt(this.chart,beat)
    const members=notes.map((n,i)=>({n,i})).filter(({n})=>
      n.beat>=phrase.beat && n.beat<phrase.beat+phrase.length)
    const hits=members.filter(({n})=>n.kind!=='rest')
    const slot=Math.max(0,hits.findIndex(({i})=>i===row.index))
    const wrongTap=row.grade==='Miss' && (row.deltaMs!==null || row.index===this.rushedSlot)
    const reaction:Reaction={...row,chapter,at,slot,wrongTap}
    this.events.set(row.index,reaction)
    this.last=reaction
    const prior=this.streak
    this.streak=row.grade==='Perfect' ? prior+1 : 0
    if(chapter==='ch05')
      this.pressure=Math.min(100,Math.max(0,this.pressure+(row.grade==='Miss'?17:row.lane==='right'?-27:7)))
    if(row.grade==='Miss') {
      reaction.hint=row.index===this.rushedSlot || (row.deltaMs??0)<0 ? '빨라요' : '느려요'
      if(chapter==='ch02') {
        this.failedSpell=reaction
        if(prior>=8) {
          const count=Math.min(this.legionCount,prior>=10?3:2)
          this.legionCount-=count
          this.runners={at,from:this.legionCount,count}
        }
      }
      if(chapter==='fever') return {sound:'hit_ch01_miss'}
      return {sound:'hit_'+chapter+(row.wrongLane?'_wrong':'_miss')}
    }
    if(chapter==='ch01' || chapter==='fever') return {sound:'hit_ch01_onair'}
    const local=beat-phrase.beat
    if(chapter==='bongpang') {
      const order=packingOrder(phrase.pattern)
      const full=slot===order.taps.length-1 && this.complete(phrase)
      if(full) this.shipments.add(phrase.beat)
      const sound='hit_bongpang_'+(full?order.container:order.product)
      if(!full || this.chart.phrases.length===1) return {sound}
      const orders=phrasesIn(this.chart,'bongpang')
      const clear=phrase===orders[0]?'react_bongpang_complete':
        phrase===orders.at(-1)?'react_bongpang_college':undefined
      return {sound,clear}
    }
    if(chapter==='ch10') {
      const right=notes[row.index].lane==='right'
      if(phrase.pattern!=='C') return {sound:right?'hit_ch10_buzz_x':'hit_ch10_buzz_o'}
      if(local===11) return {
        sound:'hit_ch10_launch',
        clear:this.complete(phrase)?'react_ch10_giteuk':undefined,
        clearDelay:this.tempo.beatToSec(1)
      }
      return {sound:right?'hit_ch10_confirm':'hit_ch10_install'}
    }
    if(chapter==='ch11') {
      const hit=phrase.pattern==='C'?['me','e','high'][slot%3]:phrase.pattern==='B'?'double':'bounce'
      return {sound:'hit_ch11_'+hit}
    }
    if(chapter==='signoff') {
      // The archived spoken encore contains an obsolete greeting.
      if(phrase.finale || (this.chart.track==='signoff' && this.chart.length>16 && beat===this.chart.length-1))
        return {sound:'hit_signoff_offline'}
      if(notes[row.index].lane==='left') return {sound:'hit_signoff_heart'}
      // Save the spoken stamp for the end of the basic and double drills.
      const spoken=this.chart.track==='final-remix'?phrase.pattern==='C' && beat===closing.blackout-2:
        beat===30 || beat===59
      return {sound:spoken?'hit_ch12_stamp':'hit_signoff_stamp'}
    }
    if(chapter==='ch05') return {sound:row.lane==='right'?'hit_ch05_crack':
      phrase.pattern==='B'?'hit_ch05_cringe_'+(slot%2+1):'hit_ch05_nod'}
    if(chapter==='ch03') {
      // Eastern calls can land mid-phrase, even when the final tap boards the train.
      const blue=row.index===hits.at(-1)?.i && hits.some(({n})=>n.lane==='right') && this.complete(phrase)
      const first=phrase.pattern==='C' && beat-phrase.beat===12 && this.onBeat(beat-1)
      if(first && first.grade!=='Miss') return {sound:'hit_ch03_train',clear:'react_ch03_boarded'}
      return {sound:row.lane==='right'?'hit_ch03_blue':'hit_ch03_cheer',clear:blue?'react_ch03_blue':undefined}
    }
    if(chapter==='sebae') {
      const value=bowValue(phrase,beat)
      this.bows+=value
      return {sound:phrase.pattern==='A'?value?'hit_sebae_down':'hit_sebae_up':
        row.grade==='Perfect'?'hit_sebae_pouch':'hit_sebae_bow'}
    }
    if(chapter==='ch04') {
      const clean=row.index===hits.at(-1)?.i && this.complete(phrase)
      return {sound:'hit_ch04_'+reviewAt(this.chart,beat),clear:clean?'react_ch04_pass':undefined}
    }
    if(chapter==='ch07') {
      // Every defense now detonates a mine. Reserve the recorded hero blast
      // for C and key the second B charge to its slot even after a Miss.
      if(phrase.pattern==='C') return {sound:'hit_ch07_mine_boom'}
      if(phrase.pattern==='B' && local%4===3) return {sound:'hit_ch07_mine_plant'}
      return {sound:'hit_ch07_'+notes[row.index].lane}
    }
    const clean=row.index===hits.at(-1)?.i && this.complete(phrase)
    if(chapter==='ch06') {
      if(local===2 || (phrase.pattern==='C' && local===6)) return {sound:'hit_ch06_npose'}
      if(local===14) return {sound:clean?'hit_ch06_complete':'hit_ch06_barely'}
      return {sound:'hit_ch06_'+(phrase.curtain?'curtain_':'step_')+(local%2?'r':'l')}
    }
    const scheduled=this.tempo.beatToSec(beat)
    const gap=this.nextCall(scheduled)-Math.max(at,scheduled)
    const clear=clean && gap>.3000001 ? 'react_ch02_phrase_clear' : undefined
    const timing=row.grade==='Perfect'?'perfect':row.deltaMs!<0?'early':'late'
    this.legionCount=Math.min(10,this.legionCount+1)
    const suffix=timing==='perfect' ? 'perfect_'+(slot===hits.length-1?2:1) : 'good_'+timing
    return {sound:'hit_ch02_'+suffix,clear}
  }

  private complete(p:Phrase) {
    const rows=[...this.events.values()].filter(row=>{
      const b=this.chart.notes[row.index].beat
      return b>=p.beat && b<p.beat+p.length
    })
    return cleared(this.chart,rows,p.beat,p.beat+p.length)
  }

  choir(sec:number) {
    if(this.failedSpell && sec-this.failedSpell.at<.65) return 'glare'
    if(this.last && sec-this.last.at<.41) {
      if(this.last.grade==='Good') return 'tilt'
      if(this.last.grade==='Perfect') return this.streak>=8?'wave':'hop'
    }
    return 'idle'
  }

  summon(phrase:Phrase, slot:number, beat:number) {
    const {notes}=this.chart
    const first=notes.findIndex(n=>n.beat>=phrase.beat && n.beat<phrase.beat+phrase.length && n.kind==='tap')
    if(first===-1) return
    const index=first+slot
    const target=notes[index].beat
    const hush=phrase.pattern==='B' && beat>=phrase.beat+3 && beat<phrase.beat+4
    const rest=phrase.pattern==='B' && !slot ? this.events.get(first-1) : undefined
    const event=this.events.get(index) ?? rest
    const state=event ? (event.grade==='Perfect'?'jump':event.grade==='Good'?'barely':event.wrongTap?'splat':'smoke')
      : hush || beat>=target-.75 ? 'peek':'wait'
    return {target,hush,state,event}
  }

  calibration(p:Phrase,beat:number) {
    const b=beat-p.beat, auto=p.pattern==='A', double=p.pattern==='C'
    const at=(local:number)=>this.onBeat(p.beat+local)
    // Reset the target for the second pair of dings. Each snap owns its own verdict.
    const poseBeat=double && b>=4?6:2
    const onceMore=double && b>=3 && b<4
    const pose=at(poseBeat), steps=patterns.A.taps.map(at), done=at(14)
    const landed=b>=poseBeat && (auto || !!pose && pose.grade!=='Miss')
    const settled=b>=14 && (auto || !!done)
    const success=settled && this.complete(p)
    const failed=settled && !success
    const hits=steps.filter(s=>s && s.grade!=='Miss').length
    const curtain=!!p.curtain && b>=2 && b<14.375
    const phase=settled?'result':b>=12?'process':b>=(double?7:4)?'walk':b>=poseBeat?'pose':'start'
    const prompt=settled?'':b>=12?(auto?'처리 중':'완료'):phase==='walk'?'걷기':
      onceMore?'한 번 더!':landed || pose?'':auto?'자동 포즈':'N포즈'
    return {b,auto,double,onceMore,poseBeat,pose,steps,done,landed,settled,success,failed,hits,curtain,phase,prompt}
  }
}
