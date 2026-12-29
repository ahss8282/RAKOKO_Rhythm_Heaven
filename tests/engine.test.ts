import { afterEach, describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SaveStore, SAVE_KEY, UNLOCK_KEY, rankFor } from '../src/engine/SaveStore'
import { keyLane, pointerLane } from '../src/engine/StagePointer'
import { studioChat } from '../src/stages/studioChat'
import { ChannelChat, channelFeeds } from '../src/engine/ChannelChat'
import { ChzzkShell } from '../src/ui/ChzzkShell'
import { ch01 } from '../src/stages/ch01_onair'
import { ch04 } from '../src/stages/ch04_ecology'
import { ch07 } from '../src/stages/ch07_turret'
import { TempoMap } from '../src/engine/TempoMap'
import { barTime, offsetStep, toOutputTime } from '../src/engine/AudioClock'
import { Judgement, InputOwnershipLock } from '../src/engine/Judgement'
import { displayOrder, lintChart, lintOnboarding, type Chart } from '../src/engine/ChartLinter'
import { stretch } from '../src/engine/Animation'
import { ch02, emptyChart } from '../src/stages/ch02_spell'
import { ch06 } from '../src/stages/ch06_npose'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { Calibration, bellOffsets } from '../src/ui/SyncModal'
import { transition } from '../src/stages/m1_transition'

const practice=practiceSteps.ch02[0].chart

it('round trips ticks through 150 to 160 BPM and rounds absolute samples once', () => {
  const map = new TempoMap([{beat:0,bpm:150},{beat:16,bpm:160}])
  expect(map.beatToSample(16)).toBe(307200)
  expect(map.beatToSample(32)).toBe(595200)
  expect(map.beatToSample(16+1/480)).toBe(307238)
  let prior = -1
  for (let i=0; i<32000; i+=7) {
    const t = map.beatToSec(i/480)
    expect(t).toBeGreaterThan(prior)
    expect(map.secToBeat(t)).toBeCloseTo(i/480,10)
    prior = t
  }
})

it('places loop exits on exact PCM samples for 100 repeats and a fractional origin', () => {
  for (const rate of [44100,48000]) for(const bpm of [120,128,150,160,180]) {
    const map=new TempoMap([{beat:0,bpm}])
    let played = 0
    const origin = 1729.125
    for (let i=1; i<=100; i++) {
      played += rate * 16 * 60 / bpm
      expect(Math.abs(barTime(map, origin, i*4, rate)-origin-played/rate)).toBeLessThan(.002)
      expect(Math.round((barTime(map, origin, i*4, rate)-origin)*rate)).toBe(played)
    }
  }
})
it('maps DOM timestamps to the output device and clamps 61 offset levels', () => {
  expect(toOutputTime(1200, {contextTime:5, performanceTime:1190}, 5.04, 1210)).toBeCloseTo(5.01)
  expect(toOutputTime(1200, {}, 5.04, 1210,.02)).toBeCloseTo(5.01)
  expect(new Set(Array.from({length:500},(_,i)=>offsetStep(i-250))).size).toBe(61)
})
it('preserves area throughout the animation', () => {
  for (let i=0; i<200; i++) {
    const {scaleX,scaleY} = stretch(i*.002)
    expect(scaleX*scaleY).toBeCloseTo(1,12)
  }
})

function syntheticHolds(count=1) {
  const chart=emptyChart('ch02',8*count)
  for(let i=0;i<count;i++)
    chart.notes.push({beat:i*8+4,kind:'hold_start'},{beat:i*8+6,kind:'hold_release'})
  return chart
}

function play(hz: number) {
  const j = new Judgement(transition, 'normal')
  const events = j.times.flatMap((sec,i) => {
    if (i===3) return []
    sec += i%2 === 1 ? .089 : -.03
    return [{sec,down:true},{sec:sec+.03,down:false}]
  })
  for (let f=0;f<=hz*transition.length*.4;f++) {
    while(events.length && events[0].sec<=f/hz) {
      const e=events.shift()!
      j.input(e.sec,e.down)
    }
    j.advance(f/hz)
  }
  return j
}
it('gives byte-identical 30/60/120Hz judgments, including a miss and QA replay', () => {
  const j = play(30)
  expect(j.score()).toMatchObject({perfect:21,good:20,miss:1})
  expect(play(60).exportLog()).toEqual(j.exportLog())
  expect(play(120).exportLog()).toEqual(j.exportLog())
  expect(Judgement.replay(JSON.parse(j.exportLog())).exportLog()).toEqual(j.exportLog())
})

