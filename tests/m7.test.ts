import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { channelFeeds } from '../src/engine/ChannelChat'
import lines from '../src/engine/broadcastLines.json'
import { displayOrder, encoreTitle, sceneTitles, type Chapter } from '../src/engine/ChartLinter'
import { practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { Reactions } from '../src/stages/Reactions'
import { timingSlots } from '../src/stages/TimingGuide'
import { farewell } from '../src/stages/final_patterns.json'

function guide(id:Chapter,step:number,beat:number,demo:boolean) {
  const practice=new PracticeController(practiceSteps[id])
  practice.index=step
  practice.mode=demo?'listen':'try'
  const {chart}=practice.step
  return timingSlots({chart,practice,beat,sec:beat*60/chart.tempo[0].bpm,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity,combo:0,reactions:new Reactions(chart)})
}

it('keeps the complete answer in place across beat five, including offset walk and packing calls',()=>{
  const runs:[Chapter,number,number,number][]=[
    ['ch02',1,0,8],['ch06',0,4,8],['ch06',1,4,8],['ch06',2,4,8],['ch07',2,8,8],
    ['ch05',1,0,8],['ch03',2,8,8],['sebae',1,0,8],['sebae',2,8,8],
    ['bongpang',1,8,8],['bongpang',2,0,5],['bongpang',2,5,5],['bongpang',2,10,5],
    ['ch11',0,0,8],['ch11',2,8,8],['signoff',2,4,8]
  ]
  for(const [id,step,base,length] of runs) for(const demo of [true,false]) {
    for(const t of [0,3.99,4,4.3,length-.1]) {
      const slots=guide(id,step,base+t,demo)
      expect(slots.map(s=>s.count).join(''),id+step).toBe('①②③④⑤⑥⑦⑧')
      expect(slots[0].beat).toBe(base)
    }
  }
  expect(guide('ch02',1,4,true).map(s=>s.label)).toEqual(['♪','♪','♪','쉿!','A','A','A','·'])
})

it('uses four counts for independent calls regardless of lane and for the syncopated spell',()=>{
  const short:[Chapter,number][]=[['ch01',0],['ch02',0],['ch02',2],['ch04',1],['ch07',1],
    ['ch05',2],['ch03',0],['bongpang',0],['ch10',1],['ch11',1],['signoff',0]]
  for(const [id,step] of short) for(let beat=0;beat<practiceSteps[id][step].chart.length;beat+=4) {
    const slots=guide(id,step,beat,true)
    expect(slots.filter(s=>s.count!=='&').map(s=>s.count).join('')).toBe('①②③④')
    expect(slots[0].beat).toBe(beat)
  }
})

it.each(displayOrder)('%s keeps every ring and demo flash through all page transitions',id=>{
  for(const [step,{chart}] of practiceSteps[id].entries()) {
    for(let beat=0;beat<chart.length;beat+=.125) {
      const slots=guide(id,step,beat,true)
      const integers=slots.filter(s=>s.count!=='&')
      expect([4,8]).toContain(integers.length)
      expect(new Set(integers.map(s=>s.count)).size).toBe(integers.length)
      for(const n of chart.notes) {
        const dt=n.beat-beat
        if(n.kind!=='tap' || dt>2 || dt<=-.36) continue
        const slot=slots.find(s=>s.beat===n.beat)
        if(dt>0) expect(slot?.approach).toBeCloseTo(dt/2)
        else expect(slot?.pressed).toBe(true)
      }
    }
  }
})

it('reserves formal address for the newcomer act and uses the same farewell throughout',()=>{
  expect(lines.ch05.join(' ')).toContain('라코코님')
  for(const pool of [lines,lines.final,channelFeeds]) for(const [id,feed] of Object.entries(pool)) {
    if(id!=='ch05' && id!=='final') expect(JSON.stringify(feed)).not.toContain('코코님')
    expect(JSON.stringify(feed)).not.toMatch(/라바|:raba:|풀밴드 회귀/)
  }
  for(const name of ['QuizBell','NewYear','Signoff','FinaleStage','Session','RemixStage'])
    expect(readFileSync('src/stages/'+name+'.ts','utf8')).not.toMatch(/코코님|라바|풀밴드 회귀/)
  expect(channelFeeds.ch10.hype[0]).toContain('코코야')
  expect(sceneTitles.fever).toBe('올스타 피날레!')
  expect(channelFeeds.fever.title).toContain(sceneTitles.fever)
  expect(channelFeeds.encore.title).toBe(encoreTitle)
  expect(encoreTitle).toContain(farewell)
  expect(lines.encore).toContain('내 아내임ㅋㅋ')
})
