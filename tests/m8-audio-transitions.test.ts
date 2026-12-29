import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { AudioClock, LOOKAHEAD } from '../src/engine/AudioClock'
import { lintChart, transitionSamplesFor, type Track } from '../src/engine/ChartLinter'
import { Judgement } from '../src/engine/Judgement'
import banks from '../src/engine/banks.json'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { Reactions } from '../src/stages/Reactions'
import { charts } from '../src/stages/Session'
import { timingSlots } from '../src/stages/TimingGuide'

afterEach(()=>vi.unstubAllGlobals())

const placements:Partial<Record<Track,number[]>>={
  ch04:[31], ch07:[31], ch05:[47,79], bongpang:[31,63], signoff:[31,63],
  ch06:[15,31.45,47.45,79.45],
  'remix-1':[15,47.35,63,71,95.35,111],
  'remix-2':[15,31,47.25,63,71,79,95,111]
}

it('places only free pickups before real pattern changes or room cuts',()=>{
  for(const chart of Object.values(charts)) {
    const fills=chart.transitions??[]
    expect(lintChart(chart)).toEqual([])
    expect(fills.map(e=>e.beat),chart.track).toEqual(placements[chart.track]??[])
    expect(chart.cues.every(c=>!c.name.startsWith('trn_'))).toBe(true)
    for(const {beat,sound,gain} of fills) {
      expect(transitionSamplesFor(chart.track)).toContain(sound)
      expect(sound).toBe(!chart.cuts.length?'trn_drum_fill':
        [47.35,95.35].includes(beat)?'trn_cymbal_rise':'trn_channel_zap')
      expect(gain).toBeGreaterThanOrEqual(.55)
      expect(gain).toBeLessThanOrEqual(.70)
      expect(chart.notes.every(n=>n.kind==='rest'||Math.abs(n.beat-beat)>.35)).toBe(true)
      const next=Math.floor(beat)+1
      if(chart.cuts.length) expect(chart.cuts).toContain(next)
      else {
        const i=chart.phrases.findIndex(p=>p.beat===next)
        expect(i).toBeGreaterThan(0)
        expect(chart.phrases[i-1].pattern).not.toBe(chart.phrases[i].pattern)
      }
    }
  }
  for(const steps of Object.values(practiceSteps))
    for(const {chart} of steps) expect(chart.transitions??[]).toEqual([])
})

it('rejects unprepared sounds, both edges of the tap guard, repeats, anchors and blackouts',()=>{
  const errors=(track:Track,beat:number,sound='trn_drum_fill')=>
    lintChart({...charts[track],transitions:[{beat,sound}]}).join(' ')
  expect(errors('ch04',31,'trn_channel_zap')).toMatch(/Unprepared transition/)
  expect(errors('remix-2',15,'hit_ch07_left')).toMatch(/Unprepared transition/)
  for(const offset of [-.35,0,.35]) expect(errors('ch07',63+offset)).toMatch(/near input/)
  expect(errors('ch06',63)).toMatch(/outside a change/)
  expect(errors('remix-1',31,'trn_channel_zap')).toMatch(/overlaps/)
  for(const beat of [92,93.5,95.75]) expect(errors('signoff',beat)).toMatch(/blackout/)
  for(const beat of [432,435.5]) expect(errors('final-remix',beat)).toMatch(/blackout/)
  expect(transitionSamplesFor('final-remix')).toEqual([])
})

function clockFixture() {
  let tick!:()=>void
  vi.stubGlobal('window',{setInterval:(fn:()=>void)=>{tick=fn;return 0}})
  const node=()=>({connect:vi.fn(target=>target),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn(),
    frequency:{}, Q:{}, gain:{setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn()}})
  class Context {
    currentTime=0
    sampleRate=48000
    createGain=node
    createBiquadFilter=node
    createWaveShaper=node
    createBufferSource=node
    decodeAudioData=async ({path}:{path:string})=>({path,duration:.24,length:11520,numberOfChannels:2})
  }
  vi.stubGlobal('AudioContext',Context)
  const clock=new AudioClock()
  return {clock,advance(time:number) {
    Object.assign(clock.ctx,{currentTime:time})
    tick()
  }}
}

