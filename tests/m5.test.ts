import { describe, expect, it } from 'vitest'
import {
  cameoTitles, channelCode, chapterAt, displayOrder, sceneTitles, hubTracks, isTwoButton,
  lintChart, lintOnboarding, lintPractice, thirdSet, type Chart
} from '../src/engine/ChartLinter'
import { samplesFor } from '../src/engine/AudioMixer'
import { ChannelChat } from '../src/engine/ChannelChat'
import { cycleEvents, packingOrder } from '../src/engine/CycleGrid'
import { Judgement } from '../src/engine/Judgement'
import { SAVE_KEY, UNLOCK_KEY, SaveStore } from '../src/engine/SaveStore'
import { keyLane, pointerLane } from '../src/engine/StagePointer'
import { TempoMap } from '../src/engine/TempoMap'
import { charts } from '../src/stages/Session'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { Reactions } from '../src/stages/Reactions'
import { karaokeSplit } from '../src/stages/Karaoke'

const counts={bongpang:60,ch10:34,ch11:40,signoff:32,'final-remix':159}
function replay(chart:Chart,miss=-1) {
  const r=new Reactions(chart)
  const feedback=demonstration(chart).map(({row})=>{
    const beat=chart.notes[row.index].beat
    return {beat,...r.respond(beat===miss?{...row,grade:'Miss'}:row,row.sec)}
  })
  return {r,feedback}
}

it('offers 15 tracks with alternating buttons and separate FINAL guest codes',()=>{
  expect(Object.keys(hubTracks)).toHaveLength(15)
  expect(Object.keys(charts)).toHaveLength(16)
  expect(displayOrder.slice(8)).toEqual(thirdSet)
  expect(thirdSet.map(channelCode)).toEqual(['CH.09','CH.10','CH.11','CH.12'])
  expect(thirdSet.map(isTwoButton)).toEqual([false,true,false,true])
  expect(channelCode('ch09')).toBe('CAMEO')
  expect(cameoTitles.ch09).toBe('주유소 두 곳, 차량 0대')
  expect(channelCode('ch12')).toBe('CH.12')
  expect(isTwoButton('ch12')).toBe(false)
  for(const key of ['KeyA','Space']) expect(keyLane(key)).toBe('any')
  expect(keyLane('Space',true)).toBeUndefined()
  for(const key of ['KeyA','ArrowLeft']) expect(keyLane(key,true)).toBe('left')
  for(const key of ['KeyD','KeyJ','ArrowRight']) expect(keyLane(key,true)).toBe('right')
  expect([pointerLane(639,1280),pointerLane(640,1280)]).toEqual(['left','right'])
})

describe.each(thirdSet)('%s 16-beat drills',id=>{
  const main=charts[id],steps=practiceSteps[id]
  it('teaches all three exact grids with no call on a tap or rest',()=>{
    const bpm=id==='ch10'?180:150
    expect(main.tempo).toEqual([{beat:0,bpm}])
    expect(main.length).toBe(96)
    expect(new TempoMap(main.tempo).beatToSample(main.length,48000)).toBe(96*48000*60/bpm)
    expect(main.phrases).toHaveLength(6)
    expect(lintOnboarding(steps,main)).toEqual([])
    expect(lintOnboarding(steps.slice(0,2),main)).toContain('Missing practice: C')
    expect(steps.map(s=>s.chart.phrases[0].pattern)).toEqual(['A','B','C'])
    for(const chart of [main,...steps.map(s=>s.chart)]) {
      expect(lintChart(chart)).toEqual([])
      expect(chart.notes.every(n=>n.kind==='tap' && !chart.cues.some(c=>c.beat===n.beat))).toBe(true)
      for(const p of chart.phrases) {
        const within=({beat}:{beat:number})=>beat>=p.beat && beat<p.beat+16
        const events=cycleEvents(id,p.pattern,p.beat)
        expect(chart.notes.filter(within)).toEqual(events.notes)
        expect(chart.cues.filter(within)).toEqual(events.cues)
      }
    }
    const bad=structuredClone(main)
    bad.notes[0].beat=bad.cues[0].beat
    expect(lintChart(bad)).toContain('Invalid tap/rest timing or lane at 0')
  })

  it('loops the native 4 bars on retry, demonstrates both lanes and graduates',()=>{
    const p=new PracticeController(steps)
    for(const step of steps) {
      expect(p.step).toBe(step)
      expect(p.demo).toBe(true)
      expect(lintPractice(step.chart)).toEqual([])
      expect(step.chart.length).toBe(16)
      const rows=demonstration(step.chart).map(d=>d.row)
      expect(p.finish(rows)).toBe('listen')
      expect(p.finish(rows.slice(1))).toBe('retry')
      p.assist(true)
      expect(p.mode).toBe('assist')
      p.assist(false)
      expect(p.finish([])).toBe('listen')
      expect(p.finish(rows)).toBe(step===steps.at(-1)?'graduate':'step')
    }
    expect(new Set(main.notes.map(n=>n.lane??'any'))).toEqual(new Set(isTwoButton(id)?['left','right']:['any']))
  })

  it('has every call, response, miss, whiff and phrase reaction in its own prepared bank',()=>{
    const bank=samplesFor(id)
    const r=new Reactions(main)
    expect(bank).toContain(r.whiff({grade:'Whiff',sec:0},0,0))
    for(const cue of main.cues) expect(bank).toContain(cue.name)
    for(const {sound,clear} of replay(main).feedback) {
      expect(bank).toContain(sound)
      expect(sound).not.toMatch(/wrong|miss|whiff|cancel/)
      if(clear) expect(bank).toContain(clear)
    }
    for(const {row} of demonstration(main)) {
      expect(bank).toContain(r.respond({...row,grade:'Miss'},row.sec).sound)
      if(row.lane) expect(bank).toContain(r.respond({...row,grade:'Miss',wrongLane:true},row.sec).sound)
    }
  })
})