it.each([['normal',75,145],['hard',28,55]] as const)('uses absolute windows for %s', (d,p,g) => {
  for (const delta of [-g,-p,p,g,g+1]) {
    const j = new Judgement(practice,d)
    j.input(.8+delta/1000,true)
    j.advance(1)
    expect(j.results[0].grade).toBe(Math.abs(delta)<=p?'Perfect':delta>g?'Miss':'Good')
  }
})
it('ignores silence, punishes a rest tap and breaks an early hold', () => {
  const j=new Judgement(ch02,'normal')
  expect(j.input(14,true)?.grade).toEqual('Miss')
  const k=new Judgement(syntheticHolds(),'normal')
  expect(k.input(1.6,true)?.grade).toBe('Perfect')
  expect(k.input(2,false)?.grade).toBe('Miss')
  expect(k.holding).toBe(false)
})

describe('Synthetic hold recovery',()=>{
  it.each([[0,'Perfect'],[.085,'Good']] as const)('keeps the missed start and earns %s s release (%s)',(delta,grade)=>{
    const j=new Judgement(syntheticHolds(),'normal')
    // One event can cross the start deadline and catch the body in the same frame.
    expect(j.input(1.88,true)).toMatchObject({grade:'LateCatch',index:0})
    expect(j.holding).toBe(true)
    expect(j.results).toEqual([{index:0,kind:'hold_start',grade:'Miss',sec:1.745,deltaMs:null}])
    expect(j.input(2.4+delta,false)?.grade).toBe(grade)
    j.advance(Infinity)
    expect(j.score()).toMatchObject({miss:1,combo:1,best:1,accuracy:delta?32.5:50})
    expect(j.holding).toBe(false)
    expect(j.skipped.size).toBe(0)
    expect(Judgement.replay(JSON.parse(j.exportLog())).exportLog()).toBe(j.exportLog())
  })

  it('resolves untouched releases silently and resets for the next pair',()=>{
    const j=new Judgement(syntheticHolds(9),'normal')
    j.advance(2.6)
    expect(j.score()).toMatchObject({miss:1,combo:0,best:0})
    expect(j.results.map(r=>r.kind)).toEqual(['hold_start'])
    expect([...j.skipped]).toEqual([1])
    expect([...j.done]).toEqual([0,1])
    j.input(4.8,true);j.input(5.6,false)
    expect(j.score()).toMatchObject({miss:1,perfect:2,combo:2})
    j.advance(Infinity)
    expect(j.score().miss).toBe(8)
    expect(Judgement.replay(JSON.parse(j.exportLog())).exportLog()).toBe(j.exportLog())
  })

  it.each(['normal','hard'] as const)('ends recovery strictly before release − .35 beat on %s',difficulty=>{
    const chart=syntheticHolds()
    chart.tempo=[{beat:0,bpm:150},{beat:5,bpm:120}]
    const cutoff=new TempoMap(chart.tempo).beatToSec(6-.35)
    for(const delta of [-.001,0,.001]) {
      const j=new Judgement(chart,difficulty)
      j.advance(2)
      expect(j.input(cutoff+delta,true)?.grade).toBe(delta<0?'LateCatch':'Whiff')
      expect(j.input(2.5,false)?.grade).toBe(delta<0?'Perfect':undefined)
      j.advance(Infinity)
      expect(j.score().miss).toBe(1)
      expect(j.skipped.has(1)).toBe(delta>=0)
    }
  })

  it('still judges an active release timeout and cannot re-catch a broken hold',()=>{
    for(const release of [true,false]) {
      const j=new Judgement(syntheticHolds(),'normal')
      j.input(1.6,true)
      if(release) {
        expect(j.input(1.8,false)?.grade).toBe('Miss')
        expect(j.input(2,true)?.grade).toBe('Whiff')
      }
      j.advance(Infinity)
      expect(j.results.map(r=>r.grade)).toEqual(['Perfect','Miss'])
      expect(j.holding).toBe(false)
      expect(j.skipped.size).toBe(0)
    }
  })
})

