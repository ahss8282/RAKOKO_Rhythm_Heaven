import { afterEach, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { AtlasManager, isPerformer } from '../src/engine/AtlasManager'
import { TempoMap } from '../src/engine/TempoMap'
import { charts } from '../src/stages/Session'
import { demonstration, practiceSteps, PracticeController } from '../src/stages/PracticeController'
import { sectionBeats, thirdSet, stageWindow, type Chart } from '../src/engine/ChartLinter'
import { Reactions } from '../src/stages/Reactions'
import { StageRenderer, type Frame } from '../src/stages/StageRenderer'
import { survey } from '../src/stages/ch04_ecology'

afterEach(()=>vi.unstubAllGlobals())
const beatDuration=(chart:Chart)=>60/chart.tempo[0].bpm

// Include live offscreen paints as well as the final blits. One-time prop
// baking happens in prepare(), before the frame counters are reset.
function surface(total?:{paints:number;blurred:number},layers?:WeakMap<HTMLCanvasElement,string[]>) {
  const noop=()=>{}
  const stack:{shadowBlur:number;globalAlpha:number}[]=[]
  const readings={paints:0,blurred:0,alpha:NaN,copy:[] as string[],flashes:0,writes:0,rotation:0,scaleX:1}
  function paint() {
    readings.paints++
    if(total) total.paints++
    if(context.shadowBlur>2) throw Error('Canvas paint exceeded the 2 px shadow limit')
    if(context.shadowBlur>0) readings.blurred++
    if(total && context.shadowBlur>0) total.blurred++
  }
  const context=new Proxy({
    shadowBlur:0,globalAlpha:1,
    save(){stack.push({shadowBlur:this.shadowBlur,globalAlpha:this.globalAlpha})},
    restore(){Object.assign(this,stack.pop())},
    rotate(angle:number){readings.rotation=angle},
    scale(x:number){readings.scaleX=x},
    createLinearGradient:()=>({addColorStop:noop}),
    createRadialGradient:()=>({addColorStop:noop}),
    fill:paint,stroke:paint,strokeRect:paint,strokeText:paint,
    drawImage(source:HTMLCanvasElement) {
      paint()
      const words=layers?.get(source)
      if(words) readings.copy.push(...words)
    },
    fillRect(x:number,y:number,w:number,h:number) {
      if(!x && !y && w===1280 && h===720) readings.flashes++
      paint()
    },
    fillText(value:string) {
      readings.copy.push(value)
      if(value==='데뷔 LIVE') readings.alpha=this.globalAlpha
      paint()
    }
  },{get:(obj,key)=>Reflect.get(obj,key)??noop})
  const dataset=new Proxy({},{set:(obj,key,value)=>{
    readings.writes++
    return Reflect.set(obj,key,value)
  }})
  const canvas={getContext:()=>context,dataset} as unknown as HTMLCanvasElement
  Object.assign(context,{canvas})
  if(total) layers?.set(canvas,readings.copy)
  return {canvas,readings}
}

function setup(traceText=false) {
  const layers=traceText?new WeakMap<HTMLCanvasElement,string[]>():undefined
  const {canvas,readings}=surface(undefined,layers)
  const createElement=vi.fn(()=>surface(readings,layers).canvas)
  vi.stubGlobal('document',{createElement})
  const sprites:string[]=[]
  // Exercise the real atlas transform as well as the portrait call sites.
  const sprite={image:canvas,frames:[{x:0,y:0,w:32,h:32}]}
  const atlas={hasExtendedPoses:true,prepare:async()=>{},background:(c:CanvasRenderingContext2D)=>c.drawImage(canvas,0,0),
    sprites:{get:()=>sprite},
    draw(...args:Parameters<AtlasManager['draw']>){
      const key=args[1]
      sprites.push(key)
      if(args[8] && isPerformer(key)) throw Error('Flip requested for '+key)
      AtlasManager.prototype.draw.apply(manager,args)
      if(args[0].canvas===canvas && readings.scaleX<0 && isPerformer(key)) throw Error('Mirrored portrait '+key)
    }}
  const manager=atlas as unknown as AtlasManager
  const renderer=new StageRenderer(canvas,manager)
  createElement.mockClear()
  return {canvas,renderer,readings,sprites,createElement,manager}
}

// Trace the actual blits, including pre-rendered banner variants and the shared camera.
function visibleText(chart:Chart,beat:number,misses:number[]=[],practice?:PracticeController) {
  const {renderer,readings}=setup(true)
  const reactions=new Reactions(chart)
  for(const {row} of demonstration(chart)) {
    const at=chart.notes[row.index].beat
    if(at>beat) break
    reactions.respond(misses.includes(at)?{...row,grade:'Miss'}:row,row.sec)
  }
  renderer.render({chart,beat,sec:beat*beatDuration(chart),combo:reactions.streak,beatSec:beatDuration(chart),beatsLeft:Infinity,reactions,practice})
  return readings.copy
}

it('renders the reversed physical keycaps on the launcher and again on the practice guide',()=>{
  const p=new PracticeController(practiceSteps.ch10)
  p.index=2
  const caps=(words:string[])=>words.filter(word=>['A','D','설치','확인'].includes(word))
  const pair=['D','확인','A','설치']
  // The two fixed control legends always remain on their physical sides.
  const stage=[...pair,'설치','확인']
  expect(caps(visibleText(charts.ch10,53))).toEqual(stage)
  expect(caps(visibleText(charts['final-remix'],309))).toEqual(stage)
  expect(caps(visibleText(p.step.chart,5,[],p))).toEqual([...stage,...pair])
  p.mode='try'
  expect(caps(visibleText(p.step.chart,6.5,[6],p))).toEqual([...stage,...pair])
})

it('shows the hero headline and full stats only after a B or better local defense',()=>{
  const hero='우리마을의 영웅이야', stats='31:23 패자전 생존! · 아군 터렛 2 / 상대 0'
  for(const [chart,end,misses] of [[charts.ch07,95,10],[charts['final-remix'],158,3]] as const) {
    const waves=chart.notes.filter(n=>n.beat>=(end===95?0:128) && n.beat<=end).map(n=>n.beat)
    expect(visibleText(chart,end-.1)).not.toContain(hero)
    expect(visibleText(chart,end+.5,waves.slice(0,misses))).toEqual(expect.arrayContaining([hero,stats]))
    const defeat=visibleText(chart,end+.5,waves.slice(0,misses+1))
    expect(defeat).toContain('DEFEAT')
    expect(defeat).not.toContain(hero)
    expect(defeat).not.toContain(stats)
  }
})

it('labels the masked desk in the interview and both remixes',()=>{
  for(const [chart,beat] of [[charts.ch05,3],[charts['remix-2'],19],[charts['final-remix'],163]] as const)
    expect(visibleText(chart,beat)).toContain('양지모드 키몽이들')
})

it('keeps the remote sticker off all three vibrato panels',()=>{
  expect(visibleText(charts.ch11,20)).toContain('코코구리')
  for(const [chart,beat] of [[charts.ch11,78],[practiceSteps.ch11[2].chart,6],[charts['final-remix'],342]] as const) {
    const words=visibleText(chart,beat)
    expect(words.filter(s=>s==='염소 모드')).toHaveLength(3)
    expect(words.join(' ')).not.toContain('코코구리')
  }
})

it('keeps the missed emote chat message exclusive to the FINAL blackout after beat 440',()=>{
  const final=charts['final-remix']
  const message='방종 후에 이모챗을 안 열었어요! 내일은 무사고가 가능할까요?'
  expect(visibleText(final,439.9,[436])).not.toContain(message)
  expect(visibleText(final,440,[436])).toEqual(['방종 실패…',message])
  expect(visibleText(final,440)).not.toContain(message)
  const solo=visibleText(charts.signoff,95.8,[95])
  expect(solo).toContain('내일 다시 만나요!')
  expect(solo).not.toContain(message)
})

it('loads Hamma only for the bench and discards a late decode after a track change',async()=>{
  const atlas=new AtlasManager()
  const meta=JSON.parse(readFileSync('public/assets/hamma.json','utf8'))
  const sprites:Map<string,{image:ImageBitmap}>=Reflect.get(atlas,'sprites')
  const requests:string[]=[]
  vi.stubGlobal('fetch',async (path:string)=>{
    requests.push(path)
    return {ok:true,blob:async()=>path,json:async()=>JSON.parse(readFileSync("public"+path,"utf8"))}
  })
  const bitmap=()=>({width:meta.size,height:meta.size,close:vi.fn()})
  const original=bitmap(), late=bitmap(), replacement=bitmap()
  let release!:()=>void
  const slow=new Promise<typeof late>(resolve=>{release=()=>resolve(late)})
  const images=[original,slow,replacement]
  vi.stubGlobal('createImageBitmap',async (path:string)=>{
    if(path==='/assets/hamma.webp') return images.shift()
    const file='public'+path.replace(/\.[^.]+$/,'.json')
    if(existsSync(file)) {
      const {size}=JSON.parse(readFileSync(file,'utf8'))
      return {...bitmap(),width:size,height:size}
    }
    return bitmap()
  })
  const keys=Object.keys(meta.frames).map(k=>'hamma/'+k)
  await atlas.prepare('ch11')
  expect(requests).toEqual(['/assets/bg-ch11.webp','/assets/ch11-karaoke.webp','/assets/ch11-karaoke.json'])
  const singer=sprites.get('ch11-karaoke/sit_neutral')!.image
  await Promise.all([atlas.prepare('bongpang'),atlas.prepare('bongpang')])
  expect(singer.close).toHaveBeenCalledOnce()
  expect(sprites.has('ch11-karaoke/sit_neutral')).toBe(false)
  expect(requests.filter(path=>path.includes('hamma')).sort()).toEqual(['/assets/hamma.json','/assets/hamma.webp'])
  for(const key of keys) expect(sprites.get(key)?.image).toBe(original)
  await atlas.prepare('final-remix')
  expect(original.close).toHaveBeenCalledOnce()
  expect(sprites.has('ch01-debut/wait')).toBe(true)
  for(const key of keys) expect(sprites.has(key)).toBe(false)
  const displaced=atlas.prepare('bongpang')
  await atlas.prepare('ch10')
  await atlas.prepare('bongpang')
  release()
  await displaced
  expect(late.close).toHaveBeenCalledOnce()
  expect(replacement.close).not.toHaveBeenCalled()
  for(const key of keys) expect(sprites.get(key)?.image).toBe(replacement)
})

it('keeps Rakoko facing forward through both recoils, the insider counter and a miss',()=>{
  const {renderer,canvas,manager,readings}=setup()
  const draw=vi.spyOn(manager,'draw')
  const c=canvas.getContext('2d')!
  let framed=false
  vi.spyOn(c,'stroke').mockImplementation(()=>{
    if(c.strokeStyle==='#fff' && c.lineWidth===8) framed=true
  })
  const chart=charts.ch05, demo=demonstration(chart)
  function shot(beat:number,age=.1,miss=false) {
    const reactions=new Reactions(chart)
    const note=demo.find(({row})=>chart.notes[row.index].beat===beat)
    if(note) reactions.respond(miss?{...note.row,grade:'Miss'}:note.row,note.row.sec)
    draw.mockClear()
    framed=false
    readings.copy.length=0
    renderer.render({chart,reactions,beat:beat+age/beatDuration(chart),sec:beat*beatDuration(chart)+age,combo:0,beatSec:beatDuration(chart),beatsLeft:Infinity})
    const actors=draw.mock.calls.filter(([,key])=>isPerformer(key))
    expect(actors).toHaveLength(1)
    const [,key,,,,,zoom,,flip,tilt]=actors[0]
    expect(flip).toBe(false)
    return {key,zoom,tilt,framed}
  }
  expect(shot(32).key).toBe('ch05-interview/polite_greet')
  expect(shot(7).key).toBe('ch05-interview/suspicious')
  expect(readings.copy).toContain('뭐야 왜 착해?!')
  for(const beat of [35,43]) {
    expect(shot(beat)).toMatchObject({key:'ch05-interview/sunbeam_shield',framed:false})
    expect(readings.copy).toEqual(expect.arrayContaining(['🧀 1,000 치즈 · 라코코님, 식사는 하셨나요?','으악! 양지다!!','☀️ 눈부셔!!']))
    expect(shot(beat+1)).toMatchObject({key:'ch05-interview/sunbeam_shield',framed:false})
    expect(readings.copy).toContain('양지 너무 눈부셔!!')
    expect(shot(beat+1,.26).framed).toBe(false)
  }
  expect(shot(36,.1,true).key).toBe('ch05-interview/suspicious')
  expect(shot(55)).toEqual({key:'ch05-interview/counter_point',zoom:1.05,tilt:0,framed:false})
  expect(readings.copy).toContain('초면인데 뿌뿌 주세요!')
})

it('keeps all PART 3 portraits unmirrored through demos, successful taps and misses',()=>{
  const {renderer,manager,canvas,readings}=setup()
  const draw=vi.spyOn(manager,'draw')
  function shot(chart:Chart,beat:number,miss:boolean,practice?:PracticeController) {
    const reactions=new Reactions(chart)
    const {row}=demonstration(chart).find(d=>chart.notes[d.row.index].beat===beat)!
    reactions.respond(miss?{...row,grade:'Miss'}:row,row.sec)
    draw.mockClear()
    readings.copy.length=0
    renderer.render({chart,practice,reactions,beat:beat+.16/beatDuration(chart),sec:row.sec+.16,combo:0,beatSec:beatDuration(chart),beatsLeft:Infinity})
    const portraits=draw.mock.calls.filter(([,key])=>isPerformer(key))
    const sheet={bongpang:'hamma',ch10:'ch10-quiz',ch11:'ch11-karaoke',signoff:'ch12-signoff'}
    expect(portraits.every(([,key])=>key.startsWith(sheet[chart.track as keyof typeof sheet]+'/'))).toBe(true)
    expect(portraits.every(args=>!args[8])).toBe(true)
    if(chart.track==='ch10' && chart.phrases[0].pattern!=='C' && beat<48) {
      expect(canvas.dataset.scene).toBe('quiz')
      expect(readings.copy.join(' ')).not.toContain('오답')
      if(!miss && chart.phrases[0].pattern==='A') expect(readings.copy).toContain('⭕ 정답!')
      if(!miss && chart.phrases[0].pattern==='B') {
        expect(readings.copy).not.toContain('⭕ 정답!') // Only one row has been judged.
        expect(readings.copy).toContain('✓')
      }
    }
    return portraits.length
  }
  for(const id of thirdSet) {
    renderer.prepare(id)
    const practice=new PracticeController(practiceSteps[id])
    for(const [index,step] of practice.steps.entries()) {
      practice.index=index
      for(const n of step.chart.notes) expect(shot(step.chart,n.beat,false,practice)).toBeGreaterThan(0)
      if(id==='ch10') expect(canvas.dataset.scene).toBe(index===2?'launcher':'quiz')
    }
    for(const n of charts[id].notes) shot(charts[id],n.beat,true)
  }
  expect(canvas.dataset.scene).toBe('signoff-mic')
  shot(charts.signoff,34,false)
  expect(readings.copy).toContain('방종 취소 청원!')
  shot(charts.signoff,35,false)
  expect(readings.copy).toContain('민원 접수 대기 중')
  shot(charts.signoff,95,false)
  expect(canvas.dataset.scene).toBe('signoff-offline')
  expect(readings.copy).toContain('무사고 1일 차 달성!')
  expect(shot(charts.ch11,78,false)).toBe(1)
})

it('renders a single live 408 × 456 camera, with three unscaled copies and one shared HUD',()=>{
  const {renderer,canvas,readings,manager,createElement}=setup()
  renderer.prepare('ch11')
  const feeds=createElement.mock.results.map(r=>r.value).filter(c=>c.width===408 && c.height===456)
  expect(feeds).toHaveLength(1)
  const feed=feeds[0] as HTMLCanvasElement, sensor=feed.getContext('2d')!
  const blit=vi.spyOn(canvas.getContext('2d')!,'drawImage')
  const copy=vi.spyOn(sensor,'fillText')
  const draw=vi.spyOn(manager,'draw')
  const room=vi.spyOn(manager,'background')
  const practice=new PracticeController(practiceSteps.ch11)
  practice.index=2
  createElement.mockClear()
  for(const lesson of [undefined,practice]) {
    const chart=lesson?.step.chart??charts.ch11
    for(const start of lesson?[3,11]:[67,75,83,91]) {
      for(const offset of [-.01,0,1.1,2.5,3.4,4.99,5]) {
        if(start+offset>=chart.length) continue
        const beat=start+offset,sec=beat*beatDuration(chart),reactions=new Reactions(chart)
        for(const {row} of demonstration(chart)) if(row.sec<=sec) reactions.respond(row,row.sec)
        readings.copy.length=readings.paints=readings.blurred=0
        blit.mockClear();copy.mockClear();draw.mockClear();room.mockClear()
        renderer.render({chart,reactions,practice:lesson,beat,sec,beatSec:beatDuration(chart),beatsLeft:Infinity,combo:reactions.streak})
        const split=offset>=0 && offset<5
        const copies=blit.mock.calls.filter(([src])=>src===feed)
        expect(copies).toEqual(split?[[feed,20,80],[feed,436,80],[feed,852,80]]:[])
        expect(room.mock.calls).toHaveLength(1)
        expect(room.mock.calls[0][0]).toBe(split?sensor:canvas.getContext('2d'))
        const portraits=draw.mock.calls.filter(([,s])=>s.startsWith('ch11-karaoke/'))
        expect(portraits).toHaveLength(1)
        expect(portraits[0][0]).toBe(room.mock.calls[0][0])
        expect(portraits[0][8]).toBe(false)
        expect(readings.copy.filter(s=>s==='LIVE · 3분할')).toHaveLength(split?1:0)
        expect(readings.copy.filter(s=>s==='A / Space')).toHaveLength(1)
        expect(readings.copy.filter(s=>s.startsWith('♪ 통통'))).toHaveLength(2) // base + lyric wipe
        const panel=copy.mock.calls.map(([s])=>s)
        expect([...readings.copy,...panel].join(' ')).not.toMatch(/CAM [123]|초근접/)
        if(split && offset>=3) expect(panel).toContain('메-에-에!')
        expect(readings.blurred).toBe(0)
        if(!lesson) expect(readings.paints).toBeLessThanOrEqual(70)
      }
    }
  }
  expect(createElement).not.toHaveBeenCalled()
})

it('shows the missing slot at the packing bench and starts the next order empty',()=>{
  const {renderer,readings,sprites}=setup()
  renderer.prepare('bongpang')
  const chart=charts.bongpang,reactions=new Reactions(chart)
  const steps=demonstration(chart)
  function shot(beat:number) {
    while(steps.length && steps[0].row.sec<=beat*beatDuration(chart)) {
      const {row}=steps.shift()!
      reactions.respond(row.index===0?{...row,grade:'Miss'}:row,row.sec)
    }
    readings.copy.length=sprites.length=0
    renderer.render({chart,reactions,beat,sec:beat*beatDuration(chart),combo:reactions.streak,beatSec:beatDuration(chart),beatsLeft:Infinity})
    expect(sprites.some(s=>isPerformer(s) && !s.startsWith('hamma/'))).toBe(false)
    return [...readings.copy]
  }
  shot(0)
  expect(sprites).toContain('hamma/idle')
  shot(1.15)
  expect(sprites).toContain('hamma/miss')
  shot(2.3)
  expect(sprites).toContain('hamma/pack')
  expect(shot(15)).toEqual(expect.arrayContaining(['7 / 8','0/1','×','빈칸이 있어요']))
  expect(shot(16)).toContain('0 / 8')
  expect(shot(31)).toEqual(expect.arrayContaining(['8 / 8','✓ 1/1','1 / 6 건','포장 완료!']))
  expect(sprites).toContain('hamma/cheer')
  expect(shot(47)).toContain('10 / 10')
  expect(shot(79)).toContain('12 / 12')
  expect(shot(96)).toContain('포장 5 / 6')
  expect(sprites).toContain('hamma/shock')
})

it('budgets a 60 Hz perfect run of each full chart, including fever, curtain and final blasts',async()=>{
  const {renderer,readings,canvas,sprites,createElement}=setup()
  let frames=0
  const audit=[]
  for(const chart of Object.values(charts)) {
    renderer.prepare(chart.track)
    createElement.mockClear()
    renderer.prepare(chart.track)
    const reactions=new Reactions(chart), demo=demonstration(chart)
    const f:Frame={chart,beat:0,sec:0,reactions,beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0}
    const map=new TempoMap(chart.tempo)
    const count=Math.ceil(map.beatToSec(chart.length)*60)
    let sum=0,blur=0,peak=0,blurPeak=0,curtainPeak=0,feverPeak=0
    for(let i=0;i<count;i++) {
      f.sec=i/60
      f.beat=map.secToBeat(f.sec)
      while(demo.length && demo[0].row.sec<=f.sec+1e-7) {
        const {row}=demo.shift()!
        reactions.respond(row,row.sec)
        f.combo++
      }
      readings.paints=readings.blurred=sprites.length=readings.copy.length=0
      renderer.render(f)
      const {paints,blurred}=readings
      if(chart.track==='final-remix') {
        if(f.beat>=128 && blurred) throw Error('Blur at '+f.beat)
        if(f.beat%sectionBeats===0) {
          // New props are baked asynchronously after the transition frame.
          expect(createElement).not.toHaveBeenCalled()
          await Promise.resolve()
          expect(new Set(Object.keys(Reflect.get(renderer,'active')))).toEqual(new Set(stageWindow(chart.track,f.beat/sectionBeats)))
          createElement.mockClear()
        }
      }
      sum+=paints
      blur+=blurred
      peak=Math.max(peak,paints)
      blurPeak=Math.max(blurPeak,blurred)
      if(canvas.dataset.scene==='curtain') curtainPeak=Math.max(curtainPeak,paints)
      if(chart.track==='ch02' && reactions.streak>=8) feverPeak=Math.max(feverPeak,blurred)
    }
    expect(createElement).not.toHaveBeenCalled()
    frames+=count
    audit.push({track:chart.track,avg:sum/count,peak,blurAvg:blur/count,blurPeak,curtainPeak,feverPeak})
  }
  console.table(audit)
  const total=Object.values(charts).reduce((sum,c)=>sum+Math.ceil(c.length*3600/c.tempo[0].bpm),0)
  expect(frames).toBe(total)
  console.log('Simulated 60 Hz frames',frames)
  for(const row of audit) {
    // Keep the original per-frame ceilings even as the charts grow.
    const [avg,peak,blur]={
      ch01:[139.43,165,2],ch02:[166.83,188,6],ch04:[82,105,2],
      ch06:[81.74,133,6],ch07:[116.44,169,2],'m1-transition':[94.04,168,6],
      ch05:[92,128,2],ch03:[100,135,2],sebae:[100,142,2],'remix-2':[120,195,2],
      bongpang:[70,100,0],ch10:[75,100,0],ch11:[70,80,0],signoff:[75,100,0],
      'remix-1':[145,210,6],'final-remix':[145,210,6]
    }[row.track]
    expect(row.avg).toBeLessThanOrEqual(avg)
    expect(row.peak).toBeLessThanOrEqual(peak)
    expect(row.blurPeak).toBeLessThanOrEqual(blur)
    if(['ch07','ch05','ch03','sebae','remix-2'].includes(row.track)) expect(row.blurPeak).toBe(0)
    if(row.track==='ch07') {
      expect(row.blurPeak).toBeLessThanOrEqual(12)
      expect(row.avg).toBeLessThanOrEqual(250)
      expect(row.peak).toBeLessThan(220)
    }
    if(row.track==='ch06') {
      expect(row.curtainPeak).toBeGreaterThan(0)
      expect(row.curtainPeak).toBeLessThanOrEqual(220)
      expect(row.peak).toBeLessThan(180)
      expect(row.blurPeak).toBeLessThanOrEqual(12)
    }
    if(row.track==='ch02') {
      expect(row.feverPeak).toBeLessThanOrEqual(8)
      expect(row.blurPeak).toBeLessThanOrEqual(8)
    }
  }
},15000)

it('keeps the debut chat readable throughout the flip, hold, success and fault',()=>{
  const {renderer,readings}=setup()
  const chart=charts.ch01
  for(const grade of ['Perfect','Miss'] as const) {
    const reactions=new Reactions(chart)
    const {row}=demonstration(chart)[0]
    for(const base of [0,3,34]) for(const local of [0,.25,.5,.75]) {
      const beat=base+local
      if(beat===3) reactions.respond({...row,grade},row.sec)
      readings.alpha=NaN
      renderer.render({chart,reactions,beat,sec:beat*beatDuration(chart),beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0})
      expect(readings.alpha).toBe(.88)
    }
  }
})

it('shows both studio snaps, the repeat call and the finale at the chart beats',()=>{
  const {renderer,readings,sprites}=setup()
  const chart=charts.ch06, reactions=new Reactions(chart), demo=demonstration(chart)
  for(const beat of [2,3.9,18,19.9,34,35,36,37,38,39,50,51.9,86,94,95.9]) {
    while(demo.length && demo[0].row.sec<=beat*beatDuration(chart)+1e-7) {
      const {row}=demo.shift()!
      reactions.respond(row,row.sec)
    }
    sprites.length=readings.copy.length=0
    renderer.render({chart,reactions,beat,sec:beat*beatDuration(chart),beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0})
    if(beat===36 || beat===37) {
      expect(sprites).toContain('ch06-mocap/ready')
      expect(readings.copy).toContain('N포즈')
    } else if(beat===39) {
      expect(readings.copy).toContain('걷기!')
    } else if(beat>=94) {
      expect(sprites).toContain('ch06-mocap/done')
      expect(readings.copy).toEqual(expect.arrayContaining(['보정 완료!','오픈더도어!!!']))
    } else {
      const repeat=beat===38 || beat===86
      expect(sprites).toContain(repeat?'ch06-mocap/npose_flustered':'ch06-mocap/npose')
      if(beat===35) expect(readings.copy).toContain('한 번 더!')
      if(beat===51.9) expect(readings.copy).toContain('M포즈 ㅋㅋ')
      if(repeat)
        expect(readings.copy).toEqual(expect.arrayContaining(['야 이건 빼박 M포즈ㅋㅋ','M포즈 확정!!']))
      else expect(readings.copy).toEqual(expect.arrayContaining(['M포즈','ㅁ']))
    }
  }
})

it('hides the covered performer, shows live progress and reveals the completed pose',()=>{
  const {renderer,readings,sprites}=setup()
  const chart=charts.ch06, reactions=new Reactions(chart)
  const demo=demonstration(chart)
  for(const beat of [66.5,73.5,78.5]) {
    while(demo.length && demo[0].row.sec<=beat*beatDuration(chart)) {
      const {row}=demo.shift()!
      reactions.respond(row,row.sec)
    }
    sprites.length=readings.copy.length=0
    renderer.render({chart,reactions,beat,sec:beat*beatDuration(chart),beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0})
    if(beat===73.5) {
      expect(sprites.some(isPerformer)).toBe(false)
      expect(readings.copy).not.toContain('MOCAP   /   03')
      expect(readings.copy).toContain('50%')
    } else expect(sprites).toContain(beat<72?'ch06-mocap/npose':'ch06-mocap/done')
  }
})

it('stamps all 24 selected responses at the matching angle with the correct quip and live legend',()=>{
  const {renderer,readings}=setup()
  const chart=charts.ch04, reactions=new Reactions(chart)
  for(const {row} of demonstration(chart)) {
    const beat=chart.notes[row.index].beat
    const {job,kind,quip}=survey[Math.floor(beat/4)]
    reactions.respond(row,row.sec)
    readings.copy.length=0
    readings.rotation=0
    renderer.render({chart,reactions,beat:beat+.22/beatDuration(chart),sec:row.sec+.22,beatSec:beatDuration(chart),beatsLeft:Infinity,combo:row.index+1})
    expect(readings.copy).toContain(job)
    if(kind==='yeongcha' && beat%4===2) {
      expect(readings.copy).toContain('한 번 더!')
      expect(readings.rotation).toBe(0)
      continue
    }
    const label={reward:'미자키몽!',imcha:'성인키몽!',yeongcha:'익명 보호!'}[kind]
    expect(readings.copy).toEqual(expect.arrayContaining([label,quip,'성인 비율']))
    expect(readings.rotation*180/Math.PI).toBeCloseTo({reward:-6,imcha:8,yeongcha:-9}[kind])
  }
  expect(readings.copy).toEqual(expect.arrayContaining(['미자 10','성인 8','익명 6','24건','33%']))
})

it('teases an actual wrong stamp in both the channel and FINAL, never a correct action or timeout',()=>{
  const {renderer,readings}=setup()
  for(const [chart,beat] of [[charts.ch04,2],[charts['final-remix'],98]] as const) {
    const {row}=demonstration(chart).find(({row})=>chart.notes[row.index].beat===beat)!
    for(const action of ['correct','timeout','wrong']) {
      const reactions=new Reactions(chart)
      reactions.respond(action==='correct'?row:{
        ...row,grade:'Miss',wrongLane:action==='wrong',deltaMs:action==='timeout'?null:0
      },row.sec)
      readings.copy.length=0
      renderer.render({chart,reactions,beat:beat+.2/beatDuration(chart),sec:row.sec+.2,beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0})
      expect(readings.copy.some(line=>line.includes('기특해'))).toBe(action==='wrong')
    }
  }
})

it('redacts one line per correct tap, punches for two frames and avoids duplicate DOM writes',()=>{
  const {renderer,readings}=setup()
  const chart=charts.ch04, reactions=new Reactions(chart)
  const demo=demonstration(chart)
  const f={chart,reactions,beat:37,sec:14.8,beatSec:beatDuration(chart),beatsLeft:Infinity,combo:0}
  function render(beat:number) {
    f.beat=beat
    f.sec=beat*beatDuration(chart)
    readings.copy.length=readings.writes=0
    renderer.render(f)
    expect(readings.copy).toEqual(expect.arrayContaining(['A / ←','D / J / →']))
    return readings.copy.filter(s=>s==='██████').length
  }
  expect(render(37)).toBe(0)
  expect(render(37.1)).toBe(0)
  expect(readings.writes).toBe(0)
  for(const beat of [38,39]) {
    const {row}=demo.find(({row})=>chart.notes[row.index].beat===beat)!
    reactions.respond(row,row.sec)
    expect(render(beat)).toBe(beat-37)
    expect(readings.copy).toContain('익명!')
    if(beat===38) expect(readings.copy).not.toContain('익명성은 지켜드립니다~!!!')
    else expect(readings.copy).toContain('익명성은 지켜드립니다~!!!')
  }
  expect(readings.flashes).toBe(1)
  expect(render(39.1)).toBe(2)
  expect(render(39.2)).toBe(2)
  expect(readings.flashes).toBe(2)
})
