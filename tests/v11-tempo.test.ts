import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { AudioClock } from '../src/engine/AudioClock'
import type { AudioMixer } from '../src/engine/AudioMixer'
import type { Frame, StageRenderer } from '../src/stages/StageRenderer'
import { displayOrder, lintChart, lintPractice, supportedBpms, type Chart } from '../src/engine/ChartLinter'
import { Judgement } from '../src/engine/Judgement'
import { TempoMap } from '../src/engine/TempoMap'
import { activeLane } from '../src/stages/KeyGuides'
import { demonstration, practiceSteps } from '../src/stages/PracticeController'
import { Reactions } from '../src/stages/Reactions'
import { charts, playFeedback, Session } from '../src/stages/Session'

afterEach(()=>vi.unstubAllGlobals())

const installed=(id:string,file:string)=>JSON.parse(readFileSync('public/audio/'+id+'/'+file+'.json','utf8'))

it.each(Object.values(charts))('$track has the published sample grid and exact Normal / Hard replays',chart=>{
  const bpm=chart.track==='ch10'?180:150
  const map=new TempoMap(chart.tempo)
  expect(chart.tempo).toEqual([{beat:0,bpm}])
  expect(installed(chart.track,'tempoMap').segments).toEqual(chart.tempo)
  const {files,sampleRate}=installed(chart.track,'manifest')
  expect(map.beatToSample(chart.length,sampleRate)).toBe(files['main.wav'].frames)
  expect(lintChart(chart)).toEqual([])
  const taps=chart.notes.filter(n=>n.kind==='tap')
  for(const level of ['normal','hard'] as const) {
    const judge=new Judgement(chart,level)
    for(const {beat,lane} of taps) judge.input(beat*60/bpm,true,lane)
    judge.advance(Infinity)
    expect(judge.score()).toMatchObject({accuracy:100,perfect:taps.length,best:taps.length,miss:0,good:0})
    const replay=Judgement.replay(JSON.parse(judge.exportLog()))
    expect(replay.results).toEqual(judge.results)
  }
})

function checkKeyLead(chart:Chart,map:TempoMap) {
  const beatSec=map.beatToSec(1)
  const note=chart.notes.find(n=>n.kind==='tap')!
  const at=(lead:number)=>activeLane({chart,beatSec,beat:note.beat-lead/beatSec,
    sec:map.beatToSec(note.beat)-lead,reactions:new Reactions(chart),combo:0,beatsLeft:Infinity})
  const limit=Math.min(.125*beatSec,.05)
  expect(at(limit+.001)).toBeUndefined()
  expect(at(limit)).toBe(note.lane??'any')
}

it.each(displayOrder)('%s uses the same tempo for every drill and caps the key lead in seconds',id=>{
  const main=charts[id]
  const map=new TempoMap(main.tempo)
  expect(installed(id,'manifest').files['practice.wav'].frames).toBe(map.beatToSample(16))
  for(const {chart} of practiceSteps[id]) {
    expect(chart.tempo).toEqual(main.tempo)
    expect(lintPractice(chart)).toEqual([])
    checkKeyLead(chart,map)
  }
})

it.each([
  [charts.ch10,1/3,[60,76,92]],
  [charts['final-remix'],.4,[316]]
] as const)('lands the $track launch voice on local beat 12 even after chord arbitration',(chart,delay,beats)=>{
  const map=new TempoMap(chart.tempo)
  const voice=JSON.parse(readFileSync('public/audio/sfx-manifest.json','utf8')).cues.react_ch10_giteuk
  const launches=demonstration(chart).filter(hit=>hit.sound==='hit_ch10_launch')
  expect(launches.map(({row})=>chart.notes[row.index].beat+1)).toEqual(beats)
  for(const {row,...feedback} of launches) {
    expect(feedback).toEqual({sound:'hit_ch10_launch',clear:'react_ch10_giteuk',clearDelay:delay})
    const beat=chart.notes[row.index].beat
    const downbeat=map.beatToSec(beat+1)
    expect(map.beatToSample(beat+5)-map.beatToSample(beat+1)-voice.frames).toBeGreaterThan(.8*48_000)
    const play=vi.fn()
    const at=row.sec+.043, until=map.beatToSec(beat+5)-.004
    playFeedback({play} as unknown as AudioMixer,feedback,at,until,row.sec)
    expect(play.mock.calls).toHaveLength(2)
    expect(play.mock.calls[0]).toEqual([feedback.sound,'hit',at,1,false,expect.closeTo(downbeat,9)])
    expect(play.mock.calls[1]).toEqual([feedback.clear,'reaction',expect.closeTo(downbeat,9),.72,false,until])
  }
})

it('keeps the standard 85 ms clear delay and checks the remaining room after the delay',()=>{
  const play=vi.fn(), mixer={play} as unknown as AudioMixer
  const feedback={sound:'hit_ch03_train',clear:'react_ch03_boarded'}
  playFeedback(mixer,feedback,1,1.4)
  expect(play).toHaveBeenLastCalledWith(feedback.clear,'reaction',1.085,.72,false,1.4)
  play.mockClear()
  playFeedback(mixer,feedback,1,1.38)
  expect(play).toHaveBeenCalledExactlyOnceWith(feedback.sound,'hit',1,1,false,1.38)
})

