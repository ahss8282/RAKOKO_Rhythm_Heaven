import booth from '../stages/ch01_patterns.json'
import studio from '../stages/ch06_patterns.json'
import journal from '../stages/ch04_patterns.json'
import turret from '../stages/ch07_patterns.json'
import interview from '../stages/ch05_patterns.json'
import fortune from '../stages/ch03_patterns.json'
import bows from '../stages/sebae_patterns.json'
import bongpang from '../stages/bongpang_patterns.json'
import ch10 from '../stages/ch10_patterns.json'
import ch11 from '../stages/ch11_patterns.json'
import signoff from '../stages/signoff_patterns.json'
import type { Cue, Note, Pattern, Scene, Track } from './ChartLinter'
import banks from './banks.json'

interface Spec {
  title:string
  hint:string
  calls:Record<string,number[]>
  decks?:string[][]
  secondCalls?:Record<string,number[]>
  taps?:number[]
  rests?:number[]
  left?:number[]
  right?:number[]
}
type Section = string | {pattern:string; curtain?:boolean; finale?:boolean}
export const cycleSection=(s:Section)=>typeof s==='string'?{pattern:s}:s
interface Grid {
  bpm:number
  length:number
  sections:Section[]
  patterns:Record<string,Spec>
}
const grids={ch01:booth,ch06:studio,ch04:journal,ch07:turret,ch05:interview,ch03:fortune,sebae:bows,bongpang,ch10,ch11,signoff}
export type CycleTrack = keyof typeof grids
export const cycleGrid=(track:Track|Scene):Grid|undefined=>track in grids ? grids[track as CycleTrack] : undefined

// A tap owns one physical slot, even if the preceding slot was missed.
// Use the same order for the chart, practice, artwork and closing sound.
export function packingOrder(pattern:Pattern) {
  if(pattern==='cut') throw Error('Missing packing order')
  const order=bongpang.patterns[pattern]
  if(order.columns*order.rows!==order.taps.length) throw Error('Packing order does not fit its tray')
  return order
}

// The spoken direction is shared. Carry the visual identity with each cue,
// including shortened lessons, so seeks and remixes need no mutable cursor.
export function zodiacCard({name,zodiac}:Cue) {
  const id=fortune.signs.indexOf(zodiac??'')
  if(id<0) throw Error('Missing zodiac card '+name)
  const clutch=name.startsWith('cue_ch03_climb_')
  const rank=clutch?7:fortune.ranks[id]
  const expected=clutch?'cue_ch03_climb_'+zodiac:rank<=6?'cue_ch03_west_calm':'cue_ch03_east_calm'
  if(name!==expected) throw Error('Zodiac audio mismatch '+name)
  return {id,rank,animal:fortune.animals[id],sign:fortune.signs[id],clutch}
}

// Lessons use deck 1. The second occurrence of a phrase can vary the calls
// without changing any of the learned responses. Medleys choose explicitly.
export function cycleEvents(track:CycleTrack,pattern:Pattern,base:number,deck?:number) {
  const grid=cycleGrid(track)!
  const spec:Spec=track==='bongpang'?packingOrder(pattern):grid.patterns[pattern]
  const notes:Note[]=[], cues:Cue[]=[]
  for(const offset of spec.taps??[]) notes.push({beat:base+offset,kind:'tap'})
  for(const offset of spec.rests??[]) notes.push({beat:base+offset,kind:'rest'})
  for(const lane of ['left','right'] as const)
    for(const offset of spec[lane]??[]) notes.push({beat:base+offset,kind:'tap',lane})
  const previous=grid.sections[base/grid.length-1]
  const second=deck===undefined ? previous!==undefined && cycleSection(previous).pattern===pattern : deck===2
  const calls=second && spec.secondCalls ? spec.secondCalls : spec.calls
  for(const [name,times] of Object.entries(calls)) {
    if(!name.startsWith('cue_') || !banks[track].includes(name)) throw Error('Unknown cue '+name)
    for(const offset of times) {
      const cue:Cue={beat:base+offset,name:name as Cue['name']}
      if(track==='ch03') {
        cue.zodiac=spec.decks?.[Number(second)][offset/4]
        const {rank,clutch}=zodiacCard(cue)
        const lane=rank<=6 || clutch?'left':'right'
        if(!(clutch?[3,4]:[2]).every(gap=>spec[lane]?.includes(offset+gap)))
          throw Error('Zodiac direction disagrees with chart '+name)
      }
      cues.push(cue)
    }
  }
  notes.sort((a,b)=>a.beat-b.beat)
  cues.sort((a,b)=>a.beat-b.beat)
  return {notes,cues}
}
