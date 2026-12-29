import { describe, expect, it } from 'vitest'
import {
  cameoTitles, channelCode, chapterAt, displayOrder, firstSet, isRemix, isTwoButton, lintChart,
  lintOnboarding, lintSetRemix, sceneTitles, secondSet, setFever, type Chart
} from '../src/engine/ChartLinter'
import { samplesFor } from '../src/engine/AudioMixer'
import { cycleEvents, cycleGrid } from '../src/engine/CycleGrid'
import { Judgement, scoring } from '../src/engine/Judgement'
import { SAVE_KEY, SaveStore } from '../src/engine/SaveStore'
import { ChannelChat } from '../src/engine/ChannelChat'
import { TempoMap } from '../src/engine/TempoMap'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { charts } from '../src/stages/Session'
import { Reactions, phraseAt } from '../src/stages/Reactions'
import { remix2 } from '../src/stages/remix2_set'
import { forecast } from '../src/stages/Fortune'
import { bowStatus } from '../src/stages/NewYear'
import type { Frame } from '../src/stages/StageRenderer'

const solos=['ch05','ch03','sebae'] as const
const tracks=[...solos,'remix-2'] as const

it('keeps internal IDs stable while routing the real eighth channel in FINAL',()=>{
  expect(secondSet).toEqual(['ch07','ch05','ch03','sebae'])
  expect(displayOrder).toEqual([...firstSet,...secondSet,'bongpang','ch10','ch11','signoff'])
  expect(secondSet.map(channelCode)).toEqual(['CH.05','CH.06','CH.07','CH.08'])
  expect(channelCode('ch08')).toBe('CAMEO')
  expect(cameoTitles.ch08).toBe('함마야, 너는 몇 명이니?')
  expect(sceneTitles.ch08).toBe(cameoTitles.ch08)
  expect(sceneTitles.sebae).toBe('세배는 한 번만!')
  expect(chapterAt(charts['final-remix'],224)).toBe('sebae')
  expect(charts['final-remix'].chapterOrder).not.toContain('ch08')
  expect(([...displayOrder,'ch08','remix-1','remix-2','final-remix'] as const).filter(isTwoButton))
    .toEqual(['ch04','ch07','ch05','ch03','ch10','signoff','remix-1','remix-2','final-remix'])
  expect(tracks.map(isRemix)).toEqual([false,false,false,true])
  for(const id of solos) {
    const chat=new ChannelChat(id)
    expect(chat.divider).toBe(channelCode(id)+' '+sceneTitles[id])
    expect(new Set(Array.from({length:5},()=>chat.next())).size).toBe(5)
    expect([...chat.lines.hype,...chat.lines.clear].join(' ')).not.toMatch(/기특|:giteuk:/)
  }
})

describe.each(solos)('%s tap lessons',id=>{
  const chart=charts[id], steps=practiceSteps[id]
  it('plays the exact 24-bar grid and teaches each distinct phrase including both lanes',()=>{
    expect(lintChart(chart)).toEqual([])
    expect(chart.tempo).toEqual([{beat:0,bpm:150}])
    expect(chart.length).toBe(96)
    expect(new TempoMap(chart.tempo).beatToSample(chart.length,48000)).toBe(96*48000*60/150)
    expect(chart.notes.every(n=>n.kind==='tap')).toBe(true)
    expect(steps.map(s=>s.chart.phrases[0].pattern)).toEqual(['A','B','C'])
    expect(lintOnboarding(steps,chart)).toEqual([])
    expect(lintOnboarding(steps.slice(0,2),chart)).toContain('Missing practice: C')
    const controller=new PracticeController(steps)
    for(const {chart:trial} of steps) {
      expect(trial.length).toBe(16)
      expect(controller.demo).toBe(true)
      expect(controller.step.chart).toBe(trial)
      const perfect=demonstration(trial).map(x=>x.row)
      expect(controller.finish(perfect)).toBe('listen')
      controller.assist(true)
      expect(controller.mode).toBe('assist')
      controller.assist(false)
      expect(controller.finish([])).toBe('listen')
      expect(controller.finish([])).toBe('retry')
      expect(controller.finish(perfect)).toBe(trial===steps.at(-1)!.chart?'graduate':'step')
      const pattern=trial.phrases[0].pattern
      for(const p of chart.phrases.filter(p=>p.pattern===pattern)) {
        const events=cycleEvents(id,pattern,p.beat)
        const within=({beat}:{beat:number})=>beat>=p.beat && beat<p.beat+16
        expect(chart.notes.filter(within)).toEqual(events.notes)
        expect(chart.cues.filter(within)).toEqual(events.cues)
      }
    }
    expect(lintChart({...chart,notes:chart.notes.slice(1)})).toContain('Invalid tap/rest timing or lane at 0')
  })
})

