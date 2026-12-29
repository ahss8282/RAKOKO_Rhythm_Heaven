import { gradeThresholds, type Difficulty } from './Judgement'
import { firstSet, secondSet, thirdSet, hubTracks, type HubTrack, type Track } from './ChartLinter'

export const SAVE_KEY='rakoko_rhythm_save_v1'
export const UNLOCK_KEY='rakoko.unlockAll'
export const SKIP_PRACTICE_KEY='rakoko.skipPractice'
export const FPS60_KEY='rakoko.fps60'
const ranks=['S','A','B','C'] as const
export type Rank=typeof ranks[number]
export interface StageStats {
  cleared:boolean
  bestRank:Rank|null
  bestAccuracy:number
  bestStreak:number
  plays:number
}
interface Save {
  stages:Record<HubTrack,StageStats>
  byDifficulty:Record<Difficulty, Record<HubTrack,StageStats>>
  accidentFreeDays:number
}
type StoragePort=Pick<Storage,'getItem'|'setItem'>
export const preferences:StoragePort={
  getItem(key) {try {return localStorage.getItem(key)} catch {return null}},
  setItem(key,value) {try {localStorage.setItem(key,value)} catch { /* Session remains playable. */ }}
}

export function rankFor(accuracy:number, difficulty:Difficulty='normal'):Rank {
  const {S,A,B}=gradeThresholds(difficulty)
  return accuracy>=S?'S':accuracy>=A?'A':accuracy>=B?'B':'C'
}
const count=(v:number)=>Number.isSafeInteger(v) && v>=0?v:0

function restore(storage:StoragePort):Save {
  let raw:Partial<Save>={}
  try {
    const data=storage.getItem(SAVE_KEY)
    raw=data?JSON.parse(data)??{}:{accidentFreeDays:Number(storage.getItem('rakoko.days'))}
  } catch { /* Blocked storage or corrupt JSON. */ }
  const readStages=(source?:Save['stages'])=>{
    const stages={} as Save['stages']
    for(const key of Object.keys(hubTracks) as HubTrack[]) {
      const item=source?.[key]
      stages[key]={
        cleared:item?.cleared===true,
        bestRank:item?.bestRank && ranks.includes(item.bestRank)?item.bestRank:null,
        bestAccuracy:Number.isFinite(item?.bestAccuracy)?Math.min(100,Math.max(0,item!.bestAccuracy)):0,
        bestStreak:count(item?.bestStreak??0),plays:count(item?.plays??0)
      }
    }
    return stages
  }
  // Legacy scores did not record the difficulty of the winning run.
  const stages=readStages(raw.stages)
  const byDifficulty={
    normal:readStages(raw.byDifficulty?.normal??raw.stages),
    hard:readStages(raw.byDifficulty?.hard)
  }
  // Read only current fields. Old v1 cosmetic preferences expire on the next save.
  return {stages,byDifficulty,accidentFreeDays:count(raw.accidentFreeDays??0)}
}

export class SaveStore {
  readonly state:Save
  get allClear() {return Object.values(this.state.stages).every(stage=>stage.cleared)}
  unlockAll=false
  get setClears() {return firstSet.filter(id=>this.state.stages[id].cleared).length}
  get remixUnlocked() {return this.unlockAll || this.setClears===firstSet.length}
  get secondSetClears() {return secondSet.filter(id=>this.state.stages[id].cleared).length}
  get remix2Unlocked() {return this.unlockAll || this.secondSetClears===secondSet.length}
  get thirdSetClears() {return thirdSet.filter(id=>this.state.stages[id].cleared).length}
  get finalRemixUnlocked() {return this.unlockAll || this.thirdSetClears===thirdSet.length}
  isOpen(track:Track) {
    return track==='remix-1'?this.remixUnlocked:track==='remix-2'?this.remix2Unlocked:
      track==='final-remix'?this.finalRemixUnlocked:true
  }
  constructor(private storage:StoragePort=preferences) {
    this.state=restore(storage)
    try {this.unlockAll=storage.getItem(UNLOCK_KEY)==='true'} catch { /* In-memory defaults */ }
  }
  setUnlockAll(value:boolean) {
    this.unlockAll=value
    try {this.storage.setItem(UNLOCK_KEY,String(value))} catch { /* In-memory preference */ }
  }
  private persist() {
    try {this.storage.setItem(SAVE_KEY,JSON.stringify(this.state))} catch { /* Retain in memory. */ }
  }
  record(track:Track,{accuracy,best}:{accuracy:number;best:number}, difficulty:Difficulty='normal') {
    const rank=rankFor(accuracy,difficulty), clear=rank!=='C'
    if(track!=='m1-transition') {
      for(const stats of [this.state.stages[track],this.state.byDifficulty[difficulty][track]]) {
        stats.plays++
        stats.cleared ||= clear
        stats.bestStreak=Math.max(stats.bestStreak,best)
        stats.bestAccuracy=Math.max(stats.bestAccuracy,accuracy)
        if(!stats.bestRank || ranks.indexOf(rank)<ranks.indexOf(stats.bestRank)) stats.bestRank=rank
      }
      this.state.accidentFreeDays=clear?this.state.accidentFreeDays+1:0
      this.persist()
    }
    return {rank,clear,days:this.state.accidentFreeDays}
  }
}
export type RunResult=ReturnType<SaveStore['record']>
