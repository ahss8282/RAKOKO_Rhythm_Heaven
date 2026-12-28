import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioClock } from '../src/engine/AudioClock'
import { samplesFor } from '../src/engine/AudioMixer'
import { chapterAt, hubTracks, lintChart, type Chart, type HubTrack } from '../src/engine/ChartLinter'
import { ChannelChat, type Broadcast } from '../src/engine/ChannelChat'
import { Judgement } from '../src/engine/Judgement'
import { SAVE_KEY, SaveStore } from '../src/engine/SaveStore'
import { keyLane } from '../src/engine/StagePointer'
import { TempoMap } from '../src/engine/TempoMap'
import { finalRemix as chart } from '../src/stages/final_remix'
import { Reactions, phraseAt } from '../src/stages/Reactions'
import { Session } from '../src/stages/Session'
import type { Frame, StageRenderer } from '../src/stages/StageRenderer'

const starts=Array.from({length:14},(_,i)=>i*32)
const channels=['ch01','ch02','ch06','ch04','ch07','ch05','ch03','sebae','bongpang','ch10','ch11','signoff','fever','signoff']
const broadcasts=[...channels.slice(0,10),'launcher',...channels.slice(10,-1),'ch12']
const targets=chart.notes.filter(n=>n.kind==='tap')
const tempo=new TempoMap(chart.tempo)
const bank=samplesFor(chart.track)
afterEach(()=>vi.unstubAllGlobals())

