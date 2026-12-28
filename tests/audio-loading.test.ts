import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { AudioMixer } from '../src/engine/AudioMixer'
import { charts } from '../src/stages/Session'
import { isRemix } from '../src/engine/ChartLinter'

afterEach(()=>vi.unstubAllGlobals())

// Use the production mixer's warm and play paths, replacing the network and
// Web Audio nodes. Tag each decoded buffer with the file it came from.
function audioFixture(failure?:'network'|'http'|'decode'|'compressed'|'all') {
  const calls:string[]=[]
  const manifest=JSON.parse(readFileSync('public/audio/final-remix/manifest.json','utf8'))
  const sources:AudioBufferSourceNode[]=[]
  const fetchFile=vi.fn(async (path:string,options:RequestInit)=>{
    expect(options.cache).toBe('no-store')
    calls.push(path)
    if(path.endsWith('.ogg') && failure==='network') throw new TypeError('offline')
    const missing=path.endsWith('.ogg') && failure==='http' || path.includes('/main.') && failure==='all'
    return {ok:!missing,arrayBuffer:async()=>path,json:async()=>manifest}
  })
  vi.stubGlobal('fetch',fetchFile)
  const node=()=>({gain:{},frequency:{},Q:{},connect:(target:AudioNode)=>target,start:vi.fn(),disconnect:vi.fn(),stop:vi.fn()})
  const mixer=new AudioMixer({
    currentTime:1,createGain:node,createBiquadFilter:node,createWaveShaper:node,createBufferSource:()=>{
      const source=node() as unknown as AudioBufferSourceNode
      sources.push(source)
      return source
    },
    async decodeAudioData(path:string) {
      if(path.endsWith('.ogg') && failure==='decode') throw Error('unsupported codec')
      if(!path.endsWith('.wav') && failure==='compressed') throw Error('unsupported codec')
      if(path.includes('/chunk-')) return {path,duration:12.8,length:614400,sampleRate:48000,numberOfChannels:2}
      return {path,duration:10}
    }
  } as unknown as BaseAudioContext)
  return {mixer,calls,sources,manifest,recover:()=>{failure=undefined}}
}

it.each(Object.values(charts).filter(c=>c.track!=='final-remix'))('warms $track main OGG exactly once and uses WAV for loops and cues',async({track})=>{
  const {mixer,calls}=audioFixture()
  await Promise.all([mixer.warm(track),mixer.warm(track)])
  const base='/audio/'+track
  expect(calls.filter(p=>p.includes('/main.'))).toEqual([base+'/main.ogg'])
  expect(calls.filter(p=>p.includes('/practice.'))).toEqual(track==='m1-transition'||isRemix(track)?[]:[base+'/practice.wav'])
  expect(calls.filter(p=>p.includes('/cues/')).every(p=>p.endsWith('.wav'))).toBe(true)
  const main=mixer.play(track+'/main','bgm',5.125)
  expect(main.buffer).toMatchObject({path:base+'/main.ogg'})
  expect(main.start).toHaveBeenCalledWith(5.125)
})

