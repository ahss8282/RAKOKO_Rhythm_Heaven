import studioGrid from '../stages/ch06_patterns.json'
import setGrid from '../stages/remix1_patterns.json'
import secondGrid from '../stages/remix2_patterns.json'
import finalGrid from '../stages/final_patterns.json'
import banks from './banks.json'
import { cycleEvents, cycleGrid, cycleSection, type CycleTrack } from './CycleGrid'
import { onGrid, TempoMap, type TempoPoint } from './TempoMap'

export const LOCK_SECONDS = .12
export const channels = {
  ch01:'아직 나오시면 안 됩니다!', ch02:'폐기된 주문입니다', ch04:'키몽이 생태조사',
  ch06:'분명히 N포즈입니다', ch07:'터렛 두 개 남았어요!',
  ch05:'저 오늘 처음 왔어요', ch03:'곤방요루! 서부 막차', sebae:'세배는 한 번만!',
  bongpang:'봉팡! 애들 대학 보내야 돼요', ch10:'도전! 기특벨', ch11:'통통! 짐볼 노래방', signoff:'잠깐! 방종 민원입니다'
}
export type Chapter = keyof typeof channels
export const firstSet=['ch01','ch02','ch06','ch04'] as const
export const secondSet=['ch07','ch05','ch03','sebae'] as const
export const thirdSet=['bongpang','ch10','ch11','signoff'] as const
export const isThirdSet=(id:string):id is typeof thirdSet[number]=>thirdSet.some(track=>track===id)
export const hubTracks = {...channels, 'remix-1':'REMIX 1 · 1부 종합', 'remix-2':'REMIX 2 · 2부 종합', 'final-remix':'FINAL REMIX · 최종 종합'}
export type HubTrack = keyof typeof hubTracks
export type Track = HubTrack | 'm1-transition'
export const cameoTitles = {
  ch08:'함마야, 너는 몇 명이니?',
  ch09:'주유소 두 곳, 차량 0대', ch10:channels.ch10, ch11:channels.ch11
}
// Original guest IDs remain available for archived replay logs.
export const finalCameos={...cameoTitles,ch03:channels.ch03,ch05:channels.ch05}
export type Cameo = keyof typeof finalCameos
export const sceneTitles = {...cameoTitles,...channels, fever:finalGrid.feverTitle, ch12:channels.signoff}
export const encoreTitle='무사고 1일 차 달성! · '+finalGrid.farewell
export type Scene = keyof typeof sceneTitles
export const displayOrder=[...firstSet,...secondSet,...thirdSet] as const
export const finalOrder=[...displayOrder,'fever','signoff'] as const
export const sectionBeats=finalGrid.sectionBars*4
export const finalSection=(beat:number)=>Math.min(finalOrder.length-1,Math.max(0,Math.floor(beat/sectionBeats)))
export function stageWindow(track:Track,index=0):readonly Chapter[] {
  if(track==='final-remix') return finalOrder.slice(index,index+2).map(id=>id==='fever'?'ch01':id)
  if(track==='remix-1') return firstSet
  if(track==='remix-2') return secondSet
  if(track==='m1-transition') return ['ch02','ch06']
  return [track]
}
export const channelCode=(scene:Scene)=>scene==='fever'?'FEVER LIVE':scene==='ch08'||scene==='ch09'?'CAMEO':
  scene==='ch12'?'CH.12':'CH.'+String(displayOrder.indexOf(scene)+1).padStart(2,'0')
type SetTrack='remix-1'|'remix-2'
export const isRemix=(track:Track):track is SetTrack|'final-remix'=>track==='final-remix'||track==='remix-1'||track==='remix-2'
export const isTwoButton=(track:Track|Scene)=>track==='ch04'||track==='ch07'||track==='ch03'||
  track==='ch05'||track==='ch10'||track==='signoff'||track==='final-remix'||track==='remix-1'||track==='remix-2'
export type Lane = 'any'|'left'|'right'
export type NoteKind = 'tap' | 'rest' | 'hold_start' | 'hold_release'
export type CueName = 'cue_ch02_bell_1' | 'cue_ch02_bell_2' | 'cue_ch02_onyx' | 'cue_ch02_shy' | 'cue_ch02_hush'
  | 'anchor_ch02_tick'
  | `cue_${CycleTrack|Cameo|'ch12'}_${string}` | 'cue_cameo_snap' | 'sfx_ch12_crt_off'
