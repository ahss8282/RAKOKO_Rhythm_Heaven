import { expect, it, vi } from 'vitest'
import { firstSet, channelCode, displayOrder, lintSetRemix, lintChart } from '../src/engine/ChartLinter'
import { Judgement, difficultyFor, scoring } from '../src/engine/Judgement'
import { SaveStore, SAVE_KEY } from '../src/engine/SaveStore'
import { samplesFor } from '../src/engine/AudioMixer'
import { remix1 } from '../src/stages/remix1'
import { Reactions } from '../src/stages/Reactions'
import { demonstration } from '../src/stages/PracticeController'
import { ChannelChat, channelFeeds, emotes } from '../src/engine/ChannelChat'
import messages from '../src/engine/broadcastLines.json'
import { resultView } from '../src/ui/ResultView'

it('owns only the four Part 1 channels through the relay and reprise',()=>{
  expect(displayOrder.map(channelCode)).toEqual(Array.from({length:12},(_,i)=>'CH.'+String(i+1).padStart(2,'0')))
  expect(lintSetRemix('remix-1',firstSet)).toEqual([])
  expect(lintChart(remix1)).toEqual([])
  expect(remix1.length).toBe(128)
  expect(remix1.tempo).toEqual([{beat:0,bpm:150}])
  expect(remix1.chapterOrder).toEqual([...firstSet,...firstSet,'ch01'])
  expect(lintSetRemix('remix-1',['ch01','ch02','ch04'])).not.toEqual([])
  expect(lintChart({...remix1,chapterOrder:['ch07',...remix1.chapterOrder!.slice(1)]})).toContain('Chapter outside remix set')
  expect(lintChart({...remix1,cues:[{beat:0,name:'cue_ch07_left'},...remix1.cues]})).toContain('Cue outside remix chapter')
  expect(remix1.notes.every(n=>n.kind==='tap'||n.kind==='rest')).toBe(true)
  const bank=samplesFor('remix-1')
  const r=new Reactions(remix1)
  expect(bank.every(name=>firstSet.some(id=>name.includes(id)))).toBe(true)
  for(const {name} of remix1.cues) expect(bank).toContain(name)
  for(const {row} of demonstration(remix1)) expect(bank).toContain(r.respond(row,row.sec).sound)
})

it('discriminates two levels over 100 matched runs of Gaussian jitter at σ=35ms',()=>{
  let seed=350035
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)+.5)/4294967296
  const stats={normal:{passes:0,mean:0},hard:{passes:0,mean:0}}
  for(let i=0;i<100;i++) {
    const jitter=remix1.notes.map(()=>.035*Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random()))
    for(const d of ['normal','hard'] as const) {
      const j=new Judgement(remix1,d)
      remix1.notes.forEach((n,k)=>{if(n.kind==='tap') j.input(j.times[k]+jitter[k],true,n.lane)})
      j.advance(Infinity)
      const {accuracy}=j.score()
      if(accuracy>=scoring[d].clear) stats[d].passes++
      stats[d].mean+=accuracy/100
    }
  }
  console.table(stats)
  expect(stats.normal.passes).toBeGreaterThanOrEqual(95)
  expect(stats.hard.passes).toBeLessThan(stats.normal.passes-20)
  expect(stats.normal.mean-stats.hard.mean).toBeGreaterThanOrEqual(12)
})

it('credits exactly 65% or 50% per Good at full precision',()=>{
  for(const d of ['normal','hard'] as const) {
    const j=new Judgement(remix1,d)
    for(const [i,n] of remix1.notes.entries())
      if(n.kind==='tap') j.input(j.times[i]+(d==='normal'?.1:.04),true,n.lane)
    j.advance(Infinity)
    expect(j.score()).toMatchObject({accuracy:d==='normal'?65:50,miss:0,perfect:0})
  }
})