it('streams only the current and following FINAL chunks on the absolute sample grid',async()=>{
  const {mixer,calls,sources}=audioFixture()
  await Promise.all([mixer.warm('final-remix'),mixer.warm('final-remix')])
  const live:Map<string,AudioBuffer>=Reflect.get(mixer,'buffers')
  const cache:Map<string,Promise<AudioBuffer>>=Reflect.get(mixer,'cache')
  const chunks=(keys:Iterable<string>)=>[...keys].filter(k=>k.includes('chunk-'))
  const key=(i:number)=>'final-remix/chunk-'+String(i).padStart(2,'0')
  const origin=4.123
  mixer.play('final-remix/main','bgm',origin)
  for(let i=0;i<14;i++) {
    const active=i===13?[key(i)]:[key(i),key(i+1)]
    expect(chunks(live.keys())).toEqual(active)
    expect(chunks(cache.keys())).toEqual(active)
    expect(sources.length).toBe(Math.min(14,i+2))
    expect(sources[i].buffer).toMatchObject({path:'/audio/'+key(i)+'.wav',length:614400})
    expect(sources[i].start).toHaveBeenCalledWith(origin+i*614400/48000)
    sources[i].onended!(new Event('ended'))
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  expect(chunks(cache.keys())).toEqual([])
  expect(calls.filter(c=>c.includes('/final-remix/'))).toEqual(['/audio/final-remix/manifest.json',
    ...Array.from({length:14},(_,i)=>'/audio/'+key(i)+'.wav')])
})

it('rejects a misaligned or incomplete FINAL playlist before decoding, then allows a clean retry',async()=>{
  const {mixer,calls,manifest}=audioFixture()
  manifest.chunks[7].startFrame++
  await expect(mixer.warm('final-remix')).rejects.toThrow('Invalid FINAL chunk grid')
  manifest.chunks[7].startFrame--
  const last=manifest.chunks.pop()
  await expect(mixer.warm('final-remix')).rejects.toThrow('Invalid FINAL chunk grid')
  expect(calls.every(path=>path.endsWith('manifest.json'))).toBe(true)
  manifest.chunks.push(last)
  await mixer.warm('final-remix')
  expect(calls.filter(path=>path.includes('chunk-'))).toHaveLength(2)
})

it('does not restart an interrupted stream from a delayed ended callback',async()=>{
  const {mixer,sources,calls}=audioFixture()
  await mixer.warm('final-remix')
  mixer.play('final-remix/main','bgm',3)
  sources[0].onended!(new Event('ended'))
  mixer.stop()
  sources[1].onended!(new Event('ended'))
  await new Promise(resolve=>setTimeout(resolve,0))
  expect(sources).toHaveLength(2)
  expect(calls.some(k=>k.endsWith('chunk-03.wav'))).toBe(false)
  await mixer.warm('final-remix')
  mixer.play('final-remix/main','bgm',8)
  expect(sources[2].start).toHaveBeenCalledWith(8)
})

it.each(['network','http','decode'] as const)('falls back to AAC after an OGG %s failure',async reason=>{
  const {mixer,calls}=audioFixture(reason)
  await mixer.warm('ch04')
  await mixer.warm('ch04')
  expect(calls.filter(p=>p.includes('/main.'))).toEqual(['/audio/ch04/main.ogg','/audio/ch04/main.m4a'])
  const source=mixer.play('ch04/main','bgm',8.4)
  expect(source.buffer).toMatchObject({path:'/audio/ch04/main.m4a'})
  expect(source.start).toHaveBeenCalledWith(8.4)
})

it('uses the local WAV when neither compressed format decodes',async()=>{
  const {mixer,calls}=audioFixture('compressed')
  await mixer.warm('ch04')
  expect(calls.filter(p=>p.includes('/main.'))).toEqual(['/audio/ch04/main.ogg','/audio/ch04/main.m4a','/audio/ch04/main.wav'])
  const source=mixer.play('ch04/main','bgm',8.4)
  expect(source.buffer).toMatchObject({path:'/audio/ch04/main.wav'})
  expect(source.start).toHaveBeenCalledWith(8.4)
})

it('evicts a failed main so the next warmup can retry OGG',async()=>{
  const {mixer,calls,recover}=audioFixture('all')
  await expect(mixer.warm('ch07')).rejects.toThrow('main.wav')
  recover()
  await mixer.warm('ch07')
  expect(calls.filter(p=>p.includes('/main.'))).toEqual([
    '/audio/ch07/main.ogg','/audio/ch07/main.m4a','/audio/ch07/main.wav','/audio/ch07/main.ogg'
  ])
})

it('pins playing and future sources until the last end event, keeping the LRU and shared UI only',async()=>{
  const {mixer,calls}=audioFixture()
  await mixer.warm('ch07')
  const playing=mixer.play('ch07/main','bgm')
  const scheduled=mixer.play('ch07/main','bgm',300)
  const hit=mixer.play('hit_ch07_left','hit',100)
  await mixer.warm('ch01')
  await mixer.warm('ch02')
  const buffers:Map<string,AudioBuffer>=Reflect.get(mixer,'buffers')
  const promises:Map<string,Promise<AudioBuffer>>=Reflect.get(mixer,'cache')
  expect(buffers.has('ch07/practice')).toBe(false)
  expect(buffers.has('cues/hit_ch07_right')).toBe(false)
  expect(buffers.get('ch07/main')).toBe(scheduled.buffer)
  expect(scheduled.stop).not.toHaveBeenCalled()
  playing.onended!(new Event('ended'))
  expect(buffers.has('ch07/main')).toBe(true)
  scheduled.onended!(new Event('ended'))
  expect(buffers.has('ch07/main')).toBe(false)
  expect(promises.has('ch07/main')).toBe(false)
  expect(buffers.get('cues/hit_ch07_left')).toBe(hit.buffer)
  hit.onended!(new Event('ended'))
  expect(promises.has('cues/hit_ch07_left')).toBe(false)
  await mixer.warm('ch01')
  await mixer.warm('ch07')
  expect([...buffers.keys()].filter(k=>k.endsWith('/main')).sort()).toEqual(['ch01/main','ch07/main'])
  expect(calls.filter(p=>p.endsWith('ch07/main.ogg'))).toHaveLength(2)
  expect(calls.filter(p=>p.endsWith('ui_count_go.wav'))).toHaveLength(1)
})

it('budgets decoded stereo buffers through repeated full hub sweeps and releases shared medley cues',async()=>{
  const {mixer}=audioFixture()
  const sizes=new Map<string,number>()
  const buffers:Map<string,AudioBuffer>=Reflect.get(mixer,'buffers')
  let peak=0
  for(let i=0;i<3;i++) for(const track of ['ch04','ch01','ch06','ch07','ch02','remix-1','ch05','ch03','sebae','remix-2',
    'bongpang','ch10','ch11','signoff','final-remix'] as const) {
    await mixer.warm(track)
    expect([...buffers.keys()].filter(k=>k.endsWith('/main')).length).toBeLessThanOrEqual(2)
    if(track==='final-remix') {
      expect([...buffers.keys()].filter(k=>k.includes('/main') || k.includes('/chunk-')))
        .toEqual(['final-remix/chunk-00','final-remix/chunk-01'])
    }
    let bytes=0
    for(const k of buffers.keys()) {
      // Stereo 16-bit WAV converted to native float32 channel buffers.
      if(!sizes.has(k)) {
        const wav=readFileSync('public/audio/'+k+'.wav')
        sizes.set(k,wav.readUInt32LE(wav.indexOf('data')+4)*2)
      }
      bytes+=sizes.get(k)!
    }
    peak=Math.max(peak,bytes)
  }
  console.log('Peak retained PCM bytes',peak)
  expect(peak).toBeLessThan(45e6)
  await mixer.warm('ch01')
  await mixer.warm('ch06')
  expect(buffers.has('cues/hit_ch01_onair')).toBe(true)
  expect(buffers.has('cues/cue_ch12_mic_click')).toBe(false)
  expect(buffers.has('final-remix/main')).toBe(false)
})

it('drops a displaced warmup even when decoding completes out of order',async()=>{
  const {mixer}=audioFixture()
  await Promise.all([mixer.warm('ch07'),mixer.warm('ch04'),mixer.warm('ch01')])
  expect(()=>mixer.play('ch07/main','bgm')).toThrow(/Unprepared/)
  expect(()=>mixer.play('ch04/main','bgm')).not.toThrow()
  expect(()=>mixer.play('ch01/main','bgm')).not.toThrow()
})
