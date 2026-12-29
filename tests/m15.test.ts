import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AtlasManager } from '../src/engine/AtlasManager'
import { pointerLane, StagePointer } from '../src/engine/StagePointer'
import { TempoMap } from '../src/engine/TempoMap'
import { AudioClock } from '../src/engine/AudioClock'
import { samplesFor } from '../src/engine/AudioMixer'
import { displayOrder, lintChart, type Chart } from '../src/engine/ChartLinter'
import { Judgement } from '../src/engine/Judgement'
import { ch02 } from '../src/stages/ch02_spell'
import { ch06, CUT } from '../src/stages/ch06_npose'
import { sections as finalSections } from '../src/stages/final_patterns.json'
import { transition } from '../src/stages/m1_transition'
import { chapterAt, guidePosition, Reactions } from '../src/stages/Reactions'
import { Session, charts } from '../src/stages/Session'
import { rankFor } from '../src/engine/SaveStore'
import type { Chapter } from '../src/engine/ChartLinter'
import type { Broadcast } from '../src/engine/ChannelChat'
import { StageRenderer, type Frame } from '../src/stages/StageRenderer'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'

afterEach(()=>vi.unstubAllGlobals())

// Drive the live session and both renderers. Only the clock, actual painting
// and playback are replaced. Capture every sprite and sound the player gets.
function bot(chart:Chart,delta:number|null) {
  let time=0, draw:()=>void, judge!:Judgement
  const changes:{chapter:Broadcast;time:number}[]=[]
  const sprites=new Set<string>(), sounds:string[]=[], scenes=new Set<string>()
  const noop=()=>{}
  const gradient=()=>({addColorStop:noop})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{
    get(obj,key){return Reflect.get(obj,key)??noop}
  })
  const canvas={getContext:()=>ctx,dataset:{}} as unknown as HTMLCanvasElement
  vi.stubGlobal('document',{createElement:()=>canvas,getElementById:()=>({})})
  vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{draw=fn})
  vi.stubGlobal('cancelAnimationFrame',noop)
  const renderer=new StageRenderer(canvas,{background:noop,hasExtendedPoses:true,
    draw:(_:unknown,key:string)=>sprites.add(key)} as unknown as AtlasManager)
  const clock={
    offsetMs:0,start:noop,stop:noop,outputAt:()=>time,inputAt:()=>time,startTime:0,
    ctx:{get currentTime(){return time}},
    mixer:{play:(name:string)=>sounds.push(name)},
  } as unknown as AudioClock
  const session=new Session(chart.track,'normal',clock,renderer,noop,j=>{judge=j},true,
    chapter=>changes.push({chapter,time}))
  const map=new TempoMap(chart.tempo)
  const events=delta===null?[]:chart.notes.flatMap(n=>{
    const sec=map.beatToSec(n.beat)+delta
    return n.kind==='rest'?[]:[{sec,down:true,lane:n.lane},{sec:sec+.025,down:false,lane:n.lane}]
  })
  let cue=0
  // Sample before the deadline, during jumps, and after every timeout.
  for(let i=0;i<=Math.ceil(map.beatToSec(chart.length)*30)+(chart.track==='ch07'?60:1);i++) {
    const sec=i/30
    while(events[0]?.sec<=sec) {
      const e=events.shift()!
      time=e.sec
      session.input(new Event('key'),e.down,e.lane)
    }
    time=sec
    while(chart.cues[cue] && map.beatToSec(chart.cues[cue].beat)<=sec) {
      const c=chart.cues[cue++]
      sounds.push(c.name)
    }
    draw!()
    scenes.add(canvas.dataset.scene!)
    expect(canvas.dataset.rail).toBe('false')
  }
  expect(Judgement.replay(JSON.parse(judge.exportLog())).results).toEqual(judge.results)
  return {sounds, sprites, scenes, score:judge.score(), legion:Number(canvas.dataset.legion),changes}
}

it('publishes the opening chapter once, then switches the sidebar on the exact studio cut',()=>{
  const {changes,score}=bot(transition,0)
  expect(changes).toEqual([{chapter:'ch02',time:0},{chapter:'ch06',time:6.4}])
  expect(score.best).toBe(42)
})

it('resolves each destination in a multi-cut chapter order, including returns',()=>{
  const chart:Chart={...transition,cuts:[16,32,48,64],chapterOrder:['ch01','ch04','ch02','ch07','ch01']}
  expect([-.1,15.99,16,32,47.99,48,64,79].map(beat=>chapterAt(chart,beat)))
    .toEqual(['ch01','ch01','ch04','ch02','ch02','ch07','ch01','ch01'])
  expect(lintChart({...transition,chapterOrder:['ch02']})).toContain('Invalid chapter order')
})

