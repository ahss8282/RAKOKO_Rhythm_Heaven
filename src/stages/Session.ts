import { barTime, type AudioClock } from '../engine/AudioClock'
import { DEMO_CLICK, type AudioMixer } from '../engine/AudioMixer'
import { CHORD_SECONDS, Judgement, scoring, type Difficulty } from '../engine/Judgement'
import { encoreTitle, sceneTitles, isRemix, setFever, isTwoButton, type Scene, type Chart, type Pattern, type Track, type Lane } from '../engine/ChartLinter'
import type { Broadcast } from '../engine/ChannelChat'
import { cycleGrid } from '../engine/CycleGrid'
import { ch01 } from './ch01_onair'
import { ch04 } from './ch04_ecology'
import { ch07 } from './ch07_turret'
import { TempoMap } from '../engine/TempoMap'
import { ch02 } from './ch02_spell'
import { ch06 } from './ch06_npose'
import { transition } from './m1_transition'
import { remix1 } from './remix1'
import { remix2 } from './remix2_set'
import { ch05, ch03, sebae } from './Part2'
import { bongpang, ch10, ch11, signoff, signoffTiming } from './Part3'
import { finalRemix, closing } from './final_remix'
import { chapterAt, phraseAt, Reactions, type Feedback } from './Reactions'
import { demonstration, practiceSteps, PracticeController } from './PracticeController'
import type { Frame, StageRenderer } from './StageRenderer'
import { $, setText } from '../ui/icons'

export const charts={ ch01, ch02, ch04, ch06, ch07, ch05, ch03, sebae, bongpang, ch10, ch11, signoff,
  'm1-transition':transition, 'remix-1':remix1, 'remix-2':remix2, 'final-remix':finalRemix }
const hints: Record<Pattern,string> = {
  A:'종 두 번을 듣고 귀가 쫑긋할 때마다 A!',
  B:'오닉스 세 번 → 한 박 쉬고 → A 세 번!',
  C:'두 번째는 반 박자 늦게! 먼저 듣고 똑같이 따라 해요',
  cut:'다음 채널은 N포즈 자동! 걷기 구령을 들어요.',
}
function stageHint(pattern:Pattern,chapter:Broadcast,f:Frame) {
  if(chapter==='encore') return encoreTitle
  if(chapter==='launcher') return cycleGrid('ch10')!.patterns.C.hint
  if(chapter==='signoff') {
    const {blackout,click,cover}=signoffTiming(f.chart)
    if(f.beat>=blackout) return f.beat<click?'쉿…':f.beat<cover+.4?'딸깍! 다음 박에 D / J / →  [반려!] 방송 재개 차단':''
    if(f.chart.track==='final-remix' && pattern==='C') return '방종 뽀뽀 A / ← [처리 완료♡] · 연장 민원 D / J / → [반려!]'
  }
  if(f.chart.track==='remix-1' && chapter==='fever') return '마지막 카운트다운! 매 마디 네 번째 박에 ON AIR!'
  if(f.chart.track==='remix-2' && chapter==='fever') return 'FEVER LIVE! 인사 A / ← · 고인물은 D / J / → 로 잉쨔!'
  if(f.chart.track==='final-remix') {
    if(chapter==='ch01' && f.beat>=f.chart.cuts[0]-4) return '종 두 번을 듣고 A 두 번!'
    if(chapter==='ch07' && pattern==='C') return '외운 순서로 폭파! 좌우좌우 → 우좌우, 마지막은 한 박 쉬어요!'
    if(chapter==='fever') return sceneTitles.fever+' 네 번째 박마다 A, 마지막은 한 박 쉬고 한 번 더!'
    if(pattern==='cut') return '다음은 N포즈! 띵·띵 → A!'
  }
  const grid=cycleGrid(chapter)
  if(grid) return grid.patterns[pattern].hint
  return hints[pattern]
}
const timeText = (sec:number) => Math.floor(Math.max(0,sec)/60)+':'+String(Math.floor(Math.max(0,sec)%60)).padStart(2,'0')