it('anchors the CLOVA calls, sunshine recoils and insider counters on the requested beats',()=>{
  const [a,b,c]=practiceSteps.ch05.map(s=>s.chart)
  const keys=(chart:Chart)=>chart.notes.map(n=>[n.beat,n.lane])
  expect(keys(a)).toEqual([3,7,11,15].map(b=>[b,'left']))
  expect(keys(b)).toEqual([3,4,11,12].map(b=>[b,'left']))
  expect(keys(c)).toEqual([[3,'left'],[7,'right'],[11,'left'],[15,'right']])
  expect(c.cues.map(q=>[q.beat,q.name])).toEqual([[0,'cue_ch05_dono_1'],[4,'cue_ch05_slip_1'],
    [8,'cue_ch05_dono_2_v2'],[12,'cue_ch05_slip_2']])
  expect(demonstration(b).map(d=>d.sound)).toEqual([1,2,1,2].map(i=>'hit_ch05_cringe_'+i))
  const r=new Reactions(c)
  const [nod,crack]=demonstration(c)
  r.respond(nod.row,nod.row.sec)
  expect(r.pressure).toBeGreaterThan(0)
  expect(r.respond(crack.row,crack.row.sec).sound).toBe('hit_ch05_crack')
  expect(r.pressure).toBe(0)
  expect(practiceSteps.ch05[2].hint).toContain('뿌뿌')
  for(const chat of [new ChannelChat('ch05'),new ChannelChat('fever',true)]) {
    expect(chat.lines.play).toContain('초면에 뿌뿌를 어떻게 아세요 ㅋㅋㅋ')
    expect(JSON.stringify(chat.lines)).not.toMatch(/오닉스|:onyx:/)
  }
  expect(new ChannelChat('ch02').lines.play).toContain('오닉스으으 :onyx:')
})

it('saves the blue cheer for clean Eastern phrases and gives boarding priority on the climb',()=>{
  const cue='react_ch03_blue'
  function run(chart:Chart,missAt?:number) {
    const r=new Reactions(chart), cheers:number[]=[]
    for(const {row} of demonstration(chart)) {
      const beat=chart.notes[row.index].beat
      const {sound,clear}=r.respond(beat===missAt?{...row,grade:'Miss'}:row,row.sec)
      if(row.lane==='right' && beat!==missAt && chapterAt(chart,beat)==='ch03')
        expect(sound).toBe('hit_ch03_blue')
      if(clear===cue) cheers.push(beat)
    }
    return cheers
  }
  expect(samplesFor('ch03')).toContain(cue)
  expect(samplesFor('remix-2')).toContain(cue)
  expect(samplesFor('final-remix')).toContain(cue)
  expect(run(charts.ch03)).toEqual([14,30,46,62])
  expect(run(charts.ch03,6)).toEqual([30,46,62])
  expect(run(remix2)).toEqual([46])
  expect(run(remix2,91)).toEqual([46])
  expect(run(charts['final-remix'])).toEqual([206])
  const west=practiceSteps.ch03[0].chart
  expect(run({...west,notes:west.notes.filter(n=>n.lane==='left')})).toEqual([])
})

function frame(chart:Chart,beat:number,reactions=new Reactions(chart)):Frame {
  return {chart,beat,reactions,sec:beat*60/chart.tempo[0].bpm,combo:reactions.streak,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity}
}
it('covers all ranks and requires both correct train taps to leave the Eastern league',()=>{
  const chart=charts.ch03
  const data=chart.cues.map(c=>forecast(frame(chart,c.beat),phraseAt(chart,c.beat)))
  expect(new Set(data.map(d=>d.rank)).size).toBe(12)
  expect(new Set(data.slice(8).map(d=>d.id)).size).toBe(12)
  expect(data[0].progress).toBe(0)
  const trial=practiceSteps.ch03[2].chart
  expect(trial.notes.slice(-2)).toEqual([11,12].map(beat=>({beat,kind:'tap',lane:'left'})))
  for(const failed of [11,12,null]) {
    const r=new Reactions(trial)
    for(const {row} of demonstration(trial))
      r.respond(trial.notes[row.index].beat===failed?{...row,grade:'Miss'}:row,row.sec)
    expect(forecast(frame(trial,13,r),trial.phrases[0])).toMatchObject({rank:failed?7:6,boarded:!failed})
  }
})

it('credits recipients once on downstrokes, crosses 108 in the rush and exhausts stamina',()=>{
  const [a,b]=practiceSteps.sebae.map(s=>s.chart)
  expect(a.notes.map(n=>n.beat)).toEqual([2,3,10,11])
  expect(b.notes.map(n=>n.beat)).toEqual([4,5,6,12,13,14])
  expect([0,1,2].map(t=>bowStatus(frame(b,t),b.phrases[0]).wave)).toEqual([5,18,42])
  const r=new Reactions(charts.sebae), values=[]
  for(const {row} of demonstration(r.chart)) {
    r.respond(row,row.sec)
    values.push(r.bows)
  }
  expect(values.slice(0,4)).toEqual([1,1,2,2])
  expect(values).toContain(108)
  expect(r.bows).toBe(120)
  expect(bowStatus(frame(r.chart,96,r),r.chart.phrases.at(-1)!).stamina).toBe(0)
})

