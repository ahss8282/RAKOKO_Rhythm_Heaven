import { existsSync, readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { AtlasManager } from '../src/engine/AtlasManager'
import { chapterAt, firstSet, hubTracks, type Chart, type HubTrack } from '../src/engine/ChartLinter'
import { TempoMap } from '../src/engine/TempoMap'
import { phraseAt, Reactions } from '../src/stages/Reactions'
import { charts } from '../src/stages/Session'
import { StageRenderer, type Frame } from '../src/stages/StageRenderer'

afterEach(()=>vi.unstubAllGlobals())

// Exercise the real rooms and atlas lifetimes, including the offscreen camera.
// Only the browser's pixel operations and image decoding are replaced.
function canvas(atlas:Trace) {
  const noop=()=>{}
  const gradient=()=>({addColorStop:noop})
  const c=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    set shadowBlur(value:number) {
      if(value!==0 && atlas.noBlur) throw Error('Blur on PART 2/3 camera')
    },
    get shadowBlur(){return 0},
    drawImage(source:HTMLCanvasElement) {
      // DefenseConsole pre-bakes all three portraits. Observe the actual blit.
      const portrait=atlas.portraits.get(source)
      if(portrait) atlas.actors.push(portrait)
    }},
    {get:(target,key)=>Reflect.get(target,key)??noop})
  const el={dataset:{},getContext:()=>c} as unknown as HTMLCanvasElement
  Object.assign(c,{canvas:el})
  return el
}

class Trace extends AtlasManager {
  actors:string[]=[]
  props=new Set<string>()
  portraits=new WeakMap<HTMLCanvasElement,string>()
  rendering=false
  noBlur=false
  focusFrame?:number
  override draw(...args:Parameters<AtlasManager['draw']>) {
    const [,name,,,,,scaleX=1,,flip]=args
    if(name==='expr/sun_mask' || name.startsWith('kimong/mask') || name.startsWith('scv/')) this.props.add(name)
    // Check the caller BEFORE AtlasManager's defensive no-mirroring rule.
    // Classify independently so a new performer sheet is guarded by default.
    if(!/^(kimong|kimong-suit|zodiac-kimong|expr|scv|props)\//.test(name)) {
      if(flip || scaleX<0) throw Error('Mirrored actor '+name)
      if(name==='ch10-quiz/focus') this.focusFrame=args[5]??0
      if(name.startsWith('commander/')) this.portraits.set(args[0].canvas,name)
      else {
        if(!this.rendering && name.startsWith('rakoko/')) throw Error('Pre-baked shared pose '+name)
        this.actors.push(name)
      }
    }
    super.draw(...args)
  }
}