// Live input resolves after the chord window. Use the chart note for beat-synced
// clears so neither input jitter nor the next animation frame moves the downbeat.
export function playFeedback(mixer:AudioMixer,{sound,clear,clearDelay}:Feedback,at:number,until:number,noteAt=at) {
  const delay=clearDelay??.085
  // Normally give the hit 85 ms. In a one-beat gap (e.g. CH.02) output
  // latency can consume the margin, so try that offset on the chart instead.
  const latest=until-.300
  const start=clearDelay===undefined && at+delay<latest ? at+delay : noteAt+delay
  const speak=clear && start>at && start<latest
  // The mixer fades a long launch tail to silence at the voice entrance.
  mixer.play(sound,'hit',at,1,false,speak && clearDelay!==undefined ? start : until)
  if(speak) mixer.play(clear,'reaction',start,.72,false,until)
}

export class Session {
  private readonly hint=$('hint')
  private readonly clockRead=$('clockRead')
  private processed=0
  private animation=0
  private readonly main:Chart
  private readonly autoSkip:boolean
  private chapter?:Broadcast
  private nextPaint=-Infinity
  private map!:TempoMap
  private judge!:Judgement
  private readonly frame:Frame
  private origin!:number
  private ended=false
  private demo:ReturnType<typeof demonstration>=[]
  private assists=new Set<string>()
  private trialBars=0
  private queuedTrial?:{chart:Chart; sources:AudioBufferSourceNode[]}
  private endingAt?:number

