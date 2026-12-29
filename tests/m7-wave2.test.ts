import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { stageWindow, type Chart } from '../src/engine/ChartLinter'
import { zodiacCard } from '../src/engine/CycleGrid'
import { charts } from '../src/stages/Session'
import { cameraTake } from '../src/stages/Booth'
import { defense } from '../src/stages/ch07_turret'
import { forecast } from '../src/stages/Fortune'
import { bowPose } from '../src/stages/NewYear'
import { phraseAt, phrasesIn, Reactions } from '../src/stages/Reactions'
import { practiceSteps } from '../src/stages/PracticeController'
import type { Frame } from '../src/stages/StageRenderer'

const read=(file:string)=>readFileSync(file,'utf8')
function shot(chart:Chart,beat:number,fail:number[]=[]):Frame {
  const reactions=new Reactions(chart)
  chart.notes.forEach(({kind,beat:at,lane},index)=>{
    const miss=fail.includes(at)
    if(beat<at || (kind==='rest' && !miss)) return
    reactions.respond({index,kind,sec:at*60/chart.tempo[0].bpm,grade:miss?'Miss':'Perfect',deltaMs:0,lane},at*60/chart.tempo[0].bpm)
  })
  return {chart,beat,sec:beat*60/chart.tempo[0].bpm,combo:reactions.streak,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity,reactions}
}

it('uses complete stage-specific cels and retires the talisman cover',()=>{
  for(const [stage,sheet] of [['Booth','ch01-debut'],['Fortune','ch03-presenter'],['NewYear','ch08-sebae']]) {
    const source=read('src/stages/'+stage+'.ts')
    expect(source).not.toMatch(/\b(?:npose|cast|onyx|shy)\b/)
    expect(source).toContain(sheet+'/')
  }
  const pack=read('scripts/pack-assets.py')
  expect(pack).not.toContain('pose("cast")')
  expect(pack).toContain('bg.actor(presenter["west_present"]')
  expect(pack).toContain('bg.actor(bows["hands_together"]')
  expect(createHash('sha256').update(readFileSync('public/assets/ch-03.webp')).digest('hex'))
    .not.toBe('79c46e4ee74590fdb47a0116e2e283e2dc1e2e23ded21c561dfb9af7f4dbcba8')
  expect(read('index.html')).toContain('src="%BASE_URL%assets/avatar-debut.webp"')
  for(const [sheet,count] of Object.entries({'ch01-debut':4,'ch03-presenter':5,'zodiac-kimong':40,'ch08-sebae':8})) {
    const atlas=JSON.parse(read('public/assets/'+sheet+'.json'))
    expect(Object.keys(atlas.frames)).toHaveLength(count)
    expect(atlas.padding).toBe(4)
  }
  expect(stageWindow('final-remix',6)).toEqual(['ch03','sebae'])
  expect(stageWindow('final-remix',8)).not.toContain('ch03')
})

it('only reveals after a judgment, recovers a violated rest before beat four and distinguishes late taps',()=>{
  const phase=(beat:number,miss:number[]=[])=>cameraTake(shot(charts.ch01,beat,miss)).phase
  expect(phase(2.9)).toBe('locked')
  expect(phase(3.1)).toBe('greet')
  expect(phase(3.6,[3])).toBe('late')
  for(const rest of [35,43,51,59]) {
    expect(phase(rest-.25)).toBe('peek')
    expect(phase(rest+.1)).toBe('locked')
    expect([0,.4,.7,.89,1].map(t=>phase(rest+t,[rest])))
      .toEqual(['flinch','cover_face','blackout','standby','locked'])
  }
})

it('schedules only real mine targets in both remix edits and keeps clean chains focused',()=>{
  for(const [id,beats] of [
    ['remix-2',[2,3,6,7,10,14,66,70]],
    ['final-remix',[130,131,134,135,138,139,142,143,148,149,150,151,156,157,158]]
  ] as const) {
    const chart=charts[id], start=defense(shot(chart,beats[0]-2).reactions)
    expect(start.waves.map(w=>w.beat)).toEqual(beats)
    expect(start.waves.slice(0,4).map(w=>[w.lane,w.lead,w.slot])).toEqual([
      ['left',2,0],['left',3,1],['right',2,0],['right',3,1]])
    expect(start.mines.left.every(n=>n>0) && start.mines.right.every(n=>n>0)).toBe(true)
    for(const beat of beats) {
      const state=defense(shot(chart,beat).reactions)
      expect(state.hp).toEqual({left:100,right:100})
      expect(state.portrait).toBe(id==='final-remix' && beat===158?'victory':'focus')
    }
  }
})

