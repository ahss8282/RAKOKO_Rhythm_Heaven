import { expect, it } from 'vitest'
import { samplesFor } from '../src/engine/AudioMixer'
import { ChannelChat } from '../src/engine/ChannelChat'
import { displayOrder, lintSetRemix, type Chart } from '../src/engine/ChartLinter'
import { zodiacCard } from '../src/engine/CycleGrid'
import { forecast } from '../src/stages/Fortune'
import { activeLane } from '../src/stages/KeyGuides'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { quizCard } from '../src/stages/QuizBell'
import { phraseAt, Reactions } from '../src/stages/Reactions'
import { charts } from '../src/stages/Session'
import { petitionState, petitionZones } from '../src/stages/Signoff'
import type { Frame } from '../src/stages/StageRenderer'
import { timingSlots } from '../src/stages/TimingGuide'

function frame(chart:Chart,beat:number,practice?:PracticeController):Frame {
  return {chart,practice,beat,sec:beat*60/chart.tempo[0].bpm,reactions:new Reactions(chart),beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity,combo:0}
}

function play(f:Frame,beat:number,miss=false) {
  const {row}=demonstration(f.chart).find(d=>f.chart.notes[d.row.index].beat===beat)!
  return f.reactions.respond(miss?{...row,grade:'Miss'}:row,row.sec)
}

it.each(displayOrder)('%s derives demo and player timing from every lesson and never draws it in main',id=>{
  const p=new PracticeController(practiceSteps[id])
  for(const [index,{chart}] of p.steps.entries()) {
    p.index=index
    for(const n of chart.notes) {
      expect(['tap','rest']).toContain(n.kind)
      const at=(beat:number)=>timingSlots(frame(chart,beat,p)).find(s=>s.beat===n.beat)
      if(n.kind==='rest') {
        expect(at(n.beat)).toMatchObject({label:'쉿!',flash:false,pressed:false})
        continue
      }
      p.mode='listen'
      expect(at(n.beat-2.01)?.approach).toBeUndefined()
      expect(at(n.beat-2)?.approach).toBe(1)
      expect(at(n.beat-1)?.approach).toBe(.5)
      expect(at(n.beat-.1)?.approach).toBeCloseTo(.05)
      expect(at(n.beat)).toMatchObject({flash:true,pressed:true,lane:n.lane??'any'})
      p.mode='try'
      expect(at(n.beat-1)?.approach).toBe(.5)
      expect(at(n.beat)).toMatchObject({flash:true,pressed:false})
      const f=frame(chart,n.beat+.06,p)
      play(f,n.beat)
      expect(timingSlots(f).find(s=>s.beat===n.beat)?.pressed).toBe(true)
      f.beatsLeft=4
      expect(timingSlots(f)).toEqual([])
    }
  }
  const main=charts[id]
  for(const n of main.notes) {
    expect(timingSlots(frame(main,n.beat))).toEqual([])
    if(n.kind!=='tap') continue
    for(const lead of [.25,.5,1.5,2.5]) {
      const beat=n.beat-lead
      if(main.notes.some(other=>other.beat!==n.beat && Math.abs(other.beat-beat)<=.25)) continue
      expect(activeLane(frame(main,beat))).toBeUndefined()
    }
    expect(activeLane(frame(main,n.beat-.1))).toBe(n.lane??'any')
  }
})

it('labels delayed eighths, empty beats, bar crossings and all five consecutive taps',()=>{
  const slots=(id:'ch02'|'sebae'|'ch05'|'ch10',index:number,beat:number)=>{
    const p=new PracticeController(practiceSteps[id])
    p.index=index
    return timingSlots(frame(p.step.chart,beat,p))
  }
  expect(slots('ch02',2,2).map(s=>s.label)).toEqual(['♪','·','♪','A','·','A'])
  expect(slots('ch02',2,2).at(-1)).toMatchObject({count:'&',beat:3.5,approach:.75})
  expect(slots('ch05',1,3)[4]).toMatchObject({count:'⑤',label:'←',approach:.5})
  for(const beat of [2,3,4,5,6])
    expect(slots('sebae',2,beat).filter(s=>s.lane).map(s=>s.beat)).toEqual([2,3,4,5,6])
  expect(slots('ch10',1,6).slice(2).map(s=>s.label)).toEqual(['X','O'])
  expect(slots('ch10',2,2).slice(2).map(s=>s.label)).toEqual(['설치','확인'])
})