async function check(chart:Chart,grade:'Perfect'|'Miss') {
  const atlas=new Trace(), screen=canvas(atlas), renderer=new StageRenderer(screen,atlas)
  vi.stubGlobal('document',{createElement:()=>canvas(atlas)})
  const json=(path:string)=>JSON.parse(readFileSync('public'+path,'utf8'))
  vi.stubGlobal('fetch',async (path:string)=>({
    ok:existsSync('public'+path),blob:async()=>path,json:async()=>json(path)
  }))
  vi.stubGlobal('createImageBitmap',async (path:string)=>{
    const meta=path.replace(/\.[^.]+$/,'.json')
    const size=existsSync('public'+meta)?json(meta).size:0
    return {width:size,height:size,close(){}}
  })
  await atlas.warm()
  await atlas.prepare(chart.track)
  renderer.prepare(chart.track)
  const reactions=new Reactions(chart), clock=new TempoMap(chart.tempo)
  const frame:Frame={chart,reactions,beat:0,sec:0,combo:0,beatSec:60/chart.tempo[0].bpm,beatsLeft:Infinity}
  const seen=new Set<string>()
  let index=0
  for(let tick=-4*24;tick<chart.length*24;tick++) {
    const beat=tick/24, p=phraseAt(chart,beat), local=beat-p.beat, scene=chapterAt(chart,beat)
    frame.beat=beat
    frame.sec=clock.beatToSec(beat)
    frame.beatsLeft=beat<0?-beat:Infinity
    while(index<chart.notes.length && chart.notes[index].beat<=beat) {
      const {kind,lane,beat:target}=chart.notes[index]
      const sec=clock.beatToSec(target)
      if(kind!=='rest' || grade==='Miss') reactions.respond({index,kind,lane,sec,grade,deltaMs:0},sec)
      index++
    }
    frame.combo=reactions.streak
    atlas.actors.length=0
    atlas.props.clear()
    atlas.noBlur=!firstSet.some(id=>id===scene)
    atlas.rendering=true
    renderer.render(frame)
    atlas.rendering=false
    if(chart.track==='final-remix' && beat%32===0) await new Promise<void>(resolve=>setImmediate(resolve))
    const fail=(why:string)=>{throw Error([chart.track,grade,beat,scene,p.pattern,why,atlas.actors].join(' '))}
    if(screen.dataset.chapter!==scene) fail('room did not render')
    const secondCall=p.pattern==='C'?1.5:1
    const cast=scene==='ch02' && (p.pattern==='A'||p.pattern==='C') &&
      (local>=0 && local<.5 || local>=secondCall && local<secondCall+.5)
    const poseBeat=p.pattern==='C' && local>=4?6:2
    const hold=scene==='ch06' && local>=poseBeat && local<(poseBeat===6?7:4) &&
      (p.pattern==='A'||reactions.onBeat(p.beat+poseBeat)?.grade==='Perfect')
    const npose='ch06-mocap/'+(poseBeat===6?'npose_flustered':'npose')
    if(scene==='ch04' && atlas.props.size) fail('unexpected notebook overlay')
    if(scene==='ch05' && ![...atlas.props].some(p=>p.startsWith('kimong/mask'))) fail('unmasked audience')
    if(scene==='ch07') {
      const last=reactions.last
      const ended=(chart.track==='ch07' && beat>=95) || (chart.track==='final-remix' && beat>=158)
      const flash=last?.chapter==='ch07' && grade==='Miss' && frame.sec-last.at<.4
      const pose=ended?grade==='Miss'?'alert':'victory':flash?'alert':'focus'
      if(!atlas.actors.includes('commander/'+pose)) fail('expected commander/'+pose)
      const launch=last?.chapter==='ch07' && grade==='Perfect' && frame.sec-last.at<.13
      if(atlas.props.has('scv/hero_mine')!==launch) fail('wrong detonation')
    }
    for(const prop of atlas.props) seen.add(prop)
    for(const actor of atlas.actors) {
      seen.add(actor)
      if(actor==='rakoko/npose') fail('jacket in calibration')
      if(actor.startsWith('ch06-mocap/npose') && (!hold || actor!==npose)) fail('wrong calibration')
      if(actor==='ch02-shrine/lower' && (scene!=='ch02' || p.pattern!=='cut')) fail('unexpected transition')
      if(actor==='rakoko/cast' && !cast) fail('outside a spell call')
      if(actor.startsWith('rakoko/') && (scene!=='ch02' || p.pattern==='cut')) fail('shared actor')
      if(actor.startsWith('ch10-quiz/')) {
        const pc=actor==='ch10-quiz/focus'?atlas.focusFrame===1:
          actor==='ch10-quiz/launcher_click'||actor==='ch10-quiz/face_cover'
        if(pc!==(p.pattern==='C')) fail('wrong quiz equipment')
      }
    }
    // Positive checks also catch a missing draw or a guard that never runs.
    if(cast && !atlas.actors.includes('rakoko/cast')) fail('missing spell')
    if(hold && !p.curtain && !atlas.actors.includes(npose)) fail('missing calibration')
    if(scene==='ch02' && p.pattern==='cut' && !atlas.actors.includes('ch02-shrine/lower')) fail('missing cut')
    if(scene==='ch06' && !p.curtain && local>=8 && local<12 && local%1<.85) {
      const step=grade==='Miss'?'stumble':Math.floor(local)%2?'walk_r':'walk_l'
      if(!atlas.actors.includes('ch06-mocap/'+step)) fail('expected '+step)
    }
  }
  renderer.release()
  atlas.release()
  return seen
}

const tracks=[...Object.keys(hubTracks) as HubTrack[], 'm1-transition'] as const
it.each(tracks)('%s keeps cast, npose and orientation correct at 60 Hz for Perfect and Miss',async id=>{
  const chart=charts[id]
  const good=await check(chart,'Perfect'), bad=await check(chart,'Miss')
  expect(good.size).toBeGreaterThan(0)
  expect(bad.size).toBeGreaterThan(0)
  for(const pose of ['ch10-quiz/buzzer_press','ch10-quiz/launcher_click','ch10-quiz/face_cover',
    'ch05-interview/sunbeam_shield','ch05-interview/counter_point','ch12-signoff/stamp_reject']) {
    expect(bad).not.toContain(pose)
  }
  if(id==='ch05') {
    expect(good).toContain('kimong/mask')
    expect(good).toContain('kimong/mask-clap')
    expect(good).toContain('expr/sun_mask')
    expect(bad).not.toContain('expr/sun_mask')
  }
  if(id==='ch06' || id==='final-remix') {
    expect(good).toContain('ch06-mocap/npose')
    expect(good).toContain('ch06-mocap/npose_flustered')
  }
  if(id==='final-remix') {
    for(const sheet of ['ch02-shrine','ch06-mocap','ch04-review','ch05-interview',
      'ch10-quiz','ch11-karaoke','ch12-signoff','fever-live']) {
      const {frames}=JSON.parse(readFileSync('public/assets/'+sheet+'.json','utf8'))
      for(const pose of Object.keys(frames)) {
        const run=['wobble_miss','stumble'].includes(pose)?bad:good
        expect(run).toContain(sheet+'/'+pose)
      }
    }
    expect(good).toContain('hamma/pack')
    expect(bad).toContain('commander/alert')
  }
},15000)

it('lowers empty hands throughout a standalone shrine cut, including both former cast beats',async()=>{
  const seen=await check({...charts.ch02,length:4,cues:[],notes:[],
    phrases:[{beat:0,length:4,pattern:'cut'}]},'Perfect')
  expect([...seen]).toEqual(['ch02-shrine/lower'])
})