export interface Note { beat: number; kind: NoteKind; minGapMs?: number; lane?:Lane }
export interface Cue { beat: number; name: CueName; gain?: number; zodiac?: string }
export interface Transition { beat: number; sound: string; gain?: number }
export type Pattern = 'A' | 'B' | 'C' | 'cut'
export interface Phrase { beat: number; pattern: Pattern; length: number; curtain?: boolean; finale?: boolean }
export interface Chart {
  track: Track
  length: number
  tempo: TempoPoint[]
  notes: Note[]
  cues: Cue[]
  transitions?: Transition[]
  cuts: number[]
  // Opening chapter followed by one destination per cut for medleys.
  chapterOrder?: readonly Scene[]
  phrases: Phrase[]
}

// Shared by preloading and validation. Keep the chapter banks limited to
// gameplay sounds, including when FINAL combines every chapter.
const drumStages:readonly Track[]=['ch04','ch07','ch05','bongpang','ch06','signoff']
export function transitionSamplesFor(track:Track) {
  return banks.transitions.filter(sound=>{
    if(track==='remix-1') return sound==='trn_channel_zap' || sound==='trn_cymbal_rise'
    if(track==='remix-2') return sound==='trn_channel_zap'
    return drumStages.includes(track) && sound==='trn_drum_fill'
  })
}

const transitionOrder:readonly Scene[]=['ch02','ch06']
export function chapterAt(chart:Chart, beat:number):Scene {
  if(!chart.chapterOrder && chart.track!=='m1-transition' && !isRemix(chart.track)) return chart.track
  const order=chart.chapterOrder??transitionOrder
  let i=0
  while(i<chart.cuts.length && beat>=chart.cuts[i]) i++
  return order[i]
}

// Fever changes presentation only. Input and audio still belong to the chapter.
const sets={
  'remix-1':{grid:setGrid,members:firstSet,fever:setGrid.sections.find(s=>s.fever)!.beat},
  'remix-2':{grid:secondGrid,members:secondSet,fever:secondGrid.sections.find(s=>s.fever)!.beat}
}
export const remixBars=(track:SetTrack|'final-remix')=>track==='final-remix'?finalGrid.bars:sets[track].grid.bars
export const setFever=(chart:Chart,beat:number)=>(chart.track==='remix-1'||chart.track==='remix-2') &&
  beat>=sets[chart.track].fever && beat<chart.length
export function lintSetRemix(track:SetTrack|Chart,allowed?:readonly Scene[]):string[] {
  const id=typeof track==='string'?track:track.track
  if(id!=='remix-1' && id!=='remix-2') return ['Expected a set remix']
  const {grid,members}=sets[id]
  const order=typeof track==='string'?grid.sections.map(s=>s.channel):track.chapterOrder
  const subset=new Set<string>(members.filter(ch=>!allowed || allowed.includes(ch)))
  const errors:string[]=[]
  if(!order?.length || order.some(ch=>!subset.has(ch)) || grid.sections.some(s=>!subset.has(s.channel)))
    errors.push('Chapter outside remix set')
  if(typeof track!=='string' && track.cues.some(c=>{
    const ch=chapterAt(track,c.beat)
    return !subset.has(ch) || !/^(cue|anchor)_/.test(c.name) || !banks[ch as Chapter].includes(c.name)
  })) errors.push('Cue outside remix chapter')
  return errors
}

// A native practice loop must land on an exact 48 kHz sample at every beat.
export const supportedBpms = [100,120,125,128,144,150,160,180] as const
function validTempo({track,tempo}:Chart) {
  if(tempo.length!==1 || tempo[0].beat!==0) return false
  const {bpm}=tempo[0]
  return isRemix(track) || track==='m1-transition' ? bpm===150 :
    supportedBpms.some(value=>value===bpm) && (48000*60)%bpm===0
}