it('G1 keeps all 36 studio judgments and cues in the studio bank',()=>{
  const {sounds,score}=bot(ch06,0)
  expect(score.perfect).toBe(36)
  expect(sounds.filter(s=>/ch02|hit_kimong/.test(s))).toHaveLength(0)
  expect(sounds.every(s=>samplesFor('ch06').includes(s))).toBe(true)
  expect(sounds.filter(s=>s==='hit_ch06_complete')).toHaveLength(5)
  expect(sounds.filter(s=>s==='hit_ch06_npose')).toHaveLength(7)
  expect(sounds.filter(s=>s==='cue_ch06_once_more')).toHaveLength(2)
  expect(sounds.filter(s=>s.includes('curtain'))).toHaveLength(4)
  expect(samplesFor('ch02').some(s=>samplesFor('ch06').includes(s))).toBe(false)
})

describe.each([ch02,ch06])('G2 $track',chart=>{
  const shrine=chart===ch02
  it.each([['perfect',0],['early',-.095],['late',.095],['miss',null]] as const)(
    'renders and plays only the earned %s reaction',(tier,delta)=>{
      const {sounds,sprites,scenes,score,legion}=bot(chart,delta)
      const hits=new Set(sounds.filter(s=>s.startsWith('hit_')))
      const count=chart.notes.filter(n=>n.kind!=='rest').length
      if(delta===null) {
        expect(score.miss).toBe(count)
        expect(hits).toEqual(new Set(['hit_'+chart.track+'_miss']))
        expect(sounds.some(s=>s.startsWith('react_')||s.includes('hit_ch06_complete'))).toBe(false)
        expect(sprites.has('kimong/jump_rise') || sprites.has('kimong/hd-success')).toBe(false)
        expect(sprites.has('rakoko/success')).toBe(false)
        expect(legion).toBe(0)
        if(!shrine) {
          expect(sprites.has('kimong/glare')).toBe(true)
          expect(sprites.has('expr/idle_grin')).toBe(true)
          expect(sounds.filter(name=>name==='hit_ch06_miss')).toHaveLength(36)
        }
      } else {
        expect(delta===0?score.perfect:score.good).toBe(count)
        const names=shrine ? delta===0?['hit_ch02_perfect_1','hit_ch02_perfect_2']:['hit_ch02_good_'+tier]
          : ['hit_ch06_npose','hit_ch06_step_l','hit_ch06_step_r','hit_ch06_curtain_l','hit_ch06_curtain_r','hit_ch06_complete']
        expect(hits).toEqual(new Set(names))
        expect(sprites.has(delta===0 || !shrine?'kimong/hd-success':'kimong/barely')).toBe(true)
        if(shrine) expect(legion).toBe(10)
        else expect(scenes.has('curtain')).toBe(true)
      }
    })
  it('gives tactile feedback on empty beats without adding a verdict',()=>{
    const j=new Judgement(chart,'normal'), r=new Reactions(chart)
    const e=j.input(.15,true)
    if(e?.grade!=='Whiff') throw Error('Missing whiff')
    expect(r.whiff(e,.375,.15)).toBe(shrine?'hit_ch02_whiff':'hit_ch06_barely')
    expect(r.flinch?.at).toBe(.15)
    expect(j.results).toHaveLength(0)
    expect(j.score().miss).toBe(0)
  })
})

