import { describe, expect, it } from 'vitest'
import { ch04, ch04Steps, sheetIndex, survey } from '../src/stages/ch04_ecology'
import { ch07, ch07Steps, defense } from '../src/stages/ch07_turret'
import { demonstration } from '../src/stages/PracticeController'
import { Reactions } from '../src/stages/Reactions'
import { surveyTally } from '../src/stages/FieldNote'
import { Judgement } from '../src/engine/Judgement'
import { ChannelChat, channelFeeds } from '../src/engine/ChannelChat'
import { rankFor } from '../src/engine/SaveStore'

describe('M2.7 response rows',()=>{
  it('teaches the three survey categories without changing the lesson grids',()=>{
    expect(ch04Steps.map(s=>s.title)).toEqual([
      '미자키몽(A/←) · 성인키몽(D/J/→)','익명 보호 2연타(D/J/→ ×2)','실전 시트 3종 분류'
    ])
    expect(ch04Steps.map(s=>s.chart.length)).toEqual([16,16,16])
    expect(ch04.length).toBe(96)
    expect(ch04.phrases.map(p=>p.pattern).join('')).toBe('AABBCC')
    expect(ch04.notes).toHaveLength(30)
    expect(survey[0]).toMatchObject({job:'10대 · 고등학생',detail:'리듬게임'})
    expect(survey[1]).toMatchObject({job:'20대 · 평범한 회사원',detail:'맛집탐방'})
    expect(survey[9]).toMatchObject({job:'비공개 · 공인이라 밝힐 수 없음',detail:'○○방송국'})
    expect(new Set(survey.map(row=>row.quip))).toEqual(new Set([
      '어?! 미자키몽 귀하다~','공부도 열심히 해!','성인키몽 출석!','오늘도 야근 화이팅!',
      '키몽이들 덕분에 정상인 같아요','익명성은 지켜드립니다~!!!'
    ]))
  })
  it('animates one vote per judged row, including misses, and resets with each lesson',()=>{
    for(const chart of [ch04,...ch04Steps.map(s=>s.chart)]) {
      const reactions=new Reactions(chart)
      const frame={chart,beat:0,sec:0,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity,combo:0,reactions}
      expect(surveyTally(frame).total).toBe(0)
      for(const {row} of demonstration(chart)) {
        const beat=chart.notes[row.index].beat, index=Math.floor(beat/4)
        const before=surveyTally(frame)
        reactions.respond(row.index===1?{...row,grade:'Miss'}:row,row.sec)
        frame.beat=beat
        frame.sec=row.sec
        const firstBar=chart.notes[row.index+1]?.beat===beat+1
        expect(surveyTally(frame).total).toBe(index+(firstBar?0:1))
        expect(surveyTally(frame).ratios).toEqual(before.ratios)
        frame.sec+=.2
        expect(surveyTally(frame).ratios.reduce((a,b)=>a+b,0)).toBeCloseTo(1)
      }
      if(chart===ch04) {
        const result=surveyTally(frame)
        expect(result.counts).toEqual({reward:10,imcha:8,yeongcha:6})
        expect(Math.round(result.ratios[1]*100)).toBe(33)
      }
    }
  })
  it('pairs the two calls, badge, taps and hit sound for all 24 entries',()=>{
    expect(survey).toHaveLength(24)
    expect(new Set(survey.map(s=>JSON.stringify(s))).size).toBe(24)
    expect(survey.map(s=>s.kind[0]).join('')).toBe('ririririryryryryiyriiyri')
    const demo=demonstration(ch04)
    survey.forEach(({kind,job,quip},i)=>{
      const b=4*i
      expect(job).toMatch({reward:/^10대 · /,imcha:/^(20|30)대 · /,yeongcha:/^비공개 · /}[kind])
      expect(quip==='익명성은 지켜드립니다~!!!').toBe(kind==='yeongcha')
      expect(ch04.cues.slice(2*i,2*i+2)).toEqual([b,b+1].map(beat=>({beat,name:'cue_ch04_'+kind})))
      const hits=demo.filter(({row})=>Math.floor(ch04.notes[row.index].beat/4)===i)
      expect(hits.map(({row})=>row.lane)).toEqual(kind==='reward'?['left']:kind==='imcha'?['right']:['right','right'])
      expect(hits.every(({sound})=>sound==='hit_ch04_'+kind)).toBe(true)
    })
    for(const {chart} of ch04Steps)
      for(let beat=0;beat<16;beat+=4)
        expect('cue_ch04_'+survey[sheetIndex(chart,beat)].kind).toBe(chart.cues[beat/2].name)
  })
})