export function lintChart(chart: Chart): string[] {
  const errors: string[] = []
  let map: TempoMap
  try { map = new TempoMap(chart.tempo) } catch (error) { return [String(error)] }
  if(!validTempo(chart)) errors.push('Unsupported BPM for '+chart.track)
  const edges = [0, ...chart.cuts, chart.length]
  if(chart.chapterOrder && (chart.chapterOrder.length!==chart.cuts.length+1 ||
    chart.chapterOrder.some(chapter=>!Object.hasOwn(sceneTitles,chapter)))) errors.push('Invalid chapter order')
  if(isRemix(chart.track)) {
    const final=chart.track==='final-remix'
    const grid=chart.track==='final-remix'?finalGrid:sets[chart.track].grid
    if(!final) errors.push(...lintSetRemix(chart))
    if(final) {
      const {blackout,click,cover}=finalGrid.closing
      const last=chart.notes.at(-1)
      if(sectionBeats!==32 || edges.length!==finalOrder.length+1 || edges.some((b,i)=>b!==i*sectionBeats)
        || finalOrder.some((id,i)=>chart.chapterOrder?.[i]!==id)) errors.push('Invalid FINAL route')
      if(last?.beat!==cover || last.lane!=='right' || last.kind!=='tap' ||
        chart.notes.some(n=>n.beat>blackout-2 && n!==last) ||
        chart.cues.at(-2)?.beat!==blackout || chart.cues.at(-2)?.name!=='sfx_ch12_crt_off' ||
        chart.cues.at(-1)?.beat!==click || chart.cues.at(-1)?.name!=='cue_ch12_mic_click')
        errors.push('Invalid CRT ending')
      for(const [i,c] of chart.cues.entries()) {
        const scene=chapterAt(chart,c.beat)
        const id=scene==='fever'?'ch01':scene
        const valid=c.beat>=blackout ? c.beat===blackout && c.name==='sfx_ch12_crt_off' ||
          c.beat===click && c.name==='cue_ch12_mic_click' :
          /^(cue|anchor)_/.test(c.name) && banks[id as Chapter]?.includes(c.name)
        if(!valid || chart.cues[i-1]?.beat===c.beat) errors.push('Invalid FINAL cue at '+c.beat)
      }
      let cursor=0
      for(const p of chart.phrases) {
        if(p.beat!==cursor || p.length<=0 || chart.cuts.some(c=>c>cursor && c<p.beat+p.length))
          errors.push('Invalid FINAL phrase at '+p.beat)
        cursor=p.beat+p.length
      }
      if(cursor!==chart.length) errors.push('Incomplete FINAL phrases')
    }
    if(chart.length!==grid.bars*4 || grid.bpm!==150 ||
      edges.length!==grid.sections.length+1 || grid.sections.some(({beat,channel},i)=>
        beat!==edges[i] || channel!==chart.chapterOrder?.[i])) errors.push(final?'Invalid final timeline':'Invalid set timeline')
    if(chart.notes.some((n,i)=>!['tap','rest'].includes(n.kind) || chart.notes[i-1]?.beat===n.beat))
      errors.push('Unique taps and rests only in remix')
    for(const [i,start] of edges.slice(0,-1).entries()) {
      if(!chart.cues.some(c=>c.beat===start && c.name.startsWith('cue_') && c.name!=='cue_cameo_snap') ||
         !chart.notes.some(n=>n.kind==='tap' && n.beat>=start+2 && n.beat<edges[i+1]))
        errors.push('Missing call or response at '+start)
    }
    if(chart.notes.some(n=>n.beat<2 || chart.cuts.some(c=>Math.abs(c-n.beat)<2)))
      errors.push('Final transition requires a two-beat buffer on both sides')
  }
  if (!Number.isFinite(chart.length) || chart.length < 4 || chart.tempo.at(-1)!.beat >= chart.length) errors.push('Bad duration')
  for (let i = 1; i < edges.length; i++) {
    if (chart.cuts.length && edges[i] - edges[i-1] < 8) errors.push('Cut shorter than 2 bars')
  }
  const transitions=chart.transitions??[]
  for (const seq of [chart.notes, chart.cues, transitions, chart.phrases, chart.cuts.map(beat => ({ beat }))]) {
    let last = -1
    for (const { beat } of seq) {
      if (beat < last || beat < 0 || beat >= chart.length || !onGrid(beat))
        errors.push('Unsorted or invalid event at ' + beat)
      last = beat
    }
  }
  for(const {beat,lane='any'} of chart.notes) {
    if(isTwoButton(chapterAt(chart,beat)) ? lane!=='left' && lane!=='right' : lane!=='any')
      errors.push('Invalid lane at '+beat)
  }
  function checkCycle(track:CycleTrack,pattern:Pattern,base:number,length:number) {
    const expected=cycleEvents(track,pattern,base)
    const within=({beat}:{beat:number})=>beat>=base && beat<base+length
    const notes=chart.notes.filter(within), cues=chart.cues.filter(within)
    if(track==='ch06') for(const n of notes) {
      if(n.kind!=='tap') errors.push('Tap only at '+n.beat)
      if(!Number.isInteger(n.beat)) errors.push('Off quarter at '+n.beat)
      if(cues.some(c=>c.beat===n.beat)) errors.push('Input during listen beat '+n.beat)
      if(n.beat<base+2 || n.beat>base+14) errors.push('Outside studio buffer at '+n.beat)
    }
    if(notes.length!==expected.notes.length || notes.some((n,j)=>{
      const ref=expected.notes[j]
      return n.beat!==ref.beat || n.kind!==ref.kind || (n.lane??'any')!==(ref.lane??'any') ||
        notes[j-1]?.beat===n.beat || cues.some(c=>c.beat===n.beat)
    })) errors.push('Invalid tap/rest timing or lane at '+base)
    if(cues.length!==expected.cues.length || cues.some((c,j)=>
      c.beat!==expected.cues[j].beat || c.name!==expected.cues[j].name || c.zodiac!==expected.cues[j].zodiac ||
      cues[j-1]?.beat===c.beat)) errors.push('Invalid calls at '+base)
  }
  const grid=cycleGrid(chart.track)
  if(grid) {
    const {length,sections,patterns}=grid
    if(length!==PRACTICE_BEATS ||
       chart.cuts.length || chart.length!==chart.phrases.length*length ||
       (chart.length!==length && chart.length!==length*sections.length)) errors.push('Invalid 16-beat cycle grid')
    for(const n of chart.notes)
      if(n.kind!=='tap' && (n.kind!=='rest' || isTwoButton(chart.track))) errors.push('Invalid tap/rest at '+n.beat)
    chart.phrases.forEach((p,i)=>{
      const base=i*length
      const section=chart.length===length?{pattern:p.pattern}:sections[i] && cycleSection(sections[i])
      if(!Object.hasOwn(patterns,p.pattern) || p.beat!==base || p.length!==length ||
        !section || section.pattern!==p.pattern || !!section.curtain!==!!p.curtain || !!section.finale!==!!p.finale) {
        errors.push('Invalid pattern at '+base)
        return
      }
      checkCycle(chart.track as CycleTrack,p.pattern,base,length)
    })
  }
  const hits = chart.notes.filter(n => n.kind !== 'rest')
  const fills=transitionSamplesFor(chart.track)
  for(const [i,{beat,sound,gain}] of transitions.entries()) {
    if(!fills.includes(sound)) errors.push('Unprepared transition '+sound)
    if(gain!==undefined && !(gain>0 && gain<=1)) errors.push('Invalid transition gain at '+beat)
    if(hits.some(n=>Math.abs(n.beat-beat)<=.35+1e-7))
      errors.push('Transition near input at '+beat)
    if(chart.cues.some(c=>Math.abs(c.beat-beat)<=.35+1e-7) || transitions[i-1]?.beat===beat)
      errors.push('Transition overlaps another sound at '+beat)
    if((chart.track==='signoff' && beat>=chart.length-4) ||
       (chart.track==='final-remix' && beat>=finalGrid.closing.blackout && beat<finalGrid.closing.cover))
      errors.push('Transition in blackout at '+beat)
    const next=Math.floor(beat)+1
    const change=isRemix(chart.track) ? chart.cuts.includes(next) :
      chart.phrases.some((p,j)=>j>0 && p.beat===next && p.pattern!==chart.phrases[j-1].pattern)
    if(!change) errors.push('Transition outside a change at '+beat)
  }
  let held = false, previous = -Infinity
  for (const n of hits) {
    if (n.beat === previous) errors.push('Duplicate input at ' + n.beat)
    if ((n.kind === 'hold_release') !== held) errors.push('Unpaired hold at ' + n.beat)
    if (n.kind === 'hold_release' && chart.cuts.some(c => c > previous && c <= n.beat))
      errors.push('Hold crosses cut')
    if (n.kind === 'tap' && n.beat - previous < 1 && hits.find(v => v.beat === previous)?.kind === 'hold_release')
      errors.push('Hold release cooldown under one beat')
    held = n.kind === 'hold_start'
    previous = n.beat
  }
  if (held) errors.push('Unclosed hold')
  // The QA splice carries the entire show. Remixes use just the visible lessons.
  if(chart.track==='m1-transition' || chart.track==='remix-1' || chart.track==='final-remix') {
    const {length,sections}=studioGrid
    const splice=chart.track==='m1-transition'
    if(splice && (chart.cuts.length!==1 || chart.cuts[0]!==16 || chart.length!==16+length*sections.length ||
       chart.notes.some(n=>n.kind!=='tap')))
      errors.push('Expected one studio cut at beat 16 and a complete calibration show')
    const expected=splice?sections.map((s,i)=>({...s,beat:16+i*length})):
      (chart.track==='remix-1'?setGrid:finalGrid).sections.filter(s=>s.channel==='ch06').flatMap(s=>
        s.patterns!.map((pattern,i)=>({beat:s.beat+i*length,pattern,curtain:false,finale:false})))
    const phrases=chart.phrases.filter(p=>chapterAt(chart,p.beat)==='ch06')
    if(phrases.length!==expected.length) errors.push('Incomplete calibration cycle')
    expected.forEach((section,i)=>{
      const p=phrases[i]
      if(!p || p.beat!==section.beat || p.length!==length || p.pattern!==section.pattern ||
         !!p.curtain!==!!section.curtain || !!p.finale!==!!section.finale)
        errors.push('Invalid calibration at '+section.beat)
      else checkCycle('ch06',p.pattern,p.beat,length)
    })
  }
  for (const [i, cut] of chart.cuts.entries()) {
    if (i && map.beatToSec(cut) - map.beatToSec(chart.cuts[i-1]) <= 2 * LOCK_SECONDS)
      errors.push('Overlapping ownership boundaries')
    const pre = hits.filter(n => n.beat < cut).at(-1)?.beat ?? -Infinity
    const post = hits.find(n => n.beat >= cut)?.beat ?? Infinity
    if (cut - pre < 2 || post - cut < 1 || post - pre < 3)
      errors.push('Transition safety requires two beats before and one beat after')
    if (post - pre < 2) errors.push('Cross-transition spacing under two beats')
    if (hits.some(n => Math.abs(map.beatToSec(n.beat) - map.beatToSec(cut)) <= LOCK_SECONDS))
      errors.push('Hit inside ownership boundary')
  }
  return errors
}