  constructor(track:Track, private difficulty:Difficulty, private clock:AudioClock, private renderer:StageRenderer,
              private onMiss:()=>void, private onEnd:(j:Judgement)=>void, skip:boolean|'retry'=false,
              private onChapterChange?:(chapter:Broadcast)=>void, private onHype?:()=>void,
              private powerSaver=()=>false) {
    this.main=charts[track]
    const standalone=track!=='m1-transition' && !isRemix(track)
    // Only a Hub auto-skip adds a count-in. Result retries still start immediately.
    this.autoSkip=standalone && skip===true
    const practice=standalone && !skip ? new PracticeController(practiceSteps[track]) : undefined
    const chart=practice?.step.chart??this.main
    this.frame={chart,practice,beat:0,sec:0,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity,combo:0,reactions:new Reactions(chart,this.difficulty)}
    clock.start(this.main,practice?.step.chart,this.autoSkip)
    this.begin(chart,clock.startTime)
    this.controls(!!practice)
    this.draw()
  }
  private controls(show:boolean) {
    $('skip').hidden=$('demoHold').hidden=!show
    this.clockRead.hidden=show
  }
  private begin(chart:Chart, at:number) {
    this.origin=at
    this.frame.chart=chart
    this.frame.reactions=new Reactions(chart,this.difficulty)
    this.frame.stamp=undefined
    this.frame.press=undefined
    this.map=new TempoMap(chart.tempo)
    this.frame.beatSec=this.map.beatToSec(1)
    this.frame.spaceAt=undefined
    this.judge=new Judgement(chart,this.difficulty,this.clock.offsetMs)
    this.processed=0
    this.demo=[]
    if(this.frame.practice) {
      if(this.queuedTrial?.chart!==chart) {
        this.queuedTrial?.sources.forEach(node=>this.clock.mixer.cancel(node))
        this.clock.beginTrial(chart,at)
      }
      this.queuedTrial=undefined
      if(this.frame.practice.demo) this.showDemo()
    }
  }
  private showDemo() {
    const {chart}=this.frame
    this.demo=demonstration(chart)
    this.frame.reactions=new Reactions(chart,this.difficulty)
    for(const {row,sound,clear} of this.demo) {
      const time=this.origin+row.sec
      if(time<this.clock.ctx.currentTime || this.judge.done.has(row.index)) continue
      this.clock.mixer.play(sound,'hit',time,.82)
      this.clock.mixer.play(DEMO_CLICK,'hit',time)
      if(clear==='react_ch03_boarded') this.clock.mixer.play(clear,'reaction',time+.085,.72)
    }
  }
  assist(source:string,held:boolean) {
    const p=this.frame.practice
    if(!p || this.leaving || this.ended) return
    if(held) this.assists.add(source)
    else this.assists.delete(source)
    const demo=p.demo
    p.assist(!!this.assists.size,this.judge.results)
    if(!demo && p.demo) this.showDemo()
  }
  blur() {
    this.assists.clear()
    this.assist('',false)
  }
  skip() { this.leavePractice(false) }
  private leavePractice(graduated:boolean, boundary?:number) {
    if(!this.frame.practice || this.leaving) return
    this.clock.exitPractice(graduated,boundary)
    this.queuedTrial=undefined
    this.assists.clear()
    this.demo=[]
    this.processed=0
    this.judge=new Judgement(this.main,this.difficulty,this.clock.offsetMs)
    this.frame.reactions=new Reactions(this.frame.chart,this.difficulty)
    this.frame.stamp=graduated?'완벽해!':undefined
    this.controls(false)
    this.clockRead.hidden=true
  }
  stop() {
    this.ended=true
    cancelAnimationFrame(this.animation)
    this.clock.stop()
  }
  get remix() {return isRemix(this.main.track)}
  get twoButton() {return isTwoButton(chapterAt(this.frame.chart,this.frame.beat))}
  spaceHint() {
    if(this.twoButton) this.frame.spaceAt=this.clock.outputAt()-this.origin
  }
  input(event:Event,down:boolean,lane:Lane='any') {
    // All deployed notes fire on a fresh down edge. Keyup only rearms the
    // physical source and cannot consume, release or delay another tap.
    if(this.ended || this.endingAt!==undefined || !down) return
    const now=this.clock.outputAt(event.timeStamp)
    this.updateChart(now)
    if(this.leaving || this.frame.practice?.demo || now<this.origin) return
    const sec=this.clock.inputAt(event)-this.origin
    const two=isTwoButton(chapterAt(this.frame.chart,this.map.secToBeat(sec)))
    const result=this.judge.input(sec,true,two?lane:'any')
    if(this.frame.practice && result && 'index' in result)
      this.frame.press={index:result.index,at:now-this.origin}
    this.collect(now)
    if(result?.grade==='Whiff') {
      const sec=now-this.origin
      const sound=this.frame.reactions.whiff(result,this.map.secToBeat(sec),sec)
      if(sound) this.feedback({sound},now)
    }
  }
  private get leaving() { return !!this.frame.practice && Number.isFinite(this.clock.mainAt) }
  private updateChart(now:number) {
    if(!this.leaving || now<this.clock.mainAt) return
    this.frame.practice=undefined
    this.begin(this.main,this.clock.mainAt)
    this.controls(false)
  }
  private feedback(feedback:Feedback,now:number,noteAt?:number) {
    const {mixer,ctx}=this.clock
    const next=this.frame.reactions.nextCall(now-this.origin)
    const boundary=this.frame.practice ? this.map.beatToSec(this.frame.chart.length) : Infinity
    const until=this.origin+Math.min(next,boundary)-.004
    // Bound late hits, whiffs and timeout sounds against the actual output
    // deadline. The mixer fades to zero even with a large calibration offset.
    if(until<=ctx.currentTime+.015) return
    if(this.frame.practice && feedback.clear!=='react_ch03_boarded') feedback={sound:feedback.sound}
    playFeedback(mixer,feedback,ctx.currentTime,until,noteAt)
  }
  private collect(now:number) {
    while(this.processed<this.judge.results.length) {
      const row=this.judge.results[this.processed]
      // Publish a correct lane once the opposite-key window has closed. A
      // chord then plays exactly one wrong sound and never displays a clear.
      if(this.frame.chart.notes[row.index].lane && row.grade!=='Miss' &&
        now-this.origin-this.clock.offsetMs/1000-row.sec<=CHORD_SECONDS+1e-7) break
      this.processed++
      const feedback=this.frame.reactions.respond(row,now-this.origin)
      if(!this.frame.practice) {
        if(row.grade==='Miss') this.onMiss()
        else if(this.frame.reactions.streak && this.frame.reactions.streak%4===0) this.onHype?.()
      }
      this.feedback(feedback,now,this.origin+this.judge.times[row.index])
    }
  }
  private practiceBoundary(now:number) {
    const p=this.frame.practice!
    const bars=this.trialBars+this.frame.chart.length/4
    const end=barTime(this.map,this.clock.startTime,bars,this.clock.ctx.sampleRate)
    if(now<end-.15 || this.demo.length || !p.demo && this.processed<this.judge.results.length) return
    if(!p.demo && this.frame.chart.notes.some((n,i)=>n.kind!=='rest' && !this.judge.done.has(i))) return
    // Schedule the next downbeat ahead of time, even on failure. The old
    // chart owns input until the exact boundary. H can still change the preview.
    const preview=p.outcome(this.judge.results)
    if(preview==='graduate') this.clock.endLoopAt(end)
    else {
      const chart=preview==='step'?p.steps[p.index+1].chart:p.step.chart
      if(this.queuedTrial?.chart!==chart) {
        this.queuedTrial?.sources.forEach(source=>this.clock.mixer.cancel(source))
        this.queuedTrial={chart,sources:this.clock.beginTrial(chart,end)}
      }
    }
    if(now+1e-7<end) return
    this.trialBars=bars
    const outcome=p.finish(this.judge.results)
    if(outcome==='graduate') {
      this.leavePractice(true,end)
      return
    }
    const passed=outcome==='step', failed=outcome==='retry'
    if(passed || failed) this.clock.mixer.play(passed?'ui_practice_ok':'ui_practice_retry','reaction')
    this.begin(p.step.chart,end)
    if(passed || failed) this.frame.stamp=passed?'좋아!':'한 번 더!'
  }
  private draw=()=>{
    if(this.ended) return
    const now=this.clock.outputAt()
    this.updateChart(now)
    const f=this.frame
    if(!this.leaving) {
      if(f.practice?.demo) {
        while(this.demo.length && this.demo[0].row.sec<=now-this.origin) {
          const {row}=this.demo.shift()!
          f.reactions.respond(row,row.sec)
        }
      } else {
        // Allow timestamped DOM events one rendering turn to reach the handler.
        this.judge.advance(now-this.origin-this.clock.offsetMs/1000-.04)
        this.collect(now)
      }
      if(f.practice) this.practiceBoundary(now)
    }
    f.sec=now-this.origin
    const counting=this.leaving || (this.autoSkip && f.sec<0)
    f.beatsLeft=counting ? this.map.secToBeat(this.clock.mainAt-now) : Infinity
    f.beat=counting?0:this.map.secToBeat(f.sec)
    // Follow the rendered chapter on the output clock, including the first
    // frame and cuts crossed while the browser skipped rendering frames.
    const scene:Scene=chapterAt(f.chart,f.beat)
    const {cover}=signoffTiming(f.chart)
    const reversal=scene==='signoff' && f.beat>=cover && f.reactions.onBeat(cover)
    const launcher=scene==='ch10' && phraseAt(f.chart,f.beat).pattern==='C'
    const finale=scene==='signoff' && f.chart.track==='final-remix' && f.beat>=closing.blackout-16
    const chapter=reversal && reversal.grade!=='Miss'?'encore':launcher?'launcher':setFever(f.chart,f.beat)?'fever':scene
    const broadcast=finale && chapter==='signoff'?'ch12':chapter
    if(this.chapter!==broadcast) {
      this.chapter=broadcast
      this.onChapterChange?.(broadcast)
    }
    if(!f.practice && f.beat>=this.main.length) {
      this.judge.advance(Infinity)
      this.collect(now)
      // Let the victory animation finish after the last judged response.
      this.endingAt??=now
      const outro=this.main.track==='ch07'||this.main.track==='signoff'?1.8:
        this.main.track==='sebae'||this.main.track==='bongpang'?1.6:0
      if(now-this.endingAt>=outro) {
        this.stop()
        this.onEnd(this.judge)
        return
      }
      f.beat=this.main.length-.001
      if(this.main.track==='sebae') f.clear=this.judge.score().accuracy>=scoring[this.difficulty].clear
    }
    // Only paint on the 60 Hz grid. Input, misses, cuts and scheduling have
    // already run on their own clocks. Carry fractional high-refresh frames.
    this.animation=requestAnimationFrame(this.draw)
    if(this.powerSaver()) {
      if(now+.0005<this.nextPaint) return
      this.nextPaint=(now-this.nextPaint>1/60?now:this.nextPaint)+1/60
    } else this.nextPaint=-Infinity
    f.clears=f.practice?.progress(this.judge.results.slice(0,this.processed))
    if(f.practice?.demo) f.combo=0
    else if(this.processed===this.judge.results.length) f.combo=this.judge.score().combo
    const pattern=this.renderer.render(f)
    const hint=counting?'본방송을 준비하세요!':f.practice?.step.hint??stageHint(pattern,chapter,f)
    setText(this.hint,hint)
    const time=timeText(Math.min(f.sec,this.map.beatToSec(f.chart.length)))+' / '+timeText(this.map.beatToSec(f.chart.length))
    setText(this.clockRead,time)
  }
}