it('locks ±120ms inclusive and quarantines the release of an old held key', () => {
  for (const dt of [-.12,0,.12]) {
    const lock=new InputOwnershipLock([6.4])
    expect(lock.accept(6.4+dt,true)).toBe(false)
    expect(lock.accept(6.8,false)).toBe(false)
  }
  const lock=new InputOwnershipLock([6.4])
  expect(lock.accept(6.279,true)).toBe(true)
  expect(lock.accept(6.8,false)).toBe(false)
  expect(lock.accept(6.81,true)).toBe(true)
  const j=new Judgement(transition,'normal')
  for (const t of j.times.slice(0,6)) { j.input(t,true); j.input(t+.03,false) }
  j.input(6.28,true)
  j.input(6.53,false)
  expect(j.input(6.8,true)?.grade).toBe('Whiff')
  j.input(6.85,false)
  j.input(9.6,true)
  expect(j.score()).toMatchObject({perfect:7,miss:0})
})

describe('chart contract', () => {
  const lint = (changes: Partial<Chart>) => lintChart({...transition, ...changes}).join(' ')
  it('accepts every playable chart', () => {
    for(const chart of [ch01,ch02,ch04,ch06,ch07,transition,...Object.values(practiceSteps).flat().map(step=>step.chart)])
      expect(lintChart(chart)).toEqual([])
  })
  it('rejects studio holds, listen-window inputs, subdivisions and out-of-phase drills',()=>{
    for(const chart of [ch06,transition]) {
      const base=chart.cuts[0]??0
      for(const beat of [0,1,2,12,13,16,28,48,61]) {
        const notes=[...chart.notes,{beat:base+beat,kind:'tap' as const}].sort((a,b)=>a.beat-b.beat)
        expect(lintChart({...chart,notes}).join()).toContain('listen beat')
      }
      for(const kind of ['hold_start','hold_release','rest'] as const)
        expect(lintChart({...chart,notes:[{beat:base+3,kind}]}).join()).toContain('Tap only')
      expect(lintChart({...chart,notes:[{beat:base+8.5,kind:'tap'}]}).join()).toContain('Off quarter')
    }
    for(const step of Object.values(practiceSteps).flat()) {
      const broken={...step,chart:{...step.chart,length:6}}
      expect(()=>new PracticeController([broken])).toThrow(/16-beat/)
    }
  })
  it('rejects short cuts, unsafe buffers, overlapping locks, tempo errors and rapid releases', () => {
    expect(lint({cuts:[7]})).toMatch(/2 bars/)
    expect(lint({cuts:[16,16.5]})).toMatch(/Overlapping/)
    expect(lint({cuts:[23.5]})).toMatch(/safety/)
    expect(lint({notes:[{beat:15,kind:'tap'},{beat:16.5,kind:'tap'}]})).toMatch(/spacing/)
    expect(lintChart({...syntheticHolds(),notes:[...syntheticHolds().notes,{beat:6.5,kind:'tap'}]}).join()).toMatch(/cooldown/)
    expect(lint({tempo:[{beat:0,bpm:0}]})).toMatch(/BPM/)
    expect(lint({tempo:[{beat:0,bpm:150},{beat:4,bpm:160},{beat:3,bpm:120}]})).toMatch(/inverted/)
  })
})