it('shows the actual OX, XO, OO, XX lanes and keeps the second cap pending until judged',()=>{
  const main=charts.ch10, trial=practiceSteps.ch10[1].chart
  expect(main.notes).toHaveLength(34)
  for(const [chart,base] of [[main,32],[trial,0]] as const) {
    for(const [i,pair] of ['OX','XO','OO','XX'].entries()) {
      const t=base+i*4
      const f=frame(chart,t+2.4)
      const card=()=>quizCard(f,phraseAt(chart,t))
      expect(card().keys.map(k=>k.label).join('')).toBe(pair)
      expect(chart.cues.filter(c=>c.beat>=t && c.beat<t+4).map(c=>c.name.at(-1)).join('').toUpperCase()).toBe(pair)
      play(f,t+2)
      expect(card()).toMatchObject({complete:false,pending:1,keys:[{checked:true},{checked:false}]})
      play(f,t+3)
      expect(card().complete).toBe(true)
      const bad=frame(chart,t+3.2)
      play(bad,t+2,true)
      play(bad,t+3)
      expect(quizCard(bad,phraseAt(chart,t)).complete).toBe(false)
    }
  }
})

it('orders the launcher keycaps by lane in the main card and practice timing guide',()=>{
  const p=new PracticeController(practiceSteps.ch10)
  p.index=2
  expect(p.step.hint).toContain('A→D / D→A / A→D')
  const install={lane:'left',key:'A',label:'설치'}, confirm={lane:'right',key:'D',label:'확인'}
  for(const [i,pair] of [[install,confirm],[confirm,install],[install,confirm]].entries()) {
    const t=4*i
    for(const mode of ['listen','try','assist'] as const) {
      p.mode=mode
      const f=frame(p.step.chart,t+1,p)
      expect(timingSlots(f).filter(s=>s.lane)).toMatchObject(pair)
    }
    for(const [chart,base] of [[p.step.chart,0],[charts.ch10,48],[charts.ch10,64],[charts.ch10,80],
                               [charts['final-remix'],304]] as const) {
      const f=frame(chart,base+t+2.25)
      const card=()=>quizCard(f,phraseAt(chart,f.beat))
      expect(card().keys).toMatchObject(pair)
      expect(card().keys.map(k=>k.buttons)).toEqual(pair.map(k=>k.key==='A'?'A / ←':'D / J / →'))
      play(f,base+t+2)
      expect(card()).toMatchObject({pending:1,keys:[{...pair[0],checked:true},{...pair[1],checked:false}]})
    }
  }
})

it('keeps three signoff zones disjoint, swaps immediately and expires the stamp in 280 ms',()=>{
  const {center,discard,feedback}=petitionZones
  expect(feedback.x+feedback.w/2).toBeLessThan(center.x-center.w/2)
  expect(center.x+center.w/2).toBeLessThan(discard.x-discard.w/2)
  expect([center.y-center.h/2,center.y+center.h/2]).toEqual([282,584])
  const chart=charts.signoff, f=frame(chart,32)
  const at=(beat:number)=>{
    f.beat=beat
    f.sec=beat*f.beatSec
    return petitionState(f,phraseAt(chart,beat))
  }
  expect(at(32)).toMatchObject({title:'야근 신청서!',peek:true})
  expect(at(33).title).toBe('야근 신청서!')
  play(f,34)
  expect(at(34)).toMatchObject({title:'방종 취소 청원!',peek:false,stamp:{left:false,impact:1,fade:0}})
  expect(at(34.25).stamp?.impact).toBeCloseTo(0)
  expect(at(34.475).stamp?.fade).toBeCloseTo(.5)
  expect(at(34.71).stamp).toBeUndefined()
  play(f,35)
  expect(at(35.99).title).toBe('')
  expect(at(36).title).toBe('오늘도 고생했어요')
  expect(petitionState(frame(chart,36),phraseAt(chart,36)).title).toBe('오늘도 고생했어요')
  play(f,38)
  expect(at(38).stamp?.left).toBe(true)
})

