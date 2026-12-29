import { TempoMap } from '../src/engine/TempoMap'
import { AudioMixer } from '../src/engine/AudioMixer'
import { Reactions } from '../src/stages/Reactions'
import { demonstration } from '../src/stages/PracticeController'
import { charts, playFeedback } from '../src/stages/Session'
import type { Track } from '../src/engine/ChartLinter'

export async function render(track:Track) {
  const chart=charts[track]
  const map=new TempoMap(chart.tempo)
  const ctx=new OfflineAudioContext(2,map.beatToSample(chart.length),48000)
  const mixer=new AudioMixer(ctx)
  let streamError:unknown
  mixer.onStreamError=error=>{streamError=error}
  mixer.output.gain.value=.95
  await mixer.warm(chart.track)
  mixer.play(chart.track+'/main','bgm',0)
  for(const cue of chart.cues) mixer.play(cue.name,'cue',map.beatToSec(cue.beat),cue.gain)
  for(const {beat,sound,gain} of chart.transitions??[])
    mixer.playTransition(sound,map.beatToSec(beat),gain,map.beatToSec(Math.floor(beat)+1))
  const reactions=new Reactions(chart)
  for(const {row,...feedback} of demonstration(chart)) {
    playFeedback(mixer,feedback,row.sec,reactions.nextCall(row.sec)-.004)
  }
  const buffer=await ctx.startRendering()
  if(streamError) throw streamError
  const pcm=new Float32Array(buffer.length*2)
  for(let ch=0;ch<2;ch++) buffer.getChannelData(ch).forEach((v,i)=>pcm[i*2+ch]=v)
  const data=new Uint8Array(pcm.buffer)
  const chunks=[]
  for(let i=0;i<data.length;i+=32766) chunks.push(btoa(String.fromCharCode(...data.subarray(i,i+32766))))
  return chunks.join('')
}

// An isolated QA context compares actual scheduled Web Audio output with
// every master sample. The full reference buffer is never loaded in game.
export async function verifyChunks() {
  const chart=charts['final-remix']
  const ctx=new OfflineAudioContext(2,new TempoMap(chart.tempo).beatToSample(chart.length),48000)
  const mixer=new AudioMixer(ctx)
  const errors:unknown[]=[]
  mixer.onStreamError=error=>errors.push(error)
  await mixer.warm('final-remix')
  mixer.buses.bgm.disconnect()
  mixer.buses.bgm.gain.value=1
  mixer.buses.bgm.connect(ctx.destination)
  mixer.play('final-remix/main','bgm',0)
  const actual=await ctx.startRendering()
  if(errors.length) throw errors[0]
  const master=await ctx.decodeAudioData(await (await fetch('/audio/final-remix/main.wav')).arrayBuffer())
  if(master.length!==actual.length || master.numberOfChannels!==2) throw Error('Master format mismatch')
  for(let ch=0;ch<2;ch++) {
    const a=actual.getChannelData(ch),b=master.getChannelData(ch)
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) throw Error('PCM mismatch at frame '+i+' channel '+ch)
  }
  return actual.length
}