describe('CH.05 last stand',()=>{
  it('reserves the hero line for the first message of a successful defense',()=>{
    for(const final of [false,true]) {
      const chat=new ChannelChat('ch07',false,final)
      const {play,hype,miss,retry}=chat.lines
      expect([...play,...hype,...miss,...retry].join(' ')).not.toContain('우리마을의 영웅이야')
      chat.finish(true)
      expect(chat.next()).toBe('우리마을의 영웅이야!!!')
    }
  })
  it('holds both turrets at full HP and detonates one buried mine per tap',()=>{
    const r=new Reactions(ch07)
    const start=defense(r)
    expect(start.hp).toEqual({left:100,right:100})
    expect(start.mines).toEqual({left:[10,10],right:[10,10]})
    expect(ch07Steps.map(s=>s.title)).toEqual(['본진 전소 · 마인 단발 요격',
      '저그 2단 돌격 · 더블 마인 방어','최후의 총공세 · 영웅 마인 연쇄 폭발'])
    expect(JSON.stringify([channelFeeds.ch07,ch07Steps])).not.toMatch(/수리|스패너|마인 설치|SCV/)
    for(const {row} of demonstration(ch07)) {
      const before=defense(r)
      const {sound}=r.respond(row,row.sec)
      const state=defense(r)
      expect(state.hp).toEqual(start.hp)
      const {lane,slot,chain,followUp}=state.waves[row.index]
      before.mines[lane][slot]--
      expect(state.mines).toEqual(before.mines)
      // The audio bank retains its original clip IDs, including the B echo.
      expect(sound).toBe('hit_ch07_'+(chain?'mine_boom':followUp?'mine_plant':lane))
      expect(state.victory).toBe(row.index===39)
      expect(state.portrait).toBe(row.index===39?'victory':'focus')
    }
    expect(defense(r).mines).toEqual({left:[0,0],right:[0,0]})
    for(const step of ch07Steps) {
      const practice=new Reactions(step.chart)
      for(const {row} of demonstration(step.chart)) practice.respond(row,row.sec)
      expect(defense(practice).final).toBeUndefined()
    }
  })
  it('warns on the targeted side for 400 ms even when the next double lands early',()=>{
    const r=new Reactions(ch07)
    const [{row:first},{row:second}]=demonstration(ch07).slice(8)
    r.whiff({sec:first.sec-.3,grade:'Whiff',lane:'left'},33.25,first.sec-.3)
    expect(defense(r,first.sec-.2).portrait).toBe('focus')
    r.respond({...first,lane:'right',grade:'Miss',wrongLane:true},first.sec)
    r.respond(second,first.sec+.31)
    expect(defense(r,first.sec+.39)).toMatchObject({portrait:'alert',warning:{lane:'left'},
      hp:{left:100,right:100}})
    expect(defense(r,first.sec+.41)).toMatchObject({portrait:'focus',warning:undefined})
  })
  it.each([0,10,11])('resolves a landed finisher with %i misses and all remaining taps Good',misses=>{
    const j=new Judgement(ch07,'normal'), r=new Reactions(ch07)
    for(const [i,n] of ch07.notes.entries())
      if(i>=misses) j.input(j.times[i]+.08,true,n.lane)
    j.advance(Infinity)
    for(const row of j.results) r.respond(row,row.sec)
    const result=defense(r,40)
    if(!misses) expect(j.score().accuracy).toBe(65)
    expect(rankFor(j.score().accuracy)).toBe('C')
    expect(result).toMatchObject({victory:false,lost:true,portrait:'alert'})
    expect(result.enemyHP).toBeGreaterThan(0)
  })
  it.each([0,5,10,11])('matches the result rank with %i early misses and a landed finisher',misses=>{
    const r=new Reactions(ch07)
    for(const {row} of demonstration(ch07)) r.respond(row.index<misses?{...row,grade:'Miss'}:row,row.sec)
    expect(defense(r).victory).toBe(misses<=10)
  })
  it.each([27,28])('uses hard Good credit and the 85% threshold on the turret finisher (%i perfect)',perfect=>{
    const j=new Judgement(ch07,'hard'),r=new Reactions(ch07,'hard')
    for(const [i,n] of ch07.notes.entries()) j.input(j.times[i]+(i<perfect?0:.045),true,n.lane)
    j.advance(Infinity)
    for(const row of j.results) r.respond(row,row.sec)
    expect(j.score().accuracy).toBe(perfect===28?85:83.75)
    expect(defense(r).victory).toBe(perfect===28)
  })
  it.each([0,29,30,39])('matches the broadcast clear threshold at %i perfect hits even if the last unit escapes',count=>{
    const j=new Judgement(ch07,'normal')
    const r=new Reactions(ch07)
    for(const [i,n] of ch07.notes.slice(0,count).entries()) j.input(j.times[i],true,n.lane)
    j.advance(Infinity)
    for(const row of j.results) r.respond(row,row.sec)
    expect(defense(r).victory).toBe(j.score().accuracy>=75)
  })
})
