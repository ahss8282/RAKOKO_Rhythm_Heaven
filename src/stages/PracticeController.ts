import { lintPractice, type Chart, type Chapter } from '../engine/ChartLinter'
import { ch01Steps } from './ch01_onair'
import { ch04Steps } from './ch04_ecology'
import { ch07Steps } from './ch07_turret'
import { ch05Steps, ch03Steps, sebaeSteps } from './Part2'
import { bongpangSteps, ch10Steps, ch11Steps, signoffSteps } from './Part3'
import { cleared, type Verdict } from '../engine/Judgement'
import { TempoMap } from '../engine/TempoMap'
import { spellPractice } from './ch02_spell'
import { ch06Steps } from './ch06_npose'
import { Reactions } from './Reactions'

export interface PracticeStep {
  title:string
  hint:string
  chart:Chart
  requiredClears:number
}

export const practiceSteps: Record<Chapter, PracticeStep[]> = {
  ch01:ch01Steps, ch04:ch04Steps, ch07:ch07Steps,
  ch05:ch05Steps, ch03:ch03Steps, sebae:sebaeSteps,
  bongpang:bongpangSteps, ch10:ch10Steps, ch11:ch11Steps, signoff:signoffSteps,
  ch02:[
    { requiredClears:2, title:'기본 주문', hint:'종 두 번을 듣고 키몽이가 쏙 올라올 때마다 A!', chart:spellPractice('A') },
    { requiredClears:2, title:'크리스탈 오닉스', hint:'오닉스 세 번 → 한 박 쉬고 → A 세 번!', chart:spellPractice('B') },
    { requiredClears:2, title:'수줍은 엇박', hint:'두 번째는 반 박자 늦게! 먼저 듣고 똑같이 따라 해요', chart:spellPractice('C') },
  ],
  ch06:ch06Steps
}

// Use the same verdict-to-timbre mapping as a perfect player. Rests are silent.
export function demonstration(chart:Chart) {
  const map=new TempoMap(chart.tempo), reactions=new Reactions(chart)
  return chart.notes.flatMap(({beat,kind,lane},index)=>{
    if(kind==='rest') return []
    const sec=map.beatToSec(beat)
    const row:Verdict={index,kind,sec,grade:'Perfect',deltaMs:0,lane}
    const {sound,clear}=reactions.respond(row,sec)
    return [{row,sound,clear}]
  })
}

export type PracticeOutcome = 'listen'|'retry'|'again'|'step'|'graduate'

export class PracticeController {
  index=0
  consecutive=0
  failures=0
  mode:'listen'|'try'|'assist'='listen'
  held=false

  constructor(readonly steps:readonly PracticeStep[]) {
    for(const {chart,requiredClears} of steps) {
      const errors=lintPractice(chart)
      if(errors.length) throw Error(errors.join(', '))
      if(!Number.isInteger(requiredClears) || requiredClears<1) throw Error('Invalid clear target')
    }
  }
  get step() {return this.steps[this.index]}
  get demo() {return this.mode!=='try'}
  get rescue() {return this.failures>=3}

  progress(rows:readonly Verdict[]) {
    return this.consecutive+Number(!this.demo && cleared(this.step.chart,rows))
  }

  assist(held:boolean,rows:readonly Verdict[]=[]) {
    this.held=held
    // A press after the last successful tap belongs to the next cycle.
    if(held && this.progress(rows)===this.consecutive) this.mode='assist'
  }

  outcome(rows:readonly Verdict[]):PracticeOutcome {
    if(this.demo) return 'listen'
    const progress=this.progress(rows)
    if(progress===this.consecutive) return 'retry'
    if(progress<this.step.requiredClears) return 'again'
    return this.index===this.steps.length-1?'graduate':'step'
  }

  finish(rows:readonly Verdict[]):PracticeOutcome {
    const outcome=this.outcome(rows)
    if(outcome==='listen') {
      this.mode=this.held?'assist':'try'
    } else if(outcome==='retry') {
      this.consecutive=0
      this.failures++
    } else {
      this.failures=0
      this.consecutive++
      if(outcome==='step') {
        this.index++
        this.consecutive=0
        this.mode=this.held?'assist':'listen'
      } else if(outcome==='again' && this.held) this.mode='assist'
    }
    return outcome
  }
}