it('schedules every pickup once on the 150 ms clock even when every response is a Miss',()=>{
  const {clock,advance}=clockFixture()
  const play=vi.spyOn(clock.mixer,'play').mockReturnValue({} as AudioBufferSourceNode)
  const transition=vi.spyOn(clock.mixer,'playTransition')
  expect(LOOKAHEAD).toBe(.15)
  for(const chart of [charts.ch04,charts['remix-2'],charts.ch06,charts.ch04]) {
    const beatSec=60/chart.tempo[0].bpm
    clock.start(chart)
    const judge=new Judgement(chart,'normal')
    transition.mockClear()
    for(const [i,{beat,sound,gain}] of chart.transitions!.entries()) {
      const at=clock.mainAt+beat*beatSec
      judge.advance(beat*beatSec-LOOKAHEAD)
      expect(judge.results.at(-1)?.grade).toBe('Miss')
      advance(at-LOOKAHEAD-.001)
      expect(transition).toHaveBeenCalledTimes(i)
      advance(at-LOOKAHEAD+.001)
      advance(at-.05)
      expect(transition).toHaveBeenCalledTimes(i+1)
      const boundary=clock.mainAt+(Math.floor(beat)+1)*beatSec
      expect(play).toHaveBeenLastCalledWith(sound,'transitions',expect.closeTo(at,8),gain,false,
        expect.closeTo(boundary-.012,8))
    }
  }
  clock.stop()
})

it('preloads only the room fills needed and fades late drums independently of BGM ducking',async()=>{
  const {clock}=clockFixture()
  const {mixer}=clock
  const files:string[]=[]
  vi.stubGlobal('fetch',async (path:string)=>{
    files.push(path)
    return {ok:true,arrayBuffer:async()=>({path,byteLength:46080})}
  })
  await mixer.warm('ch06')
  expect(files.filter(f=>f.includes('trn_'))).toEqual([expect.stringMatching(/trn_drum_fill\.wav$/)])
  // No createConstantSource in this context. A cue duck would throw.
  const source=mixer.playTransition('trn_drum_fill',2,.60,2.22)
  expect(source.start).toHaveBeenCalledWith(2)
  expect(source.stop).toHaveBeenCalledWith(expect.closeTo(2.208,8))
  const level=vi.mocked(source.connect).mock.calls[0][0] as unknown as GainNode
  expect(level.connect).toHaveBeenCalledWith(mixer.buses.transitions)
  expect(level.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0,expect.closeTo(2.208,8))
  await mixer.warm('remix-1')
  for(const e of charts['remix-1'].transitions!)
    expect(mixer.playTransition(e.sound,e.beat*.4).start).toHaveBeenCalledWith(e.beat*.4)
  await mixer.warm('remix-2')
  for(const name of [...banks.transitions,...banks.polished])
    expect(files).toContain('/audio/cues/'+name+'.wav')
  expect(mixer.play('hit_ch07_repair','hit').buffer).toBe(mixer.play('hit_ch07_left','hit').buffer)
  expect(mixer.play('hit_ch07_plant','hit').buffer).toBe(mixer.play('hit_ch07_mine_plant','hit').buffer)
  expect(mixer.play('hit_ch07_mine_boom','hit').buffer).toMatchObject({path:'/audio/cues/hit_ch07_mine_boom.wav'})
  clock.stop()
})