describe('112-bar FINAL REMIX',()=>{
  it('maps every switch to an exact two-beat cue pocket and inclusive ownership quarantine',()=>{
    expect(lintChart(chart)).toEqual([])
    expect(chart.tempo).toEqual([{beat:0,bpm:150}])
    expect(chart.length/4).toBe(112)
    expect(tempo.beatToSample(chart.length,48000)).toBe(8601600)
    expect(chart.cuts).toEqual(starts.slice(1))
    expect(chart.chapterOrder).toEqual(channels)
    expect(chart.notes.filter(n=>n.kind!=='tap')).toEqual([{beat:19,kind:'rest'},{beat:27,kind:'rest'},{beat:43,kind:'rest'}])
    expect(targets).toHaveLength(159)
    const j=new Judgement(chart,'normal')
    for(const [i,b] of starts.entries()) {
      expect(chapterAt(chart,b)).toBe(channels[i])
      const end=starts[i+1]??448
      expect(end-b).toBe(32)
      const notes=chart.notes.filter(n=>n.beat>=b && n.beat<end)
      expect(notes[0].beat-b).toBeGreaterThanOrEqual(2)
      expect(end-notes.at(-1)!.beat).toBeGreaterThanOrEqual(2)
      if(!i) continue
      const t=tempo.beatToSec(b)
      for(const ms of [-120,-75,0,75,120]) expect(j.lock.acceptsTap(t+ms/1000)).toBe(false)
      for(const ms of [-121,121]) expect(j.lock.acceptsTap(t+ms/1000)).toBe(true)
    }
    expect(chart.cues.every(c=>bank.includes(c.name))).toBe(true)
  })

  it('rejects paired holds, bad lanes, missing calls, short scenes and taps or rests on either cut margin',()=>{
    const fail=(changes:Partial<Chart>)=>expect(lintChart({...chart,...changes}).length).toBeGreaterThan(0)
    fail({length:240})
    fail({tempo:[{beat:0,bpm:151}]})
    fail({cuts:[4,...chart.cuts.slice(1)]})
    fail({notes:[{beat:3,kind:'hold_start'},{beat:6,kind:'hold_release'},...chart.notes.slice(1)]})
    fail({notes:chart.notes.map(n=>n.beat===163?{...n,lane:'any'}:n)})
    fail({cues:chart.cues.filter(c=>c.beat!==160)})
    fail({cues:chart.cues.map(c=>c.beat===224?{...c,name:'cue_ch10_o'}:c)})
    fail({notes:chart.notes.map(n=>n.beat===436?{...n,lane:'left'}:n)})
    fail({notes:[chart.notes[0],...chart.notes]})
    fail({chapterOrder:chart.chapterOrder!.map(id=>id==='bongpang'?'ch09':id)})
    fail({cues:chart.cues.slice(0,-1)})
    for(const b of chart.cuts) for(const dt of [-1.5,-.25,0,.25,1.5]) for(const kind of ['tap','rest'] as const)
      fail({notes:[...chart.notes,{beat:b+dt,kind}].sort((a,b)=>a.beat-b.beat)})
  })

  it('routes the modern patterns and gives the last mic click one right-lane answer',()=>{
    expect(targets.filter(n=>n.beat>=48 && n.beat<64).map(n=>n.beat)).toEqual([50,51.5,54,55.5,58,59.5])
    expect(phraseAt(chart,80)).toMatchObject({pattern:'C',curtain:false})
    expect(starts.slice(3).map(b=>[phraseAt(chart,b).pattern,phraseAt(chart,b+16).pattern].join('')))
      .toEqual(['AC','BC','BC','AC','BC','BC','BC','AC','AB','AA','Ccut'])
    expect(chart.cues.some(c=>c.name==='cue_cameo_snap')).toBe(false)
    expect(chart.cues.find(c=>c.name==='cue_ch03_climb_dragon')?.beat).toBe(216)
    expect(targets.filter(n=>n.beat>=416).map(n=>[n.beat,n.lane])).toEqual([
      [418,'right'],[422,'left'],[423,'left'],[425,'right'],[427,'left'],[430,'right'],[436,'right']])
    expect(chart.cues.slice(-2)).toEqual([{beat:432,name:'sfx_ch12_crt_off'},{beat:435,name:'cue_ch12_mic_click'}])
    for(const code of ['KeyD','KeyJ','ArrowRight']) expect(keyLane(code,true,true)).toBe('right')
    expect(keyLane('Space',true,true)).toBeUndefined()
    expect(targets.filter(n=>n.beat>=144 && n.beat<160).map(n=>n.lane)).toEqual([
      'left','right','left','right','right','left','right'])
    for(const id of [...chart.chapterOrder!,'launcher','ch12','encore'] as const) {
      const feed=new ChannelChat(id,false,true)
      expect(new Set(Array.from({length:5},()=>feed.next())).size).toBe(5)
    }
  })

  it.each(['normal','hard'] as const)('scores 100%% with only keydowns on %s',level=>{
    const judge=new Judgement(chart,level)
    for(const n of targets) judge.input(tempo.beatToSec(n.beat),true,n.lane)
    judge.advance(Infinity)
    expect(judge.score()).toMatchObject({perfect:159,good:0,miss:0,best:159,accuracy:100})
    expect(judge.results.every(row=>row.deltaMs===0)).toBe(true)
  })

  it.each(['normal','hard'] as const)('lands every tap with jitter up to the Good boundary on %s',level=>{
    const j=new Judgement(chart,level), r=new Reactions(chart), sounds:string[]=[]
    for(const [i,n] of targets.entries()) {
      const jitter=(30+(i*13)%(level==='normal'?41:26))*(i%2===0?-1:1)
      const t=tempo.beatToSec(n.beat)+jitter/1000
      const row=j.input(t,true,n.lane)
      expect(row?.grade).toMatch(/Perfect|Good/)
      const {sound,clear}=r.respond(j.results.at(-1)!,t)
      sounds.push(sound)
      if(clear) sounds.push(clear)
    }
    j.advance(Infinity)
    expect(j.score()).toMatchObject({miss:0,best:targets.length})
    if(level==='normal') expect(j.score().accuracy).toBe(100)
    expect(Judgement.replay(JSON.parse(j.exportLog())).results).toEqual(j.results)
    expect(sounds.every(name=>bank.includes(name))).toBe(true)
    expect(sounds).toEqual(expect.arrayContaining(['hit_ch05_cringe_1','hit_ch05_cringe_2','hit_ch05_crack',
      'hit_ch07_mine_boom','hit_ch03_train','react_ch03_boarded','hit_bongpang_case','hit_bongpang_crate',
      'hit_ch10_launch','hit_ch11_high','hit_signoff_heart','hit_signoff_offline']))
    expect(sounds.at(-1)).toBe('hit_signoff_offline')
    expect(sounds).not.toContain('hit_ch12_encore')
  })

  it('keeps the old five records on migration and awards the crown after all hub clears',()=>{
    const old=Object.fromEntries(Object.keys(hubTracks).slice(0,5).map(id=>[id,{cleared:true,plays:2,bestRank:'A'}]))
    let value=JSON.stringify({stages:old})
    const storage={getItem:(k:string)=>k===SAVE_KEY?value:null,setItem:(_:string,v:string)=>{value=v}}
    const save=new SaveStore(storage)
    expect(save.allClear).toBe(false)
    expect(save.state.stages.ch02.plays).toBe(2)
    const id:HubTrack='final-remix'
    expect(save.state.stages[id].plays).toBe(0)
    save.record(id,{best:25,accuracy:68})
    expect(save.allClear).toBe(false)
    save.record(id,{best:targets.length,accuracy:100})
    expect(save.allClear).toBe(false)
    save.record('remix-1',{best:37,accuracy:100})
    expect(save.allClear).toBe(false)
    for(const track of ['ch05','ch03','sebae','remix-2'] as const) save.record(track,{best:20,accuracy:100})
    expect(save.allClear).toBe(false)
    for(const track of ['bongpang','ch10','ch11','signoff'] as const) save.record(track,{best:32,accuracy:100})
    const loaded=new SaveStore(storage)
    expect(loaded.allClear).toBe(true)
    expect(loaded.state.stages[id]).toMatchObject({bestRank:'S',bestStreak:targets.length,plays:2})
  })
})