it('shares the exact anti-wholesome donation calls and both affirmative hits in REMIX 2',()=>{
  const [a,b,c]=practiceSteps.ch05.map(s=>s.chart)
  expect(a.cues.map(c=>c.name)).toEqual(Array(2).fill(['cue_ch05_dono_1','cue_ch05_dono_2_v2']).flat())
  expect(b.cues).toEqual([0,8].map(beat=>({beat,name:'cue_ch05_meal'})))
  expect(c.cues.filter(c=>c.name.includes('slip')).map(c=>c.name)).toEqual(['cue_ch05_slip_1','cue_ch05_slip_2'])
  for(const id of ['ch05','remix-2'] as const) {
    const chart=charts[id], hits=demonstration(chart)
    for(const cue of chart.cues.filter(c=>c.name==='cue_ch05_meal')) {
      expect(hits.filter(h=>[3,4].includes(chart.notes[h.row.index].beat-cue.beat)).map(h=>h.sound))
        .toEqual(['hit_ch05_cringe_1','hit_ch05_cringe_2'])
    }
    expect(chart.cues.filter(c=>c.name==='cue_ch05_meal')).toHaveLength(id==='ch05'?4:2)
    expect(samplesFor(id).join(' ')).not.toMatch(/hit_ch05_shutter|cue_ch05_pose/)
  }
  expect(new ChannelChat('ch05').lines.play).toEqual(expect.arrayContaining([
    '라코코님 식사는 하셨나요?', '감기 조심하세요~', '으악 양지 빛이다 ㅋㅋ', '눈부셔서 못 버티네 ㅋㅋ'
  ]))
})

it('maps 13 cards to two calm calls and two train questions, playing the boarding take only on success',()=>{
  const {ch03}=charts
  const names=new Set(ch03.cues.map(c=>c.name))
  expect(names).toEqual(new Set(['cue_ch03_west_calm','cue_ch03_east_calm','cue_ch03_climb_dragon','cue_ch03_climb_tiger']))
  expect(new Set(ch03.cues.map(c=>c.zodiac+':'+zodiacCard(c).rank)).size).toBe(13)
  for(const cue of ch03.cues) {
    const {name,beat}=cue
    const card=zodiacCard(cue)
    expect(forecast(frame(ch03,beat),phraseAt(ch03,beat))).toMatchObject(card)
    const lane=card.clutch || card.rank<=6?'left':'right'
    if(!card.clutch) expect(name).toBe(lane==='left'?'cue_ch03_west_calm':'cue_ch03_east_calm')
    for(const delta of card.clutch?[3,4]:[2]) expect(ch03.notes.find(n=>n.beat===beat+delta)?.lane).toBe(lane)
    expect(samplesFor('remix-2')).toContain(name)
    expect(samplesFor('final-remix')).toContain(name)
  }
  for(const chart of [ch03,charts['remix-2'],charts['final-remix']]) {
    const calls=chart.cues.filter(q=>q.name.startsWith('cue_ch03_climb_'))
    expect(calls.map(q=>q.name)).toEqual(chart===ch03?['cue_ch03_climb_dragon','cue_ch03_climb_tiger']:['cue_ch03_climb_dragon'])
    for(const {beat} of calls) for(const miss of [0,3,4]) {
      const f=frame(chart,beat+4.1)
      expect(play(f,beat+3,miss===3).clear).toBeUndefined()
      const completion=play(f,beat+4,miss===4)
      expect(completion.clear).toBe(miss?undefined:'react_ch03_boarded')
      if(!miss) expect(completion.sound).toBe('hit_ch03_train')
    }
  }
  expect(samplesFor('ch03')).toContain('react_ch03_boarded')
  expect(samplesFor('remix-2')).toContain('react_ch03_boarded')
  expect(lintSetRemix(charts['remix-2'])).toEqual([])
  for(const [base,lesson] of [[32,0],[80,2]]) {
    const section=charts['remix-2'].cues.filter(c=>c.beat>=base && c.beat<base+16)
    expect(section.map(c=>({...c,beat:c.beat-base}))).toEqual(practiceSteps.ch03[lesson].chart.cues)
  }
})