it('fits CH.02 cheers in a one-beat gap without weakening the 300 ms guard',()=>{
  const play=vi.fn(), mixer={play} as unknown as AudioMixer
  const cheer={sound:'hit_ch02_perfect_2',clear:'react_ch02_phrase_clear'}
  // The context is 40 ms ahead of the audible note at 1s.
  playFeedback(mixer,cheer,1.04,1.396,1)
  expect(play).toHaveBeenLastCalledWith(cheer.clear,'reaction',1.085,.72,false,1.396)
  play.mockClear()
  playFeedback(mixer,cheer,1.04,1.38,1)
  expect(play).toHaveBeenCalledExactlyOnceWith(cheer.sound,'hit',1.04,1,false,1.38)
})

function launchSession(track:Chart['track'],skip:boolean|'retry') {
  let now=0, frame!:Frame, draw!:()=>void
  const play=vi.fn((_key:string,_bus:string,_at:number)=>({stop:vi.fn()}))
  vi.stubGlobal('document',{getElementById:()=>({})})
  vi.stubGlobal('window',{setInterval:vi.fn()})
  vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{draw=fn})
  vi.stubGlobal('cancelAnimationFrame',vi.fn())
  const clock=Object.assign(Object.create(AudioClock.prototype),{
    ctx:{get currentTime(){return now},sampleRate:48000},offsetMs:0,tick:vi.fn(),
    outputAt:()=>now,inputAt:()=>now,mixer:{play,stop:vi.fn()}
  }) as AudioClock
  const renderer={render:(f:Frame)=>{frame=f;return 'A'}} as unknown as StageRenderer
  const session=new Session(track,'normal',clock,renderer,vi.fn(),vi.fn(),skip)
  const advance=(at:number)=>{now=at;draw()}
  return {clock,frame,session,advance,plays:play.mock.calls}
}

it.each(displayOrder)('%s auto-skip goes through one four-beat count-in without starting a drill',id=>{
  const {clock,frame,advance,plays}=launchSession(id,true)
  const map=new TempoMap(charts[id].tempo)
  expect(frame.practice).toBeUndefined()
  expect(frame.chart).toBe(charts[id])
  expect(plays.map(([key])=>key)).toEqual(['ui_count_tick','ui_count_tick','ui_count_tick','ui_count_go',id+'/main'])
  expect(plays.map(([, ,at])=>Math.round((clock.mainAt-at)*48_000)))
    .toEqual([4,3,2,1,0].map(i=>map.beatToSample(i)))
  advance(clock.mainAt-map.beatToSec(2))
  expect(frame.beatsLeft).toBeCloseTo(2)
  advance(clock.mainAt)
  expect(frame.beat).toBeCloseTo(0)
  expect(frame.beatsLeft).toBe(Infinity)
})

it('keeps normal drills, instant retries and the original composite count-ins',()=>{
  expect(launchSession('ch10',false).frame.practice?.mode).toBe('listen')
  expect(launchSession('ch10','retry').plays.map(([key])=>key)).toEqual(['ch10/main'])
  expect(launchSession('m1-transition',true).plays.map(([key])=>key)).toEqual(['m1-transition/main'])
  for(const id of ['remix-1','remix-2','final-remix'] as const)
    expect(launchSession(id,true).plays.filter(([key])=>key.startsWith('ui_count_'))).toHaveLength(4)
})

it('plays the CH.10 chime without speech in both the practice demo and a completed drill',()=>{
  const {clock,frame,session,advance,plays}=launchSession('ch10',false)
  const map=new TempoMap(charts.ch10.tempo)
  for(const [i,{chart}] of practiceSteps.ch10.entries()) {
    const trial=clock.startTime+map.beatToSec(i*32+16)
    advance(trial)
    expect(frame.practice?.mode).toBe('try')
    for(const {row} of demonstration(chart)) {
      advance(trial+row.sec)
      session.input(new Event('keydown'),true,row.lane)
      // Resolve the chord window while the drill is still playing.
      advance(trial+row.sec+.033)
    }
    advance(trial+map.beatToSec(16))
  }
  expect(plays.filter(([key])=>key==='hit_ch10_launch')).toHaveLength(2)
  expect(plays.some(([key])=>key==='react_ch10_giteuk')).toBe(false)
})

it.each(supportedBpms)('keeps exact loops and a bounded key lead at %i BPM',bpm=>{
  const chart={...practiceSteps.ch04[0].chart,tempo:[{beat:0,bpm}]}
  const map=new TempoMap(chart.tempo)
  const frames=48_000*60/bpm
  expect(Number.isInteger(frames)).toBe(true)
  expect(map.beatToSample(16*100)).toBe(frames*16*100)
  checkKeyLead(chart,map)
})

it('accepts only supported standalone tempos and locks all composite edits to 150',()=>{
  expect(supportedBpms).toEqual([100,120,125,128,144,150,160,180])
  for(const bpm of [...supportedBpms,110,116,140,149.5,200]) {
    const tempo=[{beat:0,bpm}]
    const allowed=supportedBpms.some(value=>value===bpm)
    expect(!lintChart({...charts.ch04,tempo}).length).toBe(allowed)
    expect(!lintPractice({...practiceSteps.ch04[0].chart,tempo}).length).toBe(allowed)
    for(const id of ['remix-1','remix-2','final-remix','m1-transition'] as const)
      expect(!lintChart({...charts[id],tempo}).length).toBe(bpm===150)
  }
})