it.each([...thirdSet,'final-remix'] as const)('scores a fresh keydown for every %s response at both difficulties',id=>{
  const chart=charts[id]
  for(const difficulty of ['normal','hard'] as const) {
    const judge=new Judgement(chart,difficulty)
    for(const [i,n] of chart.notes.entries()) {
      if(n.kind==='rest') continue
      judge.input(judge.times[i],true,n.lane)
      expect(judge.input(judge.times[i]+.06,false,n.lane)).toBeUndefined()
    }
    judge.advance(Infinity)
    expect(judge.score()).toMatchObject({perfect:counts[id],good:0,miss:0,best:counts[id],accuracy:100})
  }
})

it('packs the BOX STATION trays one item at a time and closes only complete orders',()=>{
  expect(practiceSteps.bongpang.map(s=>s.chart.notes.map(n=>n.beat))).toEqual([
    [1,2,5,6,9,10,13,14],[2,3,4,5,6,10,11,12,13,14],[1,2,3,4,6,7,8,9,11,12,13,14]
  ])
  const chart=charts.bongpang
  expect(chart.phrases.map(p=>p.pattern)).toEqual(['A','A','B','B','C','C'])
  expect(chart.phrases.filter((_,i)=>i%2===0).map(p=>{
    const {columns,rows,product}=packingOrder(p.pattern)
    return [product,columns,rows]
  })).toEqual([['figure',4,2],['phone',5,2],['bottle',4,3]])
  for(const {chart:lesson} of practiceSteps.bongpang) {
    const {feedback}=replay(lesson)
    expect(feedback.some(e=>e.clear)).toBe(false)
    const order=packingOrder(lesson.phrases[0].pattern)
    expect(feedback.map(e=>e.sound)).toEqual([
      ...Array(order.taps.length-1).fill('hit_bongpang_'+order.product),'hit_bongpang_'+order.container
    ])
  }
  const {r,feedback}=replay(charts.bongpang)
  expect([...r.shipments]).toEqual([0,16,32,48,64,80])
  expect(feedback.filter(e=>e.clear).map(e=>[e.beat,e.clear])).toEqual([
    [14,'react_bongpang_complete'],[94,'react_bongpang_college']
  ])
  for(const {beat} of chart.notes) {
    const missed=replay(chart,beat)
    const base=beat-beat%16
    expect([...missed.r.shipments]).toEqual([...r.shipments].filter(b=>b!==base))
    expect(missed.feedback.find(e=>e.beat===base+14)?.sound).not.toMatch(/carton|case|crate/)
    expect(missed.feedback.find(e=>e.beat===base+14)?.clear).toBeUndefined()
  }
  const lines=new ChannelChat('bongpang').lines
  expect(lines.play.join(' ')).toMatch(/대학.*독일/)
  expect(JSON.stringify(lines)).not.toMatch(/스캐너|스캔|천만 원|로켓배송|상차/)
})