export function checked(chart: Chart) {
  const errors = lintChart(chart)
  if (errors.length) throw Error(errors.join(', '))
  return chart
}

export const PRACTICE_BEATS = 16
export function lintPractice(chart:Chart) {
  return chart.length>0 && PRACTICE_BEATS%chart.length===0 && (!cycleGrid(chart.track) || chart.length===PRACTICE_BEATS)
    && validTempo(chart)
    ? [] : ['Practice must divide the 16-beat loop at a supported BPM']
}

export function lintOnboarding(steps: readonly { chart: Chart }[], main: Chart): string[] {
  function skills(chart:Chart) {
    const patterns=chart.phrases.map(p=>p.pattern)
    return new Set([...patterns,...chart.notes.map(n=>n.kind),...chart.notes.map(n=>n.lane??'any')])
  }
  const taught=new Set(steps.flatMap(s=>[...skills(s.chart)]))
  return steps.flatMap(({chart})=>chart.track!==main.track ? ['Wrong practice channel'] :
    chart.tempo[0]?.bpm!==main.tempo[0]?.bpm ? ['Wrong practice BPM'] : [...lintPractice(chart),...lintChart(chart)])
    .concat([...skills(main)].filter(key=>!taught.has(key)).map(key=>'Missing practice: '+key))
}