it('enforces both set boundaries, cue registration and exact response ownership at every cut',()=>{
  expect(lintSetRemix('remix-2',secondSet)).toEqual([])
  expect(lintSetRemix('remix-2',firstSet)).not.toEqual([])
  expect(lintSetRemix('remix-1',secondSet)).not.toEqual([])
  expect(lintChart(remix2)).toEqual([])
  expect(remix2.chapterOrder).toEqual([...secondSet,...secondSet,'ch05'])
  expect(remix2.cuts).toEqual([16,32,48,64,72,80,96,112])
  expect(remix2.length).toBe(128)
  expect(new TempoMap(remix2.tempo).beatToSample(128,48000)).toBe(2457600)
  for(const cut of remix2.cuts) {
    expect(remix2.notes.every(n=>Math.abs(cut-n.beat)>=2)).toBe(true)
    expect(remix2.cues.some(c=>c.beat===cut)).toBe(true)
  }
  for(const id of ['remix-1','remix-2'] as const) {
    expect(setFever(charts[id],111.99)).toBe(false)
    expect(setFever(charts[id],112)).toBe(true)
    expect(setFever(charts[id],128)).toBe(false)
  }
  expect(chapterAt(remix2,120)).toBe('ch05')
  expect(lintSetRemix({...remix2,chapterOrder:['ch08',...remix2.chapterOrder!.slice(1)]},[...secondSet,'ch08']))
    .toContain('Chapter outside remix set')
  for(const name of ['cue_ch01_tick_1','cue_ch05_meal','cue_ch07_fake','cue_cameo_snap'] as const)
    expect(lintChart({...remix2,cues:[{beat:0,name},...remix2.cues]})).toContain('Cue outside remix chapter')
  for(const s of samplesFor('remix-2')) expect(secondSet.some(ch=>s.includes('_'+ch+'_'))).toBe(true)
  expect(cycleGrid('remix-2')).toBeUndefined()
})

it.each(tracks)('%s owns its audio and is playable with Gaussian human jitter',track=>{
  const chart=charts[track],bank=samplesFor(track)
  for(const cue of chart.cues) expect(bank).toContain(cue.name)
  const r=new Reactions(chart)
  for(const {row,sound} of demonstration(chart)) {
    expect(bank).toContain(sound)
    expect(bank).toContain(r.respond({...row,grade:'Miss'},row.sec).sound)
    if(row.lane) expect(bank).toContain(r.respond({...row,grade:'Miss',wrongLane:true},row.sec).sound)
  }
  let seed=493,normal=0,hard=0
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)+.5)/4294967296
  for(let run=0;run<100;run++) {
    const errors=chart.notes.map(()=>.035*Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand()))
    for(const level of ['normal','hard'] as const) {
      const j=new Judgement(chart,level)
      chart.notes.forEach((n,i)=>j.input(j.times[i]+errors[i],true,n.lane))
      j.advance(Infinity)
      if(j.score().accuracy>=scoring[level].clear) level==='normal'?normal++:hard++
    }
  }
  expect(normal).toBeGreaterThanOrEqual(95)
  expect(hard).toBeLessThan(normal-20)
})

it('migrates both generations of saves, ignoring retired preferences and preserving independent remix gates',()=>{
  const old={ch07:{cleared:true,plays:3,bestRank:'A'},ch04:{cleared:true,plays:2}}
  for(const byDifficulty of [undefined,{normal:old,hard:{ch07:{plays:1,bestRank:'C'}}}]) {
    const map=new Map([[SAVE_KEY,JSON.stringify({stages:old,byDifficulty,ch05MaskEnabled:false,accidentFreeDays:8})]])
    const port={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)}}
    const store=new SaveStore(port)
    expect(store.remix2Unlocked).toBe(false)
    expect(store.state).not.toHaveProperty('ch05MaskEnabled')
    expect(store.state.byDifficulty.normal.ch07.plays).toBe(3)
    expect(store.state.byDifficulty.hard.ch07.plays).toBe(byDifficulty?1:0)
    for(const records of [store.state.stages,...Object.values(store.state.byDifficulty)]) {
      for(const id of tracks) expect(records[id]).toEqual({cleared:false,plays:0,bestRank:null,bestAccuracy:0,bestStreak:0})
    }
    expect(store.secondSetClears).toBe(1)
    store.record('ch05',{accuracy:90,best:14},'hard')
    store.record('ch03',{accuracy:80,best:15})
    store.record('sebae',{accuracy:74.99,best:10})
    expect(store.remix2Unlocked).toBe(false)
    store.record('sebae',{accuracy:85,best:18},'hard')
    const loaded=new SaveStore(port)
    expect(loaded.secondSetClears).toBe(4)
    expect(loaded.remix2Unlocked).toBe(true)
    expect(loaded.remixUnlocked).toBe(false)
    expect(loaded.state.byDifficulty.normal.sebae.cleared).toBe(false)
    expect(loaded.state.byDifficulty.hard.sebae.cleared).toBe(true)
  }
})