describe.each(['ch04','ch07'] as const)('M2.5 %s',track=>{
  const map=new TempoMap(charts[track].tempo)
  const loop=map.beatToSec(16), left=loop+map.beatToSec(2), right=loop+map.beatToSec(6)
  it.each([0,.012,.020])('B1 rejects both orders of opposite edges at %s s with one wrong sound',gap=>{
    for(const first of ['left','right'] as const) {
      const {session,run,frame,calls}=rehearsal(track)
      const event=new Event('keydown')
      run(left);session.input(event,true,first)
      run(left+gap);session.input(event,true,first==='left'?'right':'left')
      run(left+.05)
      expect(frame.reactions.last).toMatchObject({wrongLane:true,grade:'Miss',index:0})
      expect(calls.filter(c=>c.name.startsWith('hit_') && c.at>=loop).map(c=>c.name)).toEqual(['hit_'+track+'_wrong'])
      run(right);session.input(event,true,'right');run(right+.03)
      expect(frame.reactions.last).toMatchObject({grade:'Perfect',index:1})
      expect(frame.combo).toEqual(1)
    }
  })
  it('B1 keeps +25 ms opposite whiffs out of the combo and replay',()=>{
    const j=new Judgement(charts[track],'normal')
    for(const [i,n] of j.chart.notes.entries()) {
      j.input(j.times[i],true,n.lane)
      expect(j.input(j.times[i]+.025,true,n.lane==='left'?'right':'left')?.grade).toBe('Whiff')
    }
    expect(j.score()).toMatchObject({combo:j.chart.notes.length,miss:0})
    expect(Judgement.replay(JSON.parse(j.exportLog())).exportLog()).toBe(j.exportLog())
  })
  it('B2 Space only pulses the guides and never consumes a target',()=>{
    const {session,run,frame}=rehearsal(track)
    run(left)
    expect(session.twoButton).toBe(true)
    session.spaceHint()
    expect(frame.spaceAt).toBeCloseTo(map.beatToSec(2))
    expect(frame.reactions.events.size).toBe(0)
    session.input(new Event('keydown'),true,'left')
    run(left+.04)
    expect(frame.combo).toBe(1)
  })
  it('B3 B5 clears all jittered steps with H retaining the final success',()=>{
    const {run,session,frame,clock}=rehearsal(track)
    for(const [i,{chart}] of practiceSteps[track].entries()) {
      const start=(1+2*i)*loop
      for(const [j,n] of chart.notes.entries()) {
        const at=start+map.beatToSec(n.beat)+(j%2?-.07:.03)
        run(at);session.input(new Event('keydown'),true,n.lane)
        run(at+.035)
        expect(frame.reactions.last).toMatchObject({lane:n.lane,grade:'Perfect'})
      }
      expect(frame.clears).toBe(1)
      session.assist('key',true)
      run(start+loop+.01)
      session.assist('key',false)
      if(i<2) {
        expect(frame.practice?.mode).toBe('assist')
        run(start+loop+map.beatToSec(practiceSteps[track][i+1].chart.notes[0].beat)+.05)
        expect(frame.reactions.last?.lane).toBe(practiceSteps[track][i+1].chart.notes[0].lane)
      }
    }
    expect(clock.mainAt).toBeCloseTo(map.beatToSec(104))
  })
  it('B4 holds touch 1 while 2 taps right without assist',()=>{
    const {session,run,frame}=rehearsal(track)
    const assist=vi.fn()
    const input=new StagePointer(e=>session.input(e,true,pointerLane(e.clientX,390)),assist)
    for(const [id,x] of [[1,10],[2,320]]) {
      run(id===1?left:right)
      input.update({pointerId:id,clientX:x,isPrimary:id===1,type:'pointerdown',buttons:1,pointerType:'touch'} as PointerEvent)
    }
    run(right+.05)
    expect(frame.combo).toBe(2)
    expect(frame.reactions.last?.lane).toBe('right')
    input.reset()
    expect(assist).not.toHaveBeenCalled()
  })
})

it('G2 drops a silent peek, splats a late tap, glares for .65 s and loses three singers after a streak',()=>{
  const j=new Judgement(ch02,'normal'),r=new Reactions(ch02)
  for(const sec of j.times.slice(0,10)) { j.input(sec,true);j.input(sec+.02,false) }
  const sec=j.times[10]
  j.advance(sec+.146)
  const clears=j.results.map(row=>r.respond(row,row.sec).clear).filter(Boolean)
  expect(clears).toHaveLength(5)
  expect(r.legionCount).toBe(7)
  expect(r.runners?.count).toBe(3)
  const p=ch02.phrases[5]
  expect(r.summon(p,0,22.3)?.state).toBe('smoke')
  const late=j.input(sec+.15,true)
  if(late?.grade!=='Whiff') throw Error('expected late tap')
  r.whiff(late,22.375,late.sec)
  expect(r.summon(p,0,22.4)?.state).toBe('splat')
  expect(r.choir(late.sec+.649)).toBe('glare')
  expect(r.choir(late.sec+.651)).toBe('idle')
  expect(j.score().miss).toBe(1)
})

it('G2 a rest fault blocks the entire onyx clear even after three successful taps',()=>{
  const j=new Judgement(ch02,'normal'),r=new Reactions(ch02)
  for(const t of [14,14.4,14.8,15.2]) {j.input(t,true); j.input(t+.03,false)}
  expect(j.results.slice(-4).map(x=>x.grade)).toEqual(['Miss','Perfect','Perfect','Perfect'])
  expect(j.results.map(row=>r.respond(row,row.sec)).some(x=>x.clear)).toBe(false)
  expect([0,1,2].map(i=>new Reactions(ch02).summon(ch02.phrases[8],i,35.5)?.state))
    .toEqual(['peek','peek','peek'])
})

it('G2 a rushed tap can be corrected before the deadline without a miss',()=>{
  for(const fix of [true,false]) {
    const r=new Reactions(ch02),j=new Judgement(ch02,'normal')
    const tap=j.input(.63,true)
    if(tap?.grade!=='Whiff') throw Error('expected a rushed tap')
    expect(r.whiff(tap,.63/.4,.63)).toBe('hit_ch02_whiff')
    j.input(.67,false)
    if(fix) j.input(.8,true)
    j.advance(.96)
    expect(j.results).toHaveLength(1)
    r.respond(j.results[0],.96)
    expect(r.summon(ch02.phrases[0],0,2.4)?.state).toBe(fix?'jump':'splat')
    expect(j.score().miss).toBe(fix?0:1)
  }
})