it('never eliminates the last enemy building before the actual finisher or in practice',()=>{
  for(const chart of [charts.ch07,charts['final-remix'],practiceSteps.ch07[2].chart]) {
    const early=shot(chart,chart.track==='final-remix'?144:0)
    const end=defense(early.reactions).finisher
    let hp=100
    const first=chart.track==='final-remix'?144:chart.length===16?0:64
    for(const n of chart.notes.filter(n=>n.beat>=first && n.beat<=end)) {
      const f=shot(chart,n.beat)
      const state=defense(f.reactions)
      const health=state.enemyHP
      expect(health).toBeLessThan(hp)
      expect(health===0).toBe(n.beat===end)
      expect(state.victory).toBe(n.beat===end)
      hp=health
    }
  }
  const failed=shot(charts.ch07,95.9,charts.ch07.notes.map(n=>n.beat))
  expect(defense(failed.reactions).enemyHP).toBeGreaterThan(0)
})

it('keeps the call, animal, rank and train destination together in every cut',()=>{
  for(const chart of [charts.ch03,charts['remix-2'],charts['final-remix'],...practiceSteps.ch03.map(s=>s.chart)]) {
    for(const cue of chart.cues.filter(c=>c.name.startsWith('cue_ch03_'))) {
      const card=zodiacCard(cue)
      const check=(delta:number,miss:number[]=[])=>forecast(shot(chart,cue.beat+delta,miss),phraseAt(chart,cue.beat))
      expect(check(0)).toMatchObject({...card,elapsed:0})
      if(card.clutch) {
        expect(check(3.5)).toMatchObject({rank:7,first:true,boarded:false})
        expect(check(4.1)).toMatchObject({rank:6,boarded:true})
        for(const gap of [3,4]) expect(check(4.1,[cue.beat+gap])).toMatchObject({rank:7,boarded:false,miss:true})
      } else {
        expect(check(2.2,[cue.beat+2])).toMatchObject({...card,miss:true})
        expect(cue.name).toBe(card.rank<=6?'cue_ch03_west_calm':'cue_ch03_east_calm')
      }
    }
  }
})

it('grounds every bow, keeps fast sequences kneeling, and reaches 120 recipients',()=>{
  const pose=(beat:number,miss:number[]=[])=>bowPose(shot(charts.sebae,beat,miss),phraseAt(charts.sebae,beat))
  expect([0,.8,1.5,1.9,2.25,2+.28*charts.sebae.tempo[0].bpm/60,3.5].map(b=>pose(b)))
    .toEqual(['stand','hands_together','kneel_down','kneel_ready','deep_bow','rise_kneel','stand'])
  for(const note of charts.sebae.notes.filter(n=>n.beat>=32)) {
    expect(pose(note.beat+.2)).toBe('deep_bow')
    expect(pose(note.beat+.6)).toBe('rise_kneel')
    expect(pose(note.beat+.95)).not.toBe('stand')
  }
  expect(pose(92.9)).toBe('tired')
  expect(pose(92.3,[92])).toBe('miss')
  expect(shot(charts.sebae,95.9).reactions.bows).toBe(120)
})

it('stands only between three- and five-bow groups and settles before the next downstroke',()=>{
  for(const chart of [charts.sebae,...practiceSteps.sebae.slice(1).map(s=>s.chart),charts['remix-2'],charts['final-remix']]) {
    const pose=(beat:number)=>bowPose(shot(chart,beat),phraseAt(chart,beat))
    const phrases=phrasesIn(chart,'sebae').filter(p=>p.pattern!=='A')
    for(const p of phrases) for(const start of [p.beat,p.beat+8]) {
      const first=start+(p.pattern==='B'?4:2), last=start+6
      expect([first-1.25,first-.65,first-.2].map(pose)).toEqual(['hands_together','kneel_down','kneel_ready'])
      for(let beat=first;beat<last;beat++) {
        expect([.2,.6,.9,.99].map(t=>pose(beat+t))).toEqual([
          'deep_bow','rise_kneel',expect.stringMatching(/^(kneel_ready|tired)$/),expect.stringMatching(/^(kneel_ready|tired)$/)
        ])
      }
      expect([.2,.6,1,1.6,1.95].map(t=>pose(last+t))).toEqual(['deep_bow','rise_kneel','kneel_down','stand','stand'])
      if(start===p.beat || phrases.some(next=>next.beat===start+8)) expect(pose(start+8.2)).toBe('stand')
    }
  }
})

it('drops back to the tired kneel on clear after the final standing rest',()=>{
  const frame=shot(charts.sebae,charts.sebae.length-.001)
  const phrase=phraseAt(frame.chart,frame.beat)
  expect(bowPose(frame,phrase)).toBe('stand')
  expect(bowPose({...frame,clear:true},phrase)).toBe('tired')
})