// Exercise the production lookahead timer, count-in, input handler and RAF
// independently. Simulate delayed event delivery while retaining event time.
function run(hz:number,savePower:boolean,dropLast=false) {
  let time=0, tick!:()=>void, raf!:()=>void, paints=0, result!:Judgement
  const scheduled:{name:string;at:number}[]=[], switches:Broadcast[]=[]
  const node=()=>({gain:{},frequency:{},Q:{},connect:(n:AudioNode)=>n})
  vi.stubGlobal('document',{getElementById:()=>({})})
  vi.stubGlobal('window',{setInterval:(fn:()=>void)=>{tick=fn;return 1}})
  vi.stubGlobal('clearInterval',()=>{})
  vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{raf=fn;return 1})
  vi.stubGlobal('cancelAnimationFrame',()=>{})
  vi.stubGlobal('AudioContext',class {
    sampleRate=48000
    get currentTime(){return time}
    createGain=node
    createBiquadFilter=node
    createWaveShaper=node
  })
  const clock=new AudioClock()
  clock.outputAt=(ms=time*1000)=>ms/1000
  clock.offsetMs=5
  clock.mixer.play=(name,bus,at=time)=>{
    if(bus==='cue') scheduled.push({name,at})
    return {} as AudioBufferSourceNode
  }
  const renderer={render:(f:Frame)=>{paints++;return phraseAt(f.chart,f.beat).pattern}} as unknown as StageRenderer
  const session=new Session('final-remix','normal',clock,renderer,()=>{},j=>{result=j},false,
    c=>switches.push(c),undefined,()=>savePower)
  let i=0,nextTick=.025
  for(let frame=1;frame<=Math.ceil((clock.startTime+179.25)*hz) && !result;frame++) {
    while(nextTick<=frame/hz) {time=nextTick;tick();nextTick+=.025}
    time=frame/hz
    const n=targets[i]
    if(n && (!dropLast || n.beat!==436)) {
      const stamp=clock.startTime+tempo.beatToSec(n.beat)+.005
      if(time>=stamp+.009) {
        session.input({timeStamp:stamp*1000} as Event,true,n.lane)
        i++
      }
    }
    raf()
  }
  const origin=clock.startTime
  expect(scheduled.slice(0,4).map(c=>Math.round((origin-c.at)*48000))).toEqual([76800,57600,38400,19200])
  expect(scheduled.slice(4).map(c=>c.name)).toEqual(chart.cues.map(c=>c.name))
  const error=Math.max(...scheduled.slice(4).map((c,i)=>Math.abs(c.at-origin-chart.cues[i].beat*.4)*1000))
  expect(error.toFixed(3)).toBe('0.000')
  return {paints,switches,result}
}

it.each([120,144,240])('caps %i Hz visuals at 60 without quantizing cue times or key timestamps',hz=>{
  const capped=run(hz,true),unlimited=run(hz,false)
  expect(capped.paints).toBeCloseTo(181.15*60,-1)
  expect(unlimited.paints).toBeCloseTo(181.15*hz,-1)
  expect(capped.result.results).toEqual(unlimited.result.results)
  expect(capped.result.results.every(r=>r.deltaMs===0)).toBe(true)
  expect(capped.result.score().accuracy).toBe(100)
  expect(capped.switches).toEqual([...broadcasts,'encore'])
})

it('keeps the end card and never broadcasts an encore on a missed reversal',()=>{
  const {switches,result}=run(120,true,true)
  expect(switches).toEqual(broadcasts)
  expect(result.score().miss).toBe(1)
})