it('G3 checks all lengths, tap counts, exact cut copy and accessible guide defaults',()=>{
  for(const c of [ch02,ch06,transition]) expect(lintChart(c)).toEqual([])
  expect([ch02,ch06,transition].map(c=>c.length/4)).toEqual([32,24,28])
  expect(new TempoMap(ch06.tempo).beatToSample(ch06.length,48000)).toBe(1843200)
  expect(ch06.notes.map(n=>n.kind)).toEqual(Array(36).fill('tap'))
  expect(ch06.notes.every(n=>(n.lane??'any')==='any')).toBe(true)
  expect(transition.notes.map(n=>n.kind)).toEqual(Array(42).fill('tap'))
  expect(ch06.phrases.map(p=>p.pattern)).toEqual(['A','B','C','B','B','C'])
  expect(ch06.phrases.filter(p=>p.curtain).map(p=>p.beat)).toEqual([64])
  expect(ch06.phrases.filter(p=>p.finale).map(p=>p.beat)).toEqual([80])
  expect(transition.phrases.filter(p=>p.beat>=CUT)).toEqual(ch06.phrases.map(p=>({...p,beat:p.beat+CUT})))
  expect(transition.notes.filter(n=>n.beat>=CUT)).toEqual(ch06.notes.map(n=>({...n,beat:n.beat+CUT})))
  expect(transition.cues.filter(c=>c.beat>=CUT)).toEqual(ch06.cues.map(c=>({
    ...c,beat:c.beat+CUT
  })))
  expect(guidePosition(false,Infinity)).toBe(1)
  expect(guidePosition(false,Infinity,true)).toBe(0)
  expect([2,1.5,1].map(t=>guidePosition(true,t))).toEqual([1,1,1])
  expect([2,1.5,1].map(t=>guidePosition(true,t,true))).toEqual([0,.5,1])
})

it('G4 repeats B behind the curtain with unchanged calls, downbeats and earned progress',()=>{
  const taps={A:[8,9,10,11],B:[2,8,9,10,11,14],C:[2,6,8,9,10,11,14]}
  expect(practiceSteps.ch06.map(s=>[s.chart.phrases[0].pattern,s.chart.length,s.requiredClears]))
    .toEqual([['A',16,1],['B',16,1],['C',16,1]])
  for(const p of ch06.phrases) {
    if(p.pattern==='cut') throw Error('Unexpected cut')
    const calls=ch06.cues.filter(c=>c.beat>=p.beat && c.beat<p.beat+16)
    const expected=['ding_1','ding_2',p.pattern==='A'?'auto_npose':null,
      ...(p.pattern==='C'?['once_more','ding_1','ding_2',null,'walk_call']:
        [null,'walk_call','step_count','step_count','step_count']),
      null,null,null,null,'ding_1','ding_2',p.pattern==='A'?'auto_done':null]
    expect(calls.map(c=>[c.beat-p.beat,c.name])).toEqual(expected.flatMap((name,i)=>name?[[i,'cue_ch06_'+name]]:[]))
    expect(ch06.notes.filter(n=>n.beat>=p.beat && n.beat<p.beat+16).map(n=>n.beat-p.beat))
      .toEqual(taps[p.pattern])
    const step=practiceSteps.ch06.find(s=>s.chart.phrases[0].pattern===p.pattern)!
    expect(step.chart.notes.map(n=>n.beat)).toEqual(taps[p.pattern])
    expect(step.chart.cues).toEqual(calls.map(c=>({...c,beat:c.beat-p.beat})))
  }
  const r=new Reactions(ch06), p=ch06.phrases[4]
  expect(r.calibration(p,65.99).curtain).toBe(false)
  expect(r.calibration(p,66).curtain).toBe(true)
  for(const {row} of demonstration(ch06)) {
    r.respond(row,row.sec)
    const beat=ch06.notes[row.index].beat
    if(beat>=72 && beat<=75) expect(r.calibration(p,beat)).toMatchObject({hits:beat-71,curtain:true})
  }
  expect(r.calibration(p,78.375)).toMatchObject({success:true,curtain:false})
})