describe('M1.5.5 onboarding',()=>{
  it.each([ch01,ch02,ch04,ch06,ch07])('teaches every $track timing pattern and input',chart=>{
    const steps=practiceSteps[chart.track as keyof typeof practiceSteps]
    expect(lintOnboarding(steps,chart)).toEqual([])
    for(const step of steps) expect(lintOnboarding(steps.filter(s=>s!==step),chart).length).toBeGreaterThan(0)
    const missing=steps.map(s=>({chart:{...s.chart,notes:[]}}))
    for(const kind of new Set(chart.notes.map(n=>n.kind)))
      expect(lintOnboarding(missing,chart)).toContain('Missing practice: '+kind)
  })
  it.each(['ch01','ch02','ch04','ch06','ch07'] as const)('retries %s, requires consecutive clears and never counts demos',track=>{
    const p=new PracticeController(practiceSteps[track])
    for(const [index,step] of p.steps.entries()) {
      const perfect=demonstration(step.chart).map(h=>h.row)
      expect(p.index).toBe(index)
      expect(p.mode).toBe('listen')
      expect(p.finish(perfect)).toBe('listen')
      if(step.requiredClears===2) expect(p.finish(perfect)).toBe('again')
      for(let i=0;i<3;i++) expect(p.finish([])).toBe('retry')
      expect(p.consecutive).toBe(0)
      expect(p.rescue).toBe(true)
      expect(p.index).toBe(index)
      p.assist(true)
      expect(p.finish([])).toBe('listen')
      p.assist(false)
      expect(p.demo).toBe(true)
      p.finish(perfect)
      expect(p.demo).toBe(false)
      if(step.requiredClears===2) expect(p.finish(perfect)).toBe('again')
      expect(p.finish(perfect)).toBe(index===p.steps.length-1?'graduate':'step')
    }
  })
  it('replaces the bar 17 demo with eight exact 600 ms C pairs and leaves a 200 ms gap',()=>{
    const bridge=ch02.phrases.filter(p=>p.pattern==='C')
    expect(bridge.map(p=>p.beat)).toEqual([64,68,72,76,80,84,88,92])
    for(const {beat,length} of bridge) {
      expect(length).toBe(4)
      expect(ch02.cues.filter(c=>c.name==='cue_ch02_shy' && c.beat>=beat && c.beat<beat+4)
        .map(c=>c.beat-beat)).toEqual([0,1.5])
      expect(ch02.notes.filter(n=>n.beat>=beat && n.beat<beat+4).map(n=>n.beat-beat)).toEqual([2,3.5])
    }
    const demo=demonstration(practiceSteps.ch02[2].chart)
    expect(demo.map(h=>h.sound)).toEqual(['hit_ch02_perfect_1','hit_ch02_perfect_2'])
    expect(demo.map(h=>h.row.sec)).toEqual([.8,1.4])
  })
  it.each([[400,false],[479,false],[480,true],[600,true]] as const)('checks real broadcast tap interval %i ms',(gap,valid)=>{
    const p=new PracticeController([practiceSteps.ch02[2]])
    p.finish([])
    const j=new Judgement(p.step.chart,'normal')
    j.input(.9,true);j.input(.92,false);j.input(.9+gap/1000,true)
    expect(j.score().good+j.score().perfect).toBe(valid?2:1)
    expect(p.finish(j.results)).toBe(valid?'again':'retry')
  })
})

describe('M2 grids and lanes',()=>{
  it.each([
    [ch01,'AABB',12,4], [ch04,'AABBCC',30,0], [ch07,'AABBCC',40,0]
  ] as const)('keeps the main and practice offsets identical for %s', (chart,order,hits,rests)=>{
    expect(chart.length).toBe(order.length*16)
    expect(chart.phrases.map(p=>p.pattern).join('')).toBe(order)
    expect(chart.notes.filter(n=>n.kind==='tap')).toHaveLength(hits)
    expect(chart.notes.filter(n=>n.kind==='rest')).toHaveLength(rests)
    const steps=practiceSteps[chart.track as keyof typeof practiceSteps]
    for(const {beat,pattern} of chart.phrases) {
      const lesson=steps.find(s=>s.chart.phrases[0].pattern===pattern)!
      expect([lesson.requiredClears,lesson.chart.length]).toEqual([1,16])
      for(const key of ['notes','cues'] as const) {
        const slice=chart[key].filter(n=>n.beat>=beat && n.beat<beat+16).map(n=>({...n,beat:n.beat-beat}))
        expect(slice).toEqual(lesson.chart[key])
      }
    }
    const broken=structuredClone(chart)
    broken.notes[0].kind='hold_start'
    expect(lintChart(broken).join(' ')).toMatch(/tap\/rest/)
    const short={...chart,length:chart.length-4}
    expect(lintChart(short).join(' ')).toMatch(/16-beat/)
  })

  it('checks each tap, rest, double and mirrored response against the authored rhythm',()=>{
    const strings=(track:'ch01'|'ch04'|'ch07')=>practiceSteps[track].map(({chart})=>{
      const slots=Array(16).fill('.')
      for(const n of chart.notes) slots[n.beat]=n.kind==='rest'?'x':n.lane==='left'?'L':n.lane==='right'?'R':'A'
      return slots.join('')
    })
    expect(strings('ch01')).toEqual(['...A...A...A...A','...x...A...x...A'])
    expect(strings('ch04')).toEqual(['..L...R...L...R.','..L...RR..L...RR','..R...RR..L...R.'])
    expect(strings('ch07')).toEqual(['..L...R...L...R.','..LL..RR..LL..RR','....LRLR....RLRL'])
    const calls=practiceSteps.ch07[2].chart.cues.map(c=>c.name.split('_').at(-1)![0]).join('')
    expect(calls).toBe('lrlrrlrl')
    for(const lane of [undefined,'any','right'] as const) {
      const broken=structuredClone(ch07)
      broken.notes[0].lane=lane
      expect(lintChart(broken).join(' ')).toMatch(/lane/)
    }
  })

  it('maps the exact midpoint to right and keeps single-button controls intact',()=>{
    for(const code of ['Space','KeyA','KeyJ','KeyZ']) expect(keyLane(code)).toBe('any')
    for(const code of ['KeyA','KeyZ','ArrowLeft']) expect(keyLane(code,true)).toBe('left')
    for(const code of ['KeyJ','KeyD','KeyK','KeyL','ArrowRight']) expect(keyLane(code,true)).toBe('right')
    for(const code of ['KeyH','Space','Enter','KeyS']) expect(keyLane(code,true)).toBeUndefined()
    expect(keyLane('ArrowRight')).toBeUndefined()
    for(const width of [1280,677.5,321])
      expect([0,width/2-.01,width/2,width].map(x=>pointerLane(x,width))).toEqual(['left','left','right','right'])
  })

  it.each(['left','right'] as const)('immediately misses an incorrect %s input and replays the next tap',lane=>{
    const chart=practiceSteps.ch07[2].chart, j=new Judgement(chart,'normal')
    const index=chart.notes[0].lane===lane?1:0
    if(index) j.input(j.times[0],true,'left')
    const t=j.times[index]
    expect(j.input(t-.18,true,lane)?.grade).toBe('Whiff')
    expect(j.input(t-.05,true,lane)).toMatchObject({index,grade:'Miss',wrongLane:true,lane,deltaMs:-50})
    expect(j.input(t,true,chart.notes[index].lane)?.grade).toBe('Whiff')
    expect(j.input(t+.4,true,lane)).toMatchObject({index:index+1,grade:'Perfect',lane})
    expect(j.score().miss).toBe(1)
    j.advance(Infinity)
    expect(Judgement.replay(JSON.parse(j.exportLog())).exportLog()).toBe(j.exportLog())
  })
})

