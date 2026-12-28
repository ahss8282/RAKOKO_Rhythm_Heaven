import { displayOrder, finalOrder, sectionBeats, firstSet, secondSet, isRemix, transitionSamplesFor, type Track } from './ChartLinter'
import banks from './banks.json'
import { publicUrl } from '../publicUrl'

export type Bus = 'bgm' | 'cue' | 'hit' | 'reaction' | 'transitions'
export const DEMO_CLICK='sfx_demo_click'
const setBank=firstSet.flatMap(id=>banks[id])
const secondBank=secondSet.flatMap(id=>banks[id])
const remixBank=[...displayOrder.flatMap(id=>banks[id]),'sfx_ch12_crt_off','cue_ch12_mic_click','hit_ch12_encore']
interface Chunk {file:string;startFrame:number;frames:number}
interface Playlist {sampleRate:number;chunks?:Chunk[]}
const chunkKey=(chunk:Chunk)=>'final-remix/'+chunk.file.slice(0,-4)
async function playlist() {
  const response=await fetch(publicUrl('audio/final-remix/manifest.json'),{cache:'no-store'})
  if(!response.ok) throw Error('Missing FINAL manifest')
  const {sampleRate,chunks}:Playlist=await response.json()
  const frames=sectionBeats*sampleRate*60/150
  if(chunks && (sampleRate!==48000 || chunks.length!==finalOrder.length || chunks.some((c,i)=>
    c.frames!==frames || c.startFrame!==frames*i || c.file!=='chunk-'+String(i).padStart(2,'0')+'.wav')))
    throw Error('Invalid FINAL chunk grid')
  return {sampleRate,chunks}
}
export const samplesFor = (track: Track) => track === 'm1-transition'
  ? [...banks.ch02, ...banks.ch06] : track==='final-remix'?remixBank:track==='remix-1'?setBank:
    track==='remix-2'?secondBank:banks[track]
const shared=new Set([...banks.ui,'cue_ch02_bell'].map(key=>'cues/'+key))
const mineAliases=new Map([['hit_ch07_repair','hit_ch07_left'],['hit_ch07_plant','hit_ch07_mine_plant']])

// Attack, depth in dB, recovery in seconds. Each cue owns its envelope.
export function duckProfile(name:string) {
  if(name.startsWith('anchor_')) return
  if(name.startsWith('cue_ch03_') && name!=='cue_ch03_fortune') return [.012,-4,.62]
  if(name==='cue_ch11_vibrato') return [.012,-4,.31]
  if(name==='cue_ch06_once_more') return [.012,-4,.35]
  if(name.startsWith('cue_ch05_') && name!=='cue_ch05_chat') return [.014,-4.5,.84]
  if(name.startsWith('cue_ch06_')) return [.012,name.includes('auto_')?-2:-3.5,.105]
  if(name.endsWith('shy') || name.endsWith('onyx')) return [.018,-5,.135]
  return [.014,-3.5,.104]
}

export class AudioMixer {
  private readonly cache = new Map<string, Promise<AudioBuffer>>()
  private readonly buffers = new Map<string, AudioBuffer>()
  private readonly playing = new Set<AudioBufferSourceNode>()
  private readonly recent = new Map<Track,Set<string>>()
  private readonly pins = new Map<string,number>()
  private readonly ducks = new Map<AudioBufferSourceNode, ConstantSourceNode>()
  private manifest?:Promise<Playlist>
  private playlist?:Playlist
  private generation=0
  onStreamError:(error:unknown)=>void=error=>console.error(error)
  private readonly presence: BiquadFilterNode
  readonly output: GainNode
  readonly buses: Record<Bus, GainNode>