it('keeps the same visible B and C windows in both remixes, aligned to FINAL bars 5–12',()=>{
  expect(finalSections.find(s=>s.channel==='ch06')).toMatchObject({beat:64,firstBar:5,patterns:['B','C']})
  for(const [track,starts] of [['remix-1',[32,80]],['final-remix',[64,80]]] as const) {
    const chart=charts[track]
    starts.forEach((beat,i)=>{
      const source=ch06.phrases[i+1]
      const phrase=chart.phrases.find(p=>p.beat===beat)!
      expect(phrase).toMatchObject({pattern:source.pattern,curtain:false,length:16})
      for(const kind of ['notes','cues'] as const) {
        const expected=ch06[kind].filter(e=>e.beat>=source.beat && e.beat<source.beat+16)
        const actual=chart[kind].filter(e=>e.beat>=beat && e.beat<beat+16)
        expect(actual).toEqual(expected.map(e=>({...e,beat:e.beat-source.beat+beat})))
      }
      const broken=chart.cues.map(c=>c.beat===beat+1?{...c,beat:beat+2}:c)
      expect(lintChart({...chart,cues:broken}).join()).toContain('listen beat')
      expect(lintChart({...chart,phrases:chart.phrases.map(p=>p===phrase?{...p,curtain:true}:p)}).length)
        .toBeGreaterThan(0)
    })
  }
})

it.each([2,6])('judges the double pose independently when beat %i is missed',miss=>{
  const chart=practiceSteps.ch06[2].chart, r=new Reactions(chart), phrase=chart.phrases[0]
  for(const {row} of demonstration(chart)) {
    const {beat}=chart.notes[row.index]
    const {sound}=r.respond(beat===miss?{...row,grade:'Miss'}:row,row.sec)
    const state=r.calibration(phrase,beat)
    if(beat===2 || beat===6) {
      expect(state.landed).toBe(beat!==miss)
      expect(sound).toBe(beat===miss?'hit_ch06_miss':'hit_ch06_npose')
    }
    if(beat===14) {
      expect(sound).toBe('hit_ch06_barely')
      expect(state).toMatchObject({success:false,failed:true,hits:4})
    }
  }
})

it('does not play a clear within 300 ms of the next shrine call',()=>{
  const j=new Judgement(ch02,'normal'), r=new Reactions(ch02)
  for(const t of j.times.slice(0,2)) {j.input(t+.1,true); j.input(t+.13,false)}
  expect(j.results.map(row=>r.respond(row,row.sec).clear).filter(Boolean)).toHaveLength(0)
  for(const note of ch02.notes.filter(n=>n.beat>=64 && n.beat<96)) {
    j.input(note.beat*.4,true);j.input(note.beat*.4+.03,false)
    const row=j.results.at(-1)!
    expect(row.grade).toBe('Perfect')
    expect(r.respond(row,row.sec).clear).toBeUndefined()
  }
})

function rehearsal(track:Chapter) {
  let now=0, frame!:Frame, tick!:()=>void
  const calls:{name:string;at:number;cancelled:boolean}[]=[]
  const miss=vi.fn()
  vi.stubGlobal('document',{getElementById:()=>({})})
  vi.stubGlobal('requestAnimationFrame',(fn:()=>void)=>{tick=fn})
  vi.stubGlobal('cancelAnimationFrame',()=>{})
  // Use the production trial scheduler, cancellation and main queue.
  const clock=Object.assign(Object.create(AudioClock.prototype),{
    ctx:{get currentTime(){return now},sampleRate:48000},offsetMs:0,origin:0,mainAt:Infinity,
    mainMap:new TempoMap(charts[track].tempo), mainChart:charts[track],
    start:()=>{},tick:()=>{},outputAt:()=>now,inputAt:()=>now,
    mixer:{
      play:(name:string,_bus:string,at=now)=>{
        const c={name,at,cancelled:false}
        calls.push(c)
        return c
      },
      cancel:(s:typeof calls[number])=>s.cancelled=true,
      stop:()=>calls.forEach(c=>c.cancelled=true)
    }
  }) as AudioClock
  const renderer={render:(f:Frame)=>{frame=f;return 'A'}} as unknown as StageRenderer
  const session=new Session(track,'normal',clock,renderer,miss,vi.fn())
  function run(to:number) {
    while(now+.01<to) {now+=.01;tick()}
    now=to;tick()
  }
  return {calls,session,clock,run,miss,frame}
}

it.each(['ch04','sebae','ch07','ch10'] as const)('%s graduates on the exact practice and count-in samples',track=>{
  const {calls,run,session,clock,frame}=rehearsal(track)
  const map=new TempoMap(charts[track].tempo)
  const stop=vi.spyOn(clock,'endLoopAt')
  const steps=practiceSteps[track]
  for(const [i,{chart}] of steps.entries()) {
    const trial=32*i+16
    run(map.beatToSec(trial))
    expect(frame.practice?.mode).toBe('try')
    for(const {beat,kind,lane} of chart.notes) if(kind==='tap') {
      run(map.beatToSec(trial+beat))
      session.input(new Event('keydown'),true,lane)
    }
    run(map.beatToSec(trial+16))
  }
  const end=steps.length*32
  const sample=(time:number)=>Math.round(time*clock.ctx.sampleRate)
  expect(sample(stop.mock.calls.at(-1)![0])).toBe(map.beatToSample(end))
  expect(calls.filter(c=>c.name.startsWith('ui_count_')).map(c=>sample(c.at)))
    .toEqual([4,5,6,7].map(beat=>map.beatToSample(end+beat)))
  expect(sample(clock.mainAt)).toBe(map.beatToSample(end+8))
  run(clock.mainAt)
  expect(frame.chart).toBe(charts[track])
  expect(frame.practice).toBeUndefined()
})