it('reserves the CH.10 voice for completed launcher phrases only',()=>{
  const {feedback}=replay(charts.ch10)
  expect(charts.ch10.phrases.map(p=>p.pattern)).toEqual(['A','A','B','C','C','C'])
  expect(feedback.filter(e=>e.beat<48).every(e=>e.sound.startsWith('hit_ch10_buzz_')&&!e.clear)).toBe(true)
  expect(feedback.filter(e=>e.sound==='hit_ch10_launch').map(e=>e.beat)).toEqual([59,75,91])
  expect(feedback.filter(e=>e.clear).map(e=>e.beat)).toEqual([59,75,91])
  expect(replay(charts.ch10,50).feedback.filter(e=>e.clear).map(e=>e.beat)).toEqual([75,91])
  expect(JSON.stringify(new ChannelChat('ch10').lines)).not.toMatch(/오답|메모장|딴겜|가짜/)
  expect(new ChannelChat('launcher').lines.play.join(' ')).toContain('가짜 멧챠카멜레온')
})

it('pairs setup/open cues with A→D, D→A, A→D hits in every launcher cycle',()=>{
  for(const [chart,bases] of [
    [practiceSteps.ch10[2].chart,[0]], [charts.ch10,[48,64,80]], [charts['final-remix'],[304]]
  ] as const) {
    const {feedback}=replay(chart)
    for(const base of bases) {
      const within=({beat}:{beat:number})=>beat>=base && beat<base+16
      expect(chart.cues.filter(within).map(c=>[c.beat-base,c.name])).toEqual([
        [0,'cue_ch10_setup'],[1,'cue_ch10_open'],[4,'cue_ch10_open'],[5,'cue_ch10_setup'],
        [8,'cue_ch10_setup'],[9,'cue_ch10_open']
      ])
      expect(chart.notes.filter(within).map(n=>[n.beat-base,n.lane])).toEqual([
        [2,'left'],[3,'right'],[6,'right'],[7,'left'],[10,'left'],[11,'right']
      ])
      expect(feedback.filter(within).map(e=>e.sound)).toEqual([
        'hit_ch10_install','hit_ch10_confirm','hit_ch10_confirm','hit_ch10_install','hit_ch10_install','hit_ch10_launch'
      ])
      expect(feedback.filter(e=>within(e)&&e.clear).map(e=>[e.beat,e.clear,e.clearDelay]))
        .toEqual([[base+11,'react_ch10_giteuk',60/chart.tempo[0].bpm]])
      expect(replay(chart,base+6).feedback.find(e=>e.beat===base+11)?.clear).toBeUndefined()
    }
  }
})

it('keeps the frog on the karaoke remote and out of the title and clear burst',()=>{
  expect(cameoTitles.ch11).toBe(sceneTitles.ch11)
  for(const final of [false,true]) {
    const {lines}=new ChannelChat('ch11',false,final)
    expect(lines.play).toContain('저기 리모컨에 코코구리 맞죠 :peek:')
    expect(lines.clear.join(' ')).not.toContain('코코구리')
    expect(lines.clear[0]).toContain('메에에')
  }
})

it('answers the karaoke call after four beats, with three discrete high-note attacks',()=>{
  const [a,b,c]=practiceSteps.ch11.map(s=>s.chart)
  expect(a.cues.map(n=>n.beat)).toEqual([0,1,3,8,9,11])
  expect(a.notes.map(n=>n.beat)).toEqual([4,5,7,12,13,15])
  expect(b.notes.map(n=>n.beat)).toEqual([2,3,6,7,10,11,14,15])
  expect(c.notes.map(n=>n.beat)).toEqual([4,5,6,12,13,14])
  expect(demonstration(c).map(d=>d.sound)).toEqual(Array(2).fill(['hit_ch11_me','hit_ch11_e','hit_ch11_high']).flat())
})

it('broadcasts the identical split for exactly 2 seconds per vibrato in the chart and Step 3',()=>{
  for(const chart of [charts.ch11,...practiceSteps.ch11.map(s=>s.chart)]) {
    const windows:number[]=[]
    for(const phrase of chart.phrases) {
      for(let b=phrase.beat;b<phrase.beat+phrase.length;b++) {
        if(!karaokeSplit(b,phrase) || karaokeSplit(b-.001,phrase)) continue
        windows.push(b)
        for(let tick=0;tick<120;tick++) expect(karaokeSplit(b+tick/24,phrase)).toBe(true)
        expect(karaokeSplit(b+5,phrase)).toBe(false)
      }
    }
    expect(windows).toEqual(chart===charts.ch11?[67,75,83,91]:chart===practiceSteps.ch11[2].chart?[3,11]:[])
  }
})