it('migrates aggregate scores once and gates the first set across both levels',()=>{
  const items=new Map([[SAVE_KEY,JSON.stringify({stages:{ch01:{cleared:true,plays:2,bestRank:'S',bestAccuracy:99}}})]])
  const store={getItem:(k:string)=>items.get(k)??null,setItem:(k:string,v:string)=>{items.set(k,v)}}
  const save=new SaveStore(store)
  expect(save.remixUnlocked).toBe(true)
  save.setUnlockAll(false)
  expect(save.remixUnlocked).toBe(false)
  expect(save.record('ch01',{accuracy:84.99,best:3},'hard').clear).toBe(false)
  for(const id of firstSet.slice(1)) expect(save.record(id,{accuracy:85,best:5},'hard').clear).toBe(true)
  const next=new SaveStore(store)
  expect(next.unlockAll).toBe(false)
  expect(next.remixUnlocked).toBe(true)
  expect(next.state.byDifficulty.normal.ch01).toMatchObject({cleared:true,bestAccuracy:99,plays:2})
  expect(next.state.byDifficulty.hard.ch01).toMatchObject({cleared:false,bestRank:'C',bestAccuracy:84.99})
  expect(next.state.stages.ch01.plays).toBe(3)
  expect(['broadcast','expert','veteran'].map(difficultyFor)).toEqual(['normal','hard','hard'])
})

it('has 186 distinct broadcast lines and only registered shortcodes',()=>{
  const {final,...shared}=messages
  const all=[...Object.values(shared),...Object.values(final)].flat()
  expect(new Set(all).size).toBe(186)
  expect(new Set(all).size).toBe(all.length)
  expect(emotes.length).toBe(10)
  for(const [,id] of all.join(' ').matchAll(/:([a-z]+):/g)) expect(emotes).toContain(id)
})

it.each(['normal','hard'] as const)('keeps the %s headline, percentage and result chat in sync at each cutoff',difficulty=>{
  const report={innerHTML:''}
  vi.stubGlobal('document',{getElementById:()=>report,querySelectorAll:()=>[]})
  const save=new SaveStore()
  const clear=scoring[difficulty].clear
  const judge=new Judgement(remix1,difficulty)
  const base=judge.score()
  const score=vi.spyOn(judge,'score')
  try {
    for(const [accuracy,title] of [
      [0,'방송사고! 잉쨔 후 다시 도전'],[49.99,'방송사고! 잉쨔 후 다시 도전'],
      [50,'어설프지만 기특한 키몽이'],[clear-.01,'어설프지만 기특한 키몽이'],
      [clear,'무사고 턱걸이 생존!'],[89.99,'무사고 턱걸이 생존!'],
      [90,'에이스 키몽이!'],[97.99,'에이스 키몽이!'],
      [98,'전설의 무사고 장인'],[100,'전설의 무사고 장인']
    ] as const) {
      score.mockReturnValue({...base,accuracy})
      const result=save.record('remix-1',judge.score(),difficulty)
      resultView(judge,result,vi.fn(),vi.fn())
      expect(report.innerHTML).toContain('<h2>'+title+'</h2>')
      expect(report.innerHTML).toContain('통과 기준 '+clear+'%')
      expect(report.innerHTML).toContain((Number.isInteger(accuracy)?accuracy.toFixed(1):accuracy)+'<b>%</b>')
      const feed=new ChannelChat('ch04')
      feed.finish(result.clear,true,accuracy)
      const lines=[]
      while(feed.bursting) lines.push(feed.next())
      expect(lines.filter(line=>line.includes('기특'))).toEqual(title.includes('기특')?messages.stumble:[])
      if(!result.clear) expect(lines[0]).toBe(messages.nearMiss[0])
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('keeps ironic praise in the launcher or a FINAL stumble, away from quiz and hub previews',()=>{
  for(const [id,lines] of Object.entries(channelFeeds)) {
    if(id==='launcher') continue
    for(const kind of ['play','hype','clear','retry'] as const)
      expect(lines[kind].join(' ')).not.toMatch(/기특|:giteuk:/)
  }
  const quiz=new ChannelChat('ch10',false,true)
  quiz.react('miss')
  expect(quiz.next()).not.toMatch(/메모장|딴겜|:giteuk:/)
  expect(new ChannelChat('launcher',false,true).next()).toMatch(/기특벨 딴겜/)
  quiz.finish(true,false,100)
  expect(quiz.next()).not.toMatch(/기특|:giteuk:/)
})