it.each(displayOrder)('H performs the real %s hits on the audio timeline, no miss on release',track=>{
  const {calls,session,run,miss,frame}=rehearsal(track)
  const first=practiceSteps[track][0].chart
  const map=new TempoMap(first.tempo),length=map.beatToSec(first.length)
  run(length+.05)
  session.assist('key',true)
  session.input(new Event('keydown'),true)
  run(2*length-.05)
  session.assist('key',false)
  expect(frame.practice?.demo).toBe(true)
  run(2*length)
  expect(frame.practice?.mode).toBe('try')
  expect(frame.practice?.consecutive).toBe(0)
  const hits=calls.filter(c=>c.name.startsWith('hit_') && c.at>=length)
  expect(calls.filter(c=>c.name==='sfx_demo_click' && c.at>=length).map(c=>c.at)).toEqual(hits.map(h=>h.at))
  expect(hits).toHaveLength(first.notes.length)
  hits.forEach((c,i)=>{
    expect(c.name).toBe(demonstration(first)[i].sound)
    expect(Math.abs(c.at-length-map.beatToSec(first.notes[i].beat))).toBeLessThan(.005)
  })
  expect(miss).not.toHaveBeenCalled()
  expect(calls.some(c=>c.name.includes('miss'))).toBe(false)
  run(3*length-.01)
  expect(calls.some(c=>c.name==='sfx_demo_click' && c.at>=2*length)).toBe(false)
})

it.each(['ch01','ch02','ch04','ch06','ch07'] as const)('skip cancels queued %s calls, held key and pending misses',track=>{
  const {session,clock,calls,run,miss,frame}=rehearsal(track)
  run(.1)
  session.input(new Event('keydown'),true)
  session.skip()
  expect(calls.filter(c=>!c.cancelled).map(c=>c.name)).toEqual([track+'/main'])
  run(clock.mainAt+.15)
  session.input(new Event('keyup'),false)
  expect(frame.practice).toBeUndefined()
  expect(frame.reactions.last).toBeUndefined()
  expect(miss).not.toHaveBeenCalled()
})

it('practice misses stay local and three failed turns invite rescue',()=>{
  const {run,frame,miss,calls}=rehearsal('ch02')
  run(6.5)
  expect(frame.practice?.index).toBe(0)
  expect(frame.practice?.rescue).toBe(true)
  expect(miss).not.toHaveBeenCalled()
  expect(calls.filter(c=>c.name==='ui_practice_retry')).toHaveLength(3)
})

