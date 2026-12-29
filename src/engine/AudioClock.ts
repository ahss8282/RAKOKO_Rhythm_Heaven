import { preferences } from './SaveStore'
import { AudioMixer } from './AudioMixer'
import { TempoMap } from './TempoMap'
import { isRemix, PRACTICE_BEATS, type Chart } from './ChartLinter'

export const offsetStep = (n: number) => Math.max(-150, Math.min(150, Math.round(n / 5) * 5)) || 0
export const storedOffset = () => offsetStep(Number(preferences.getItem('rakoko.offset')))
export const LOOKAHEAD = .15
export const TICK_MS = 25

export function barTime(map: TempoMap, origin: number, bar: number, rate = 48000) {
  return origin + map.beatToSample(bar * 4, rate) / rate
}

export function toOutputTime(ms: number, stamp: AudioTimestamp, now: number, wallMs: number, latency = 0) {
  if (ms > 1e12) ms -= performance.timeOrigin
  if (stamp.performanceTime && stamp.contextTime !== undefined && Math.abs(wallMs - stamp.performanceTime) < 1000)
    return stamp.contextTime + (ms - stamp.performanceTime) / 1000
  return now - latency + (ms - wallMs) / 1000
}

export class AudioClock {
  readonly ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 })
  readonly mixer = new AudioMixer(this.ctx)
  offsetMs = storedOffset()
  private timer = 0
  private origin = 0
  private nextMain = 0
  private nextTransition = 0
  private mainChart!: Chart
  private mainMap!: TempoMap
  private practice?: Chart
  private practiceLoop?: AudioBufferSourceNode
  mainAt = Infinity

  outputAt(ms = performance.now()) {
    const c = this.ctx
    if (c.state !== 'running') return c.currentTime
    return toOutputTime(ms, c.getOutputTimestamp?.() ?? {}, c.currentTime, performance.now(),
      (c.outputLatency || 0) + (c.baseLatency || 0))
  }
  inputAt(event: Event) { return this.outputAt(event.timeStamp) - this.offsetMs / 1000 }
  get startTime() { return this.origin }

  start(main: Chart, practice?: Chart, countIn=false) {
    this.stop()
    this.mainChart = main
    this.mainMap = new TempoMap(main.tempo)
    this.practice = practice
    this.origin = Math.ceil((this.ctx.currentTime + .35) * this.ctx.sampleRate) / this.ctx.sampleRate
    if(isRemix(main.track) || countIn) {
      for(let i=0;i<4;i++)
        this.mixer.play(i===3?'ui_count_go':'ui_count_tick','cue',this.origin+this.mainMap.beatToSec(i))
      this.origin=barTime(this.mainMap,this.origin,1,this.ctx.sampleRate)
    }
    this.nextMain = 0
    this.nextTransition = 0
    if (!practice) this.queueMain(this.origin)
    else if (practice.length===PRACTICE_BEATS)
      this.practiceLoop=this.mixer.play(main.track + '/practice', 'bgm', this.origin, .68, true)
    this.tick()
    this.timer = window.setInterval(this.tick, TICK_MS)
  }
  private queueMain(time: number) {
    this.mainAt = time
    this.mixer.play(this.mainChart.track + '/main', 'bgm', time)
  }
  // A 16-beat trial rides the native loop. Short shrine drills start on
  // sample zero too, with a short fade before retriggering their downbeat.
  beginTrial(chart:Chart, at:number) {
    this.practice=chart
    const map=new TempoMap(chart.tempo)
    const sources=chart.cues.map(cue=>
      this.mixer.play(cue.name,'cue',at+map.beatToSec(cue.beat),cue.gain))
    if(chart.length<PRACTICE_BEATS)
      sources.push(this.mixer.play(chart.track+'/practice','bgm',at,.68,false,at+map.beatToSec(chart.length)))
    return sources
  }
  endLoopAt(boundary:number) {
    // Stop on the last sample before the next kick, even when the display
    // reaches the boundary a frame later than the audio thread.
    this.practiceLoop?.stop(boundary)
    this.practiceLoop=undefined
  }
  exitPractice(graduated=false, boundary=this.ctx.currentTime) {
    if (!this.practice || Number.isFinite(this.mainAt)) return
    this.practice=undefined
    this.mixer.stop()
    const rate=this.ctx.sampleRate
    let start=Math.ceil((this.ctx.currentTime+.09)*rate)/rate
    if(graduated) {
      // One bar for the stamp, one for count-in, with no render-frame offset.
      const lastBar=Math.round(this.mainMap.secToBeat(boundary-this.origin)/4)
      start=barTime(this.mainMap,this.origin,lastBar+2,rate)
      this.mixer.play('ui_practice_ok','reaction')
      for(let i=0;i<4;i++)
        this.mixer.play(i===3?'ui_count_go':'ui_count_tick','cue',start-this.mainMap.beatToSec(4-i))
    }
    this.queueMain(start)
    this.tick()
  }
  private tick = () => {
    const horizon = this.ctx.currentTime + LOOKAHEAD
    const {cues,transitions} = this.mainChart
    while (this.nextMain < cues.length) {
      const cue = cues[this.nextMain]
      const time = this.mainAt + this.mainMap.beatToSec(cue.beat)
      if (time > horizon) break
      if (time>=this.ctx.currentTime-.02)
        this.mixer.play(cue.name,'cue',time,cue.gain)
      this.nextMain++
    }
    // Absolute audio time, independent of input, verdicts and phrase clears.
    while (transitions && this.nextTransition < transitions.length) {
      const {beat,sound,gain} = transitions[this.nextTransition]
      const time = this.mainAt + this.mainMap.beatToSec(beat)
      if (time > horizon) break
      const boundary = this.mainAt + this.mainMap.beatToSec(Math.floor(beat)+1)
      if (time >= this.ctx.currentTime-.02)
        this.mixer.playTransition(sound,time,gain,boundary)
      this.nextTransition++
    }
  }
  stop() {
    clearInterval(this.timer)
    this.mixer.stop()
    this.mainAt = Infinity
    this.practice = undefined
    this.practiceLoop = undefined
  }
}