describe('SaveStore',()=>{
  function storage() {
    const map=new Map<string,string>()
    return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v)}
  }
  it('opens only the 12 channels by default and restores an explicit broadcast override',()=>{
    const mem=storage(), fresh=new SaveStore(mem)
    const remixes=['remix-1','remix-2','final-remix'] as const
    expect(mem.getItem(UNLOCK_KEY)).toBeNull()
    expect(fresh.unlockAll).toBe(false)
    expect(displayOrder.every(id=>fresh.isOpen(id))).toBe(true)
    expect(remixes.map(id=>fresh.isOpen(id))).toEqual([false,false,false])
    fresh.setUnlockAll(true)
    expect(mem.getItem(UNLOCK_KEY)).toBe('true')
    const reloaded=new SaveStore(mem)
    expect(remixes.every(id=>reloaded.isOpen(id))).toBe(true)
    reloaded.setUnlockAll(false)
    expect(mem.getItem(UNLOCK_KEY)).toBe('false')
    expect(new SaveStore(mem).unlockAll).toBe(false)
    expect(mem.getItem(SAVE_KEY)).toBeNull()
  })
  it('persists the best rank, longest streak, plays and days across reloads',()=>{
    const mem=storage(), a=new SaveStore(mem)
    expect(a.record('ch04',{accuracy:74.99,best:2})).toMatchObject({clear:false,rank:'C'})
    expect(a.record('ch01',{accuracy:98,best:11})).toMatchObject({clear:true,rank:'S',days:1})
    expect(a.record('ch04',{accuracy:75,best:17})).toMatchObject({clear:true,rank:'B',days:2})
    expect(mem.getItem(SAVE_KEY)).toBeTruthy()
    const b=new SaveStore(mem)
    expect(b.state).toEqual(a.state)
    expect(b.record('ch04',{accuracy:90,best:9})).toMatchObject({rank:'A',days:3})
    b.record('ch04',{accuracy:1,best:1})
    const c=new SaveStore(mem)
    expect(c.state.stages.ch04).toEqual({cleared:true,bestRank:'A',bestAccuracy:90,bestStreak:17,plays:4})
    expect(c.state.accidentFreeDays).toBe(0)
    const old=mem.getItem(SAVE_KEY)
    c.record('m1-transition',{accuracy:100,best:28})
    expect(mem.getItem(SAVE_KEY)).toEqual(old)
    expect([0,74.99,75,89.99,90,97.99,98,100].map(a=>rankFor(a))).toEqual(['C','C','B','B','A','A','S','S'])
  })
  it.each([true,false])('retires the legacy cosmetic flag (%s) without resetting progress',enabled=>{
    const mem=storage()
    const ch04={cleared:true,bestRank:'S',bestAccuracy:99,bestStreak:16,plays:3}
    mem.setItem(SAVE_KEY,JSON.stringify({stages:{ch04},accidentFreeDays:7,
      unlocks:{ch05Mask:true},ch05MaskEnabled:enabled}))
    const store=new SaveStore(mem)
    expect(store.state.byDifficulty.normal.ch04).toEqual(ch04)
    expect(store.record('ch04',{accuracy:75,best:1})).toEqual({rank:'B',clear:true,days:8})
    const persisted=JSON.parse(mem.getItem(SAVE_KEY)!)
    expect(persisted.stages.ch04).toEqual({...ch04,plays:4})
    expect(persisted).not.toHaveProperty('unlocks')
    expect(persisted).not.toHaveProperty('ch05MaskEnabled')
    expect(new SaveStore(mem).state).toEqual(store.state)
  })
  it('tolerates blocked and corrupted storage and migrates legacy days',()=>{
    const blocked=()=>{throw Error('blocked')}
    const mem=storage()
    mem.setItem('rakoko.days','6')
    expect(new SaveStore(mem).state.accidentFreeDays).toBe(6)
    mem.setItem(SAVE_KEY,'{')
    for(const a of [new SaveStore(mem),new SaveStore({getItem:blocked,setItem:blocked})]) {
      expect(a.unlockAll).toBe(false)
      expect(a.state.stages.ch01.bestRank).toBeNull()
      a.record('ch04',{accuracy:100,best:24})
      expect(a.state.stages.ch04.cleared).toBe(true)
      expect(a.state.accidentFreeDays).toBe(1)
    }
  })
})