describe.each(['ch01','ch04','ch07'] as const)('M2 %s',track=>{
  const main=charts[track], steps=practiceSteps[track]
  const map=new TempoMap(main.tempo), loop=map.beatToSec(16), loopFrames=map.beatToSample(16)
  const count=main.notes.filter(n=>n.kind==='tap').length
  it('H1 clears 100 practice and main runs with balanced seeded ±30–70 ms jitter',()=>{
    let seed=730104
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32)
    for(let trial=0;trial<100;trial++) {
      const p=new PracticeController(steps)
      for(const chart of [...steps.map(step=>step.chart),main]) {
        const j=new Judgement(chart,'normal')
        let taps=0
        for(const [i,n] of chart.notes.entries()) {
          if(n.kind==='rest') continue
          // Sample equally from both halves, with either sign and both endpoints.
          const half=(trial+taps++)%2
          const delta=(random()<.5?-1:1)*(.030+half*.020+Math.round(random()*20)/1000)
          const at=j.times[i]+delta
          j.input(at,true,n.lane)
          j.input(at+.08,false,n.lane)
        }
        j.advance(Infinity)
        expect(j.score().best).toBe(taps)
        expect(j.score().miss).toBe(0)
        if(chart!==main) {
          expect(p.finish([])).toBe('listen')
          expect(p.finish(j.results)).toBe(chart===steps.at(-1)!.chart?'graduate':'step')
        } else expect(rankFor(j.score().accuracy)).not.toBe('C')
      }
    }
  })
  it('H2 H5 never latches early presses, and assist after the last tap retains progress',()=>{
    const {session,frame,run}=rehearsal(track)
    const event=new Event('keydown')
    for(const n of frame.chart.notes) {
      const at=loop+map.beatToSec(n.beat)
      run(at-.18);session.input(event,true,n.lane==='left'?'right':'left')
      run(at);session.input(event,true,n.lane);run(at+.03)
      expect(frame.reactions.last?.grade).toBe('Perfect')
    }
    session.assist('key',true)
    run(2*loop+.01)
    expect(frame.practice).toMatchObject({index:1,mode:'assist',held:true})
    session.blur()
    run(3*loop+.01)
    expect(frame.practice).toMatchObject({index:1,mode:'try',held:false})
  })
  it('H3 renders the correct scene and plays only its own sounds for every grade',()=>{
    for(const delta of [0,-.095,.095,null]) {
      const {sounds,score,scenes}=bot(main,delta)
      expect(scenes).toEqual(new Set([{ch01:'booth',ch04:'fieldnote',ch07:'turret'}[track]]))
      expect(sounds.every(s=>samplesFor(track).includes(s))).toBe(true)
      expect(score[delta===null?'miss':delta?'good':'perfect']).toBe(count)
      if(delta!==null && track==='ch04') {
        for(const [kind,total] of [['reward',10],['imcha',8],['yeongcha',12]] as const)
          expect(sounds.filter(s=>s==='hit_ch04_'+kind)).toHaveLength(total)
      }
    }
    for(const {chart} of steps) {
      for(const {row,sound} of demonstration(chart)) {
        expect(row.lane).toBe(chart.notes[row.index].lane)
        if(track==='ch07') {
          const act=chart.phrases[0].pattern
          expect(sound).toBe('hit_ch07_'+(act==='C'?'mine_boom':act==='B' && row.index%2?'mine_plant':row.lane))
        }
      }
      const r=new Reactions(chart),j=new Judgement(chart,'normal'),p=new PracticeController([{chart,title:'',hint:'',requiredClears:1}])
      const fault=chart.notes.findIndex(n=>track!=='ch01'||n.kind==='rest')
      if(fault<0) continue
      p.finish([])
      for(const [i,n] of chart.notes.entries()) if(n.kind==='tap' || i===fault)
        j.input(j.times[i],true,i===fault && n.lane?n.lane==='left'?'right':'left':n.lane)
      const sounds=j.results.map(row=>r.respond(row,row.sec).sound)
      expect(sounds).toContain(track!=='ch01'?'hit_'+track+'_wrong':'hit_ch01_miss')
      expect(j.score().miss).toBe(1)
      expect(p.finish(j.results)).toBe('retry')
    }
  })
  it('H4 retries on the exact native loop downbeat after three failures',()=>{
    const {run,frame,calls}=rehearsal(track)
    run(4*loop+.02)
    const first=frame.chart.cues[0].name
    const starts=calls.filter(c=>c.name===first && Math.round(c.at*48000)%loopFrames===0)
    expect(starts.map(c=>Math.round(c.at*48000))).toEqual([0,1,2,3,4].map(i=>i*loopFrames))
    expect(frame.practice?.failures).toBe(3)
  })
  it('H6 leaves every tap after a skipped response playable, even at ±55 ms',()=>{
    for(const {chart} of steps) for(const [i,note] of chart.notes.entries()) {
      if(note.kind==='rest') continue
      const j=new Judgement(chart,'hard')
      for(const [k,n] of chart.notes.entries()) if(k!==i && n.kind==='tap')
        expect(j.input(j.times[k]+(k%2?.055:-.055),true,n.lane)?.grade).toBe('Good')
      j.advance(Infinity)
      expect(j.score().miss).toBe(1)
    }
  })
})