it('keeps reaction tails and the practice listen guide independent of the fill bus',()=>{
  const chart=charts['remix-2']
  const r=new Reactions(chart)
  const blue=demonstration(chart).find(({row})=>chart.notes[row.index].beat===46)!
  expect(blue.clear).toBe('react_ch03_blue')
  expect(r.nextCall(blue.row.sec)).toBeCloseTo(48*.4)
  const beatSec=60/charts.ch04.tempo[0].bpm
  expect(new Reactions(charts.ch04).nextCall(30*beatSec)).toBeCloseTo(32*beatSec)
  expect(demonstration(charts.ch04).find(({row})=>row.sec===30*beatSec)?.clear).toBe('react_ch04_pass')
  const lesson=practiceSteps.ch04[0]
  const trial={...lesson.chart,transitions:[{beat:15,sound:'trn_drum_fill'}]}
  const practice=new PracticeController([{...lesson,chart:trial}])
  const slots=timingSlots({chart:trial,practice,beatSec,beat:14,sec:14*beatSec,beatsLeft:Infinity,combo:0,reactions:new Reactions(trial)})
  expect(slots.find(slot=>slot.beat===15)?.label).toBe('·')
})

it('ships the short calls and pickups with clean endings and keeps the completion gap',()=>{
  const index=JSON.parse(readFileSync('public/audio/sfx-manifest.json','utf8'))
  const ms=(key:string)=>index.cues[key].frames/48
  expect(index.sampleRate).toBe(48000)
  expect(200-ms('cue_ch02_shy')).toBeGreaterThan(20)
  expect(400-ms('cue_sebae_rush')).toBeGreaterThanOrEqual(50)
  expect(ms('hit_ch06_complete')).toBeLessThan(1.45*400)
  expect(85+ms('react_ch03_blue')).toBeLessThan(1.25*400)
  for(const key of [...banks.transitions,...banks.polished]) {
    const wav=readFileSync('public/audio/cues/'+key+'.wav')
    const size=wav.indexOf('data')+4
    expect(wav.readUInt32LE(size)).toBe(index.cues[key].frames*4)
    expect(wav.readInt32LE(wav.length-4)).toBe(0)
    if(key.startsWith('trn_')) {
      expect(ms(key)).toBeGreaterThan(200)
      expect(ms(key)).toBeLessThan(260)
    }
  }
})

it('packs the active 48 kHz stereo cues into sfx.wav without changing the hero take',()=>{
  const root='public/audio/'
  const index=JSON.parse(readFileSync(root+'sfx-manifest.json','utf8'))
  expect(index.file).toBe('sfx.wav')
  const pack=readFileSync(root+index.file)
  const digest=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
  expect(digest(pack)).toBe(index.sha256)
  const start=pack.indexOf('data')+8
  let frame=0
  for(const name of new Set(Object.values(banks).flat())) {
    const wav=readFileSync(root+'cues/'+name+'.wav')
    const data=wav.subarray(wav.indexOf('data')+8)
    expect(index.cues[name]).toEqual({startFrame:frame,frames:data.length/4})
    expect(pack.subarray(start+frame*4,start+frame*4+data.length).equals(data),name).toBe(true)
    frame+=data.length/4
    if(name==='hit_ch07_mine_boom')
      expect(digest(wav)).toBe('0754dac5e5aca17411a08a1af792505627bae93014ed556c5990f82571ff4e9f')
  }
  expect(start+frame*4).toBe(pack.length)
})

it('plays a directional trigger, a second B blast even after a Miss, and the hero voice only on C',()=>{
  const [single,pair,hero]=practiceSteps.ch07
  expect(demonstration(single.chart).map(e=>e.sound)).toEqual([
    'hit_ch07_left','hit_ch07_right','hit_ch07_left','hit_ch07_right'
  ])
  const reactions=new Reactions(pair.chart)
  for(const {row} of demonstration(pair.chart)) {
    const second=row.index%2!==0
    const {sound}=reactions.respond(second?row:{...row,grade:'Miss',deltaMs:null},row.sec)
    expect(sound).toBe(second?'hit_ch07_mine_plant':'hit_ch07_miss')
  }
  expect(demonstration(hero.chart).every(e=>e.sound==='hit_ch07_mine_boom')).toBe(true)
})