  constructor(readonly ctx: BaseAudioContext) {
    const output = this.output = ctx.createGain()
    output.gain.value = .76
    // Zero-lookahead soft knee keeps transient sums below full scale without
    // adding compressor latency to the calibrated clock.
    const ceiling=ctx.createWaveShaper()
    ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
      const x=(i/2048-1)*4
      return Math.abs(x)<.60?x:Math.sign(x)*(.60+.12*Math.tanh((Math.abs(x)-.60)/.12))
    })
    const pad=ctx.createGain()
    pad.gain.value=.25
    output.connect(pad).connect(ceiling).connect(ctx.destination)
    this.presence = ctx.createBiquadFilter()
    this.presence.type = 'peaking'
    this.presence.frequency.value = 2000
    this.presence.Q.value = 2 / 3
    this.presence.connect(output)
    const bus = (gain: number, target: AudioNode = output) => {
      const b = ctx.createGain()
      b.gain.value = gain
      b.connect(target)
      return b
    }
    this.buses = { bgm: bus(1.18, this.presence), cue: bus(1.08), hit: bus(1.05), reaction: bus(.66), transitions: bus(1) }
  }

  private async decode(path:string) {
    const response=await fetch(publicUrl('audio/'+path),{cache:'no-store'})
    if(!response.ok) throw Error('Missing '+path)
    return this.ctx.decodeAudioData(await response.arrayBuffer())
  }

  private async load(key: string) {
    if (!this.cache.has(key)) {
      // One cache entry per logical sound, including concurrent warmups.
      // The native practice loop and transient samples remain lossless.
      const decoded = key.endsWith('/main')
        ? this.decode(key+'.ogg').catch(()=>this.decode(key+'.m4a')).catch(()=>this.decode(key+'.wav'))
        : this.decode(key+'.wav')
      const pending = decoded.then(buffer => {
        this.buffers.set(key, buffer)
        return buffer
      }).catch(e => { this.cache.delete(key); throw e })
      this.cache.set(key, pending)
    }
    return this.cache.get(key)!
  }
  private evict(key:string) {
    if(shared.has(key) || this.pins.has(key)) return
    for(const bank of this.recent.values()) if(bank.has(key)) return
    this.buffers.delete(key)
    this.cache.delete(key)
  }
  async warm(track?: Track) {
    if(!track) {await this.load('cues/cue_ch02_bell'); return}
    const bank = new Set([...samplesFor(track),...transitionSamplesFor(track)].map(n=>'cues/'+n))
    if(track!=='final-remix') bank.add(track+'/main')
    if(track!=='m1-transition') {
      if(!isRemix(track)) bank.add(track+'/practice')
      for(const n of banks.ui) if(n!==DEMO_CLICK || !isRemix(track)) bank.add('cues/'+n)
    }
    this.recent.delete(track)
    this.recent.set(track,bank)
    // A remix occupies both slots. Shared cue promises survive the switch.
    const capacity=[...this.recent.keys()].some(isRemix)?1:2
    if(this.recent.size>capacity) {
      while(this.recent.size>capacity) this.recent.delete(this.recent.keys().next().value!)
      for(const key of this.buffers.keys()) this.evict(key)
    }
    if(track==='final-remix') {
      this.manifest??=playlist().catch(error=>{this.manifest=undefined;throw error})
      this.playlist=await this.manifest
      if(this.recent.get(track)!==bank) return
      if(this.playlist.chunks) for(const chunk of this.playlist.chunks.slice(0,2)) bank.add(chunkKey(chunk))
      else bank.add(track+'/main')
    }
    // A slow decode can finish after a later selection has displaced this
    // bank. Check ownership again without invalidating a shared promise.
    await Promise.all([...bank].map(async key=>{
      await this.load(key)
      this.evict(key)
    }))
  }
  private startStream({sampleRate,chunks}:Required<Playlist>,origin:number):AudioBufferSourceNode {
    const generation=++this.generation
    const schedule=(index:number)=>{
      const chunk=chunks[index], key=chunkKey(chunk)
      const at=origin+chunk.startFrame/sampleRate
      const buffer=this.buffers.get(key)
      if(!buffer || buffer.numberOfChannels!==2 || buffer.sampleRate!==sampleRate || buffer.length!==chunk.frames)
        throw Error('Invalid decoded frames for '+key)
      if(at<this.ctx.currentTime) throw Error('Late audio chunk '+key)
      // Transfer ownership from warmup to the source. No playlist entry
      // holds decoded audio, including after cancellation or natural end.
      this.recent.get('final-remix')?.delete(key)
      const node=this.play(key,'bgm',at)
      const next=index+2
      if(next<chunks.length) {
        const advance=async()=>{
          if(generation!==this.generation) return
          const upcoming=chunkKey(chunks[next])
          await this.load(upcoming)
          try {
            if(generation===this.generation) schedule(next)
          } finally {this.evict(upcoming)}
        }
        if('startRendering' in this.ctx) {
          // Offline rendering can outrun fetch/decode. Pause one quantum
          // into the already scheduled neighbor while priming the next.
          const ctx=this.ctx as OfflineAudioContext
          void ctx.suspend(at+(chunk.frames+128)/sampleRate)
            .then(advance).catch(this.onStreamError).finally(()=>ctx.resume())
        } else {
          const release=node.onended!
          node.onended=event=>{
            release.call(node,event)
            void advance().catch(error=>{if(generation===this.generation) this.onStreamError(error)})
          }
        }
      }
      return node
    }
    const first=schedule(0)
    schedule(1)
    return first
  }

  playTransition(sound:string, when:number, gain=.62, boundary=Infinity) {
    // A late studio pickup has only 220 ms. Fade just the fill if needed,
    // leaving a clean 12 ms ahead of the next downbeat.
    return this.play(sound,'transitions',when,gain,false,boundary-.012)
  }

  play(name: string, bus: Bus, when = this.ctx.currentTime, volume = 1, loop = false, until = Infinity):AudioBufferSourceNode {
    if(bus==='bgm' && name==='final-remix/main' && this.playlist?.chunks)
      return this.startStream({sampleRate:this.playlist.sampleRate,chunks:this.playlist.chunks},when)
    if(bus==='hit') name=mineAliases.get(name)??name
    const key = bus === 'bgm' ? name : 'cues/' + name
    const buffer = this.buffers.get(key)
    if (!buffer) throw Error('Unprepared audio ' + name)
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    const start=Math.max(when,this.ctx.currentTime)
    const trim=until<start+buffer.duration
    if (volume === 1 && !trim) source.connect(this.buses[bus])
    else {
      const level = this.ctx.createGain()
      level.gain.value = volume
      if(trim) {
        level.gain.setValueAtTime(volume,Math.max(start,until-.012))
        level.gain.linearRampToValueAtTime(0,Math.max(start,until))
      }
      source.connect(level).connect(this.buses[bus])
    }
    const duck=bus==='cue' && duckProfile(name)
    if(duck) {
      const [attack,db,release]=duck
      const env=this.ctx.createConstantSource()
      const begin=Math.max(this.ctx.currentTime,start-attack)
      env.offset.setValueAtTime(0,begin)
      env.offset.linearRampToValueAtTime(db,start)
      env.offset.linearRampToValueAtTime(0,start+release)
      env.connect(this.presence.gain)
      env.start(begin)
      env.stop(start+release)
      this.ducks.set(source,env)
      env.onended=()=>{env.disconnect();this.ducks.delete(source)}
    }
    this.playing.add(source)
    this.pins.set(key,(this.pins.get(key)??0)+1)
    source.onended = () => {
      this.playing.delete(source)
      source.disconnect()
      const remaining=this.pins.get(key)!-1
      if(remaining) this.pins.set(key,remaining)
      else {
        this.pins.delete(key)
        this.evict(key)
      }
    }
    source.start(start)
    if(trim) source.stop(Math.max(start,until))
    return source
  }
  cancel(source:AudioBufferSourceNode) {
    source.stop()
    const env=this.ducks.get(source)
    if(env) {
      env.offset.cancelScheduledValues(0)
      env.disconnect()
      env.stop()
      this.ducks.delete(source)
    }
  }
  stop() {
    this.generation++
    for (const node of new Set([...this.playing,...this.ducks.keys()])) this.cancel(node)
    this.playing.clear()
  }
}