describe('shared live chat',()=>{
  afterEach(()=>{
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const titles={
    hub:'오늘은 진짜 준비 다 해왔어',ch01:'[데뷔] 오늘은 진짜 완벽한 오프닝',
    ch02:'폐기된 주문은 절대 안 읽습니다',ch04:'[2/26] 키몽이 생태조사 (익명 보장)',
    ch06:'모캡 캘리브레이션 금방 끝나요',ch07:'[우주캠프] 테란 라코코 출격!'
  }
  const channels=Object.keys(titles) as (keyof typeof titles)[]
  it.each(channels)('rotates %s play, hype, miss and both result pools independently',channel=>{
    const lines=channelFeeds[channel]
    expect(lines.title).toBe(titles[channel])
    expect(new Set(lines.play.slice(0,5)).size).toBe(5)
    for(const outcome of ['retry','clear'] as const) {
      const feed=new ChannelChat(channel)
      expect(feed.next()).toBe(lines.play[0])
      feed.react('hype')
      expect(feed.next()).toBe(lines.hype[0])
      feed.react('miss')
      feed.react('hype')
      expect(feed.next()).toBe(lines.miss[0])
      expect(feed.next()).toBe(lines.play[1])
      feed.finish(outcome==='clear')
      expect(feed.bursting).toBe(true)
      expect(lines[outcome].map(()=>feed.next())).toEqual(lines[outcome])
      expect(feed.bursting).toBe(false)
    }
  })

  function chatShell() {
    vi.useFakeTimers()
    class Element {
      textContent=''
      style={}
      children:Element[]=[]
      classList={toggle:vi.fn()}
      onclick!:()=>void
      onchange!:()=>void
      checked=false
      setAttribute=vi.fn()
      append(...nodes:Element[]) { this.children.push(...nodes) }
      replaceChildren(...nodes:Element[]) { this.children=nodes }
    }
    const elements:Record<string,Element>={}
    const el=(id:string)=>elements[id]??=new Element()
    const listeners:Record<string,()=>void>={}
    const doc={
      hidden:false,body:{dataset:{}},getElementById:el,
      querySelector:el,querySelectorAll:()=>[],
      createElement:()=>new Element(),createTextNode:(textContent:string)=>({textContent}),
      addEventListener:(key:string,fn:()=>void)=>listeners[key]=fn
    }
    vi.stubGlobal('document',doc)
    vi.stubGlobal('window',globalThis)
    vi.stubGlobal('location',{search:''})
    const shell=new ChzzkShell(new SaveStore())
    const rows=()=>el('chat').children.map(row=>row.children.slice(2).map(el=>el.textContent||('alt' in el?el.alt:'')).join(''))
    return {shell,rows,el,doc,listeners}
  }

  it.each([
    ['remix-1','ch01'],['remix-2','ch05'],['final-remix','encore'],['final-remix','ch12']
  ] as const)('opens %s clear chat on %s with emote requests and the farewell', (track,channel)=>{
    const {shell,rows}=chatShell()
    shell.track=track
    shell.show('play')
    shell.setChannel(channel)
    expect(rows().join(' ')).not.toContain('이모챗')
    shell.show('result',true)
    expect(rows().at(-1)).toBe('이모챗 열어줘!!')
    vi.advanceTimersByTime(6*180)
    expect(rows().slice(-7)).toEqual([
      '이모챗 열어줘!!','이모챗 열어줘!! :haikoko:','방종 전에 이모챗 타임!! :peek:',
      '오늘 방송 레전드였다 이모챗 주세요!!','코코야 잘자라~ 이모챗 열어줘!! 💚',
      '코코야 잘자라~ 💚','무사고 달성! :haikoko:'
    ])
    shell.show('play')
    shell.setChannel(channel)
    shell.show('result',false)
    vi.advanceTimersByTime(1500)
    expect(rows().join(' ')).not.toContain('이모챗')
  })

  it('keeps every standalone clear specific to its channel, including the signoff encore',()=>{
    const {shell,rows}=chatShell()
    for(const channel of [...displayOrder,'encore'] as const) {
      shell.track=channel==='encore'?'signoff':channel
      shell.show('play')
      shell.setChannel(channel)
      shell.show('result',true)
      if(channel==='ch07') expect(rows().at(-1)).toBe('우리마을의 영웅이야!!!')
      if(channel==='sebae') expect(rows().at(-1)).toBe('세배 그만!! 코코야 좀 쉬어!!')
      const clear=channelFeeds[channel].clear
      vi.advanceTimersByTime((clear.length-1)*180)
      expect(rows().slice(-clear.length)).toEqual(clear)
      expect(rows().join(' ')).not.toContain('이모챗')
    }
  })

  it('starts with active play chat and restores quiet mode after switching it off',()=>{
    const prefs=new Map<string,string>()
    vi.stubGlobal('localStorage',{getItem:(k:string)=>prefs.get(k)??null,setItem:(k:string,v:string)=>prefs.set(k,v)})
    const {shell,rows,el}=chatShell()
    expect(prefs.has('rakoko.chaos')).toBe(false)
    expect(el('chaos').checked).toBe(true)
    shell.show('play')
    shell.setChannel('ch01')
    vi.advanceTimersByTime(1000)
    expect(rows()).toHaveLength(6)
    el('chaos').checked=false
    el('chaos').onchange()
    expect(prefs.get('rakoko.chaos')).toBe('false')
    vi.clearAllTimers()
    const restored=chatShell()
    expect(restored.el('chaos').checked).toBe(false)
    restored.shell.show('play')
    restored.shell.setChannel('ch01')
    vi.advanceTimersByTime(3199)
    expect(restored.rows()).toHaveLength(5)
    vi.advanceTimersByTime(1)
    expect(restored.rows()).toHaveLength(6)
  })

  it('replaces the five visible seeds and schedules only one row per interval across cuts and pauses',()=>{
    const {shell,rows,el,doc,listeners}=chatShell()
    const check=(channel:keyof typeof titles)=>{
      expect(el('title').textContent).toBe(titles[channel])
      expect(rows()).toEqual(channelFeeds[channel].play.slice(0,channel==='hub'?12:5))
      if(channel!=='hub') expect(el('chatChannel').textContent).toContain('CH.'+(({ch06:'03',ch07:'05'} as Record<string,string>)[channel]??channel.slice(2)))
    }
    check('hub')
    el('chaos').checked=false
    el('chaos').onchange()
    shell.show('play')
    for(const channel of channels.slice(1)) {
      shell.setChannel(channel)
      check(channel)
      shell.hype()
      shell.miss()
      vi.advanceTimersByTime(3199)
      check(channel)
      vi.advanceTimersByTime(1)
      expect(rows()).toHaveLength(6)
      expect(rows().at(-1)).toBe(channelFeeds[channel].miss[0])
      expect(el('title').textContent).toBe(titles[channel])
    }
    shell.setChannel('ch02')
    vi.advanceTimersByTime(3100)
    shell.setChannel('ch06')
    vi.advanceTimersByTime(200)
    check('ch06')
    el('pause').onclick()
    vi.advanceTimersByTime(6400)
    check('ch06')
    el('pause').onclick()
    doc.hidden=true
    listeners.visibilitychange()
    const frozen=el('timer').textContent
    vi.advanceTimersByTime(6400)
    expect(el('timer').textContent).toBe(frozen)
    check('ch06')
    doc.hidden=false
    listeners.visibilitychange()
    expect(el('timer').textContent).not.toBe(frozen)
    el('chaos').checked=true
    el('chaos').onchange()
    vi.advanceTimersByTime(2000)
    expect(rows()).toHaveLength(7)
    shell.show('result',true)
    vi.advanceTimersByTime(600)
    expect(rows().slice(-4)).toEqual(studioChat.complete)
    shell.show('play')
    shell.setChannel('ch06')
    check('ch06')
    shell.show('result',false)
    expect(rows().at(-1)).toBe(channelFeeds.ch06.retry[0])
    shell.show('hub')
    vi.advanceTimersByTime(1000)
    check('hub')
    doc.hidden=true
    listeners.visibilitychange()
    shell.setChannel('fever')
    shell.setChannel('ch05')
    vi.advanceTimersByTime(6500)
    check('hub')
    doc.hidden=false
    listeners.visibilitychange()
    expect(rows()).toEqual(channelFeeds.ch05.play.slice(0,5))
    expect(el('title').textContent).toBe(channelFeeds.ch05.title)
    shell.setChannel('fever')
    expect(doc.body.dataset).toMatchObject({fever:'true'})
    shell.setChannel('ch12')
    expect(doc.body.dataset).toMatchObject({fever:'false'})
  })
})

it('uses the four approved CH.06 reactions throughout the app',()=>{
  expect(studioChat.miss).toEqual(['트래킹 튕겼다 ㅋㅋ','발 꼬였다 ㅋㅋ','역시 M포즈 ㅋㅋ','캘리브레이션 다시!!'])
  const removed=['터져서','엎어짐'].join(' ')
  for(const file of readdirSync('src',{recursive:true,withFileTypes:true}))
    if(file.isFile()) expect(readFileSync(join(file.parentPath,file.name),'utf8')).not.toContain(removed)
})

describe('SYNC output-time calibration',()=>{
  it('ignores idle, loading and all four preparation slots, then arms at 2 s and deduplicates',()=>{
    const c=new Calibration()
    expect(c.state).toBe('IDLE')
    expect(c.press(2.15)).toBeUndefined()
    c.load()
    expect(c.press(2.25)).toBeUndefined()
    c.begin(10)
    expect(bellOffsets).toHaveLength(24)
    expect(bellOffsets.slice(0,5)).toEqual([.15,.65,1.15,1.65,2.15])
    for(const t of [0,...bellOffsets.slice(0,4),1.999]) expect(c.press(10+t)).toBeUndefined()
    expect(c.state).toBe('COUNT_IN')
    expect(c.press(12)).toBeCloseTo(-150)
    expect(c.state).toBe('MEASURING')
    expect(c.press(12.15)).toBeUndefined()
    expect(c.press(12.65)).toBeCloseTo(0)
    expect(c.press(12.34)).toBeUndefined()
    expect(c.press(21.8)).toBeCloseTo(150)
    expect(c.press(22)).toBeUndefined()
    expect(c.state).toBe('COMPLETE')
    expect(c.taps).toHaveLength(3)
  })
  it('drops exactly one high and low outlier and flags unsteady measurement',()=>{
    const c=new Calibration()
    c.load();c.begin(0)
    for(const [i,v] of [-150,5,5,10,0,5,5,75].entries()) c.press(bellOffsets[4+i]+v/1000)
    expect(c.state).toBe('COMPLETE')
    expect(c.result().trimmed).toBeCloseTo(5)
    expect(c.result().sd).toBeGreaterThan(45)
    expect(c.press(6.25)).toBeUndefined()
    expect(c.taps.length).toBe(8)
  })
})
