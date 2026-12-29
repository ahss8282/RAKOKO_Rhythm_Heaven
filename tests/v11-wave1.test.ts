import { afterEach, expect, it, vi } from 'vitest'
import { gradeThresholds, Judgement, rankThresholds, type Difficulty } from '../src/engine/Judgement'
import { rankFor, SaveStore, SKIP_PRACTICE_KEY } from '../src/engine/SaveStore'
import { ChzzkShell } from '../src/ui/ChzzkShell'
import { charts } from '../src/stages/Session'
import { resultView } from '../src/ui/ResultView'

afterEach(()=>vi.unstubAllGlobals())

it('starts with practice enabled and remembers both states of the Hub auto-skip switch',()=>{
  const data=new Map<string,string>()
  vi.stubGlobal('localStorage',{getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,value:string)=>data.set(key,value)})
  vi.stubGlobal('location',{search:''})
  vi.stubGlobal('window',{clearTimeout:vi.fn(),clearInterval:vi.fn()})
  const load=()=>{
    const skip={checked:false,onchange:vi.fn()}
    vi.stubGlobal('document',{hidden:true,body:{dataset:{}},addEventListener:vi.fn(),
      querySelectorAll:()=>[],querySelector:()=>({classList:{toggle:vi.fn()}}),
      getElementById:(id:string)=>id==='skipPractice'?skip:{setAttribute:vi.fn()}})
    const shell=new ChzzkShell(new SaveStore())
    return {shell,skip}
  }
  expect(SKIP_PRACTICE_KEY).toBe('rakoko.skipPractice')
  let view=load()
  expect(data.has(SKIP_PRACTICE_KEY)).toBe(false)
  for(const enabled of [true,false]) {
    expect(view.skip.checked).toBe(!enabled)
    expect(view.shell.skipPractice).toBe(!enabled)
    view.skip.checked=enabled
    view.skip.onchange()
    expect(data.get(SKIP_PRACTICE_KEY)).toBe(String(enabled))
    expect(view.shell.skipPractice).toBe(enabled)
    view=load()
    expect(view.skip.checked).toBe(enabled)
    expect(view.shell.skipPractice).toBe(enabled)
  }
})

it('uses the same rank thresholds for grading and saves',()=>{
  expect(rankThresholds).toEqual({S:98,A:90})
  for(const [difficulty,B] of [['normal',75],['hard',85]] as const) {
    expect(gradeThresholds(difficulty)).toEqual({B,A:90,S:98})
    expect([B-.01,B,89.99,90,97.99,98].map(score=>rankFor(score,difficulty))).toEqual(['C','B','B','A','A','S'])
  }
})

function report(difficulty:Difficulty,early:number,late:number,miss=0) {
  const element={innerHTML:''}
  vi.stubGlobal('document',{getElementById:()=>element,querySelectorAll:()=>[]})
  // A 39-tap run on the shipped shrine grid, with signed real input errors.
  const chart={...charts.ch02,notes:charts.ch02.notes.filter(n=>n.kind==='tap').slice(0,39)}
  const judge=new Judgement(chart,difficulty)
  const error=difficulty==='hard'?.04:.1
  judge.times.slice(0,39-miss).forEach((time,i)=>judge.input(time+(i<early?-error:i<early+late?error:0),true))
  judge.advance(Infinity)
  const result=new SaveStore().record(chart.track,judge.score(),difficulty)
  resultView(judge,result,vi.fn(),vi.fn())
  return element.innerHTML
}

it('attributes percentage points, early/late Goods and the next hard threshold',()=>{
  const c=report('hard',8,4)
  expect(c).toContain('84.62<b>%')
  expect(c).toContain('Good ×50%</span><strong>12</strong>')
  expect(c).toContain('Good 12회 −15.38%p')
  expect(c).toContain('빠름 8 · 늦음 4')
  expect(c).toContain('통과까지 +0.38%p')
  expect(c).toContain('--b:85%;--a:90%;--s:98%;--score:84.62%')
  const b=report('hard',5,3)
  expect(b).toContain('Good 8회 −10.26%p')
  expect(b).toContain('A까지 +0.26%p')
})

it('uses normal weights for a mixed A and retains timing feedback at S',()=>{
  const a=report('normal',1,2,1)
  for(const value of ['Perfect ×100%','Good ×65%','Miss ×0%','Good 3회 −2.69%p','Miss 1회 −2.56%p',
    'S까지 +3.26%p','B 75%','A 90%','S 98%']) expect(a).toContain(value)
  const s=report('normal',0,1)
  expect(s).toContain('최고 등급 달성!')
  expect(s).toContain('빠름 0 · 늦음 1')
  expect(s).not.toContain('까지 +')
})