describe('Human playability',()=>{
  it('H1 clears three lessons and all 36 main taps under seeded ±30–70 ms jitter',()=>{
    let seed=0x060615
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32)
    for(let trial=0;trial<100;trial++) {
      const p=new PracticeController(practiceSteps.ch06)
      for(const chart of [...p.steps.map(step=>step.chart),ch06]) {
        const j=new Judgement(chart,'normal')
        for(const at of j.times) {
          const jitter=(random()<.5?-1:1)*(.03+random()*.04)
          j.input(at+jitter,true)
          j.input(at+jitter+.06,false)
        }
        j.advance(Infinity)
        expect(j.score().best).toBe(chart.notes.length)
        if(chart!==ch06) {
          expect(p.finish([])).toBe('listen')
          const expected=p.index<2?'step':'graduate'
          expect(p.finish(j.results)).toBe(expected)
        }
      }
    }
  })

  it('H2 forwards a fresh down after a −180 ms whiff without requiring keyup',()=>{
    const {session,frame,run}=rehearsal('ch06')
    const event=new Event('keydown')
    for(const b of [8,9,10,11]) {
      const at=6.4+b*.4
      run(at-.180);session.input(event,true)
      run(at);session.input(event,true)
      expect(frame.reactions.last).toMatchObject({grade:'Perfect',index:b-8})
    }
    run(12.8)
    expect(frame.practice?.index).toBe(1)
    expect(frame.stamp).toBe('좋아!')
  })

  it.each([.085,.18,-.18])('H3 visual verdict, sound and practice clear agree at %s s',delta=>{
    for(const step of practiceSteps.ch06) {
      const p=new PracticeController([step]), r=new Reactions(step.chart)
      p.finish([])
      const j=new Judgement(step.chart,'normal')
      const verdicts:string[]=[]
      for(const [i,t] of j.times.entries()) {
        const at=t+(i===0?delta:.085)
        const input=j.input(at,true)
        if(input?.grade==='Whiff') r.whiff(input,at/.4,at)
        j.advance(t+.21)
        for(const row of j.results.slice(verdicts.length)) verdicts.push(r.respond(row,row.sec).sound)
      }
      const state=r.calibration(step.chart.phrases[0],14.5)
      expect(state.success).toBe(delta===.085)
      expect(state.success).toBe(p.outcome(j.results)==='graduate')
      expect(verdicts.includes('hit_ch06_complete')).toBe(state.success && !state.auto)
      if(!state.success) expect(r.events.get(0)?.hint).toBe(delta<0?'빨라요':'느려요')
      else expect([...r.events.values()].every(e=>e.grade==='Good')).toBe(true)
    }
  })

  it('H4 retries on sample zero for three cycles and gives at least one beat of visual lead',()=>{
    for(const track of ['ch02','ch06'] as const) {
      const {run,frame,calls}=rehearsal(track)
      const beats=frame.chart.length
      expect(16%beats).toBe(0)
      run(beats*.4*4+.02)
      const first=track==='ch06'?'cue_ch06_ding_1':'cue_ch02_bell_1'
      const starts=calls.filter(c=>c.name===first).filter((_,i)=>track==='ch02' || i%2===0)
      expect(starts.map(c=>Math.round(c.at*48000))).toEqual([0,1,2,3,4].map(i=>i*beats*19200))
      expect(frame.practice?.failures).toBe(3)
      if(track==='ch06') expect(beats*19200).toBe(307200)
      else expect(calls.filter(c=>c.name==='ch02/practice').map(c=>c.at)).toEqual(starts.map(c=>c.at))
    }
    for(const {chart} of practiceSteps.ch06) {
      const r=new Reactions(chart)
      for(const {row} of demonstration(chart)) {
        const target=chart.notes[row.index].beat
        expect(r.calibration(chart.phrases[0],target-1).prompt).toBe(target<8?'N포즈':target===14?'완료':'걷기')
        r.respond(row,row.sec)
      }
    }
  })

  it('H5 keeps the earned clear across H, mouse chords, blur, cancellation and context menu',()=>{
    const {run,frame,session}=rehearsal('ch02')
    for(const at of [2.4,2.8]) {run(at);session.input(new Event('keydown'),true)}
    run(3.21)
    const p=frame.practice!
    expect(p.consecutive).toBe(1)
    const tap=vi.fn()
    const mouse=new StagePointer(tap,(id,held)=>session.assist(id,held))
    const send=(type:string,buttons:number)=>mouse.update({type,buttons,pointerId:1} as PointerEvent)
    session.assist('key',true)
    send('pointerdown',1);send('pointermove',3);send('pointermove',2)
    session.assist('key',false)
    expect(p.held).toBe(true)
    send('pointercancel',0)
    expect(p.held).toBe(false)
    send('pointerdown',2);send('pointermove',3);send('pointermove',1)
    expect(p.held).toBe(false)
    expect(tap).toHaveBeenCalledTimes(2)
    send('pointermove',3);mouse.reset()
    expect(p.held).toBe(false)
    session.assist('key',true);session.blur()
    run(4.81)
    expect(p).toMatchObject({consecutive:1,mode:'try',held:false})
  })

  it('H5 credits the last hit before handling assist during the celebration',()=>{
    const {run,session,frame}=rehearsal('ch06')
    for(const b of [8,9,10,11]) {
      run(6.4+b*.4)
      session.input(new Event('keydown'),true)
    }
    run(12.2)
    expect(frame.clears).toBe(1)
    session.assist('key',true)
    run(12.81)
    expect(frame.practice).toMatchObject({index:1,mode:'assist',held:true})
    session.assist('key',false)
    run(19.21)
    expect(frame.practice?.mode).toBe('try')
  })

  it('H6 protects the first tap after listen and lets all three other steps land after a miss',()=>{
    for(const {chart} of practiceSteps.ch06) for(const skipped of [8,9,10,11]) {
      const j=new Judgement(chart,'normal')
      for(const b of [0,1]) expect(j.input(.4*b,true)?.grade).toBe('Whiff')
      for(const {beat} of chart.notes) {
        if(beat===skipped) continue
        expect(j.input(.4*beat,true)?.grade).toBe('Perfect')
      }
      j.advance(Infinity)
      expect(j.score()).toMatchObject({miss:1,perfect:chart.notes.length-1})
    }
  })
})