it('saves voice stamps for two accents and reserves the last tap for the mic',()=>{
  const {feedback}=replay(charts.signoff)
  expect(practiceSteps.signoff[0].chart.notes.every(n=>n.lane==='right')).toBe(true)
  expect(feedback.filter(f=>f.sound==='hit_ch12_stamp').map(f=>f.beat)).toEqual([30,59])
  expect(charts.signoff.cues.at(-1)).toEqual({beat:94,name:'cue_signoff_mic_click'})
  expect(charts.signoff.notes.filter(n=>n.beat>=92)).toEqual([{beat:95,lane:'right',kind:'tap'}])
  expect(feedback.at(-1)?.sound).toBe('hit_signoff_offline')
})

it('uses the same modern studios, reactions and lanes in the 12-channel medley',()=>{
  const chart=charts['final-remix']
  const {feedback}=replay(chart)
  expect([256,288,320,352].map(b=>chapterAt(chart,b))).toEqual(thirdSet)
  expect(new ChannelChat('ch11',false,true).lines.title).toBe(sceneTitles.ch11)
  expect(chapterAt(chart,436)).toBe('signoff')
  expect(chart.notes.find(n=>n.beat===436)?.lane).toBe('right')
  expect(feedback.filter(f=>[290,291,315,342,436].includes(f.beat)).map(f=>f.sound))
    .toEqual(['hit_ch10_buzz_o','hit_ch10_buzz_x','hit_ch10_launch','hit_ch11_high','hit_signoff_offline'])
  for(const f of feedback) expect(samplesFor('final-remix')).toContain(f.sound)
})

it('hydrates a sparse M4.5 save without losing records or the saved FINAL gate',()=>{
  const record={cleared:true,bestRank:'A',bestAccuracy:95,bestStreak:18,plays:3}
  const empty={cleared:false,bestRank:null,bestAccuracy:0,bestStreak:0,plays:0}
  const stages={ch04:record,'remix-2':record,'final-remix':record}
  const records=new Map([[UNLOCK_KEY,'false'],[SAVE_KEY,JSON.stringify({
    stages,byDifficulty:{normal:{ch04:record},hard:{'remix-2':record}},
    accidentFreeDays:9,unlocks:{ch05Mask:true},ch05MaskEnabled:false
  })]])
  const port={getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>{records.set(k,v)}}
  const store=new SaveStore(port)
  expect(store.state).toMatchObject({stages,accidentFreeDays:9})
  expect(store.state).not.toHaveProperty('unlocks')
  expect(store.state).not.toHaveProperty('ch05MaskEnabled')
  expect(store.isOpen('final-remix')).toBe(false)
  for(const key of thirdSet) {
    expect(store.isOpen(key)).toBe(true)
    for(const table of [store.state.stages,...Object.values(store.state.byDifficulty)]) expect(table[key]).toEqual(empty)
  }
  store.record('bongpang',{accuracy:100,best:60},'hard')
  const reloaded=new SaveStore(port)
  expect(reloaded.state.byDifficulty.hard).toMatchObject({'remix-2':record,bongpang:{bestRank:'S',plays:1}})
  expect(reloaded.state.byDifficulty.normal).toMatchObject({ch04:record,bongpang:empty})
  expect(reloaded.thirdSetClears).toBe(1)
  expect(reloaded.isOpen('final-remix')).toBe(false)
})

it('migrates old records, retaining both difficulties and an independent four-clear FINAL gate',()=>{
  const records=new Map([[SAVE_KEY,JSON.stringify({stages:{'final-remix':{cleared:true,plays:4,bestRank:'S'}}})]])
  const port={getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>{records.set(k,v)}}
  const store=new SaveStore(port)
  expect(store.finalRemixUnlocked).toBe(false)
  for(const [i,track] of thirdSet.entries()) {
    expect(store.thirdSetClears).toBe(i)
    expect(store.isOpen('final-remix')).toBe(false)
    for(const stats of Object.values(store.state.byDifficulty)) expect(stats[track].plays).toBe(0)
    store.record(track,{accuracy:73,best:4})
    store.record(track,{accuracy:100,best:counts[track]},i%2?'normal':'hard')
  }
  const loaded=new SaveStore(port)
  expect(loaded.thirdSetClears).toBe(4)
  expect(loaded.finalRemixUnlocked).toBe(true)
  expect(loaded.remix2Unlocked).toBe(false)
  expect(loaded.state.byDifficulty.normal.bongpang.cleared).toBe(false)
  expect(loaded.state.byDifficulty.hard.bongpang.cleared).toBe(true)
  expect(loaded.state.stages['final-remix'].plays).toBe(4)
})
