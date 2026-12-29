import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TempoMap } from '../src/engine/TempoMap.ts'

// Use the installed grid independently of the chart driving gameplay.
export function trackTiming(track) {
  const read=name=>JSON.parse(readFileSync('public/audio/'+track+'/'+name+'.json','utf8'))
  const {sampleRate:rate,bars,practiceBars,files,chunks}=read('manifest')
  const map=new TempoMap(read('tempoMap').segments)
  const frames=map.beatToSample(bars*4,rate)
  const loopFrames=map.beatToSample(practiceBars*4,rate)
  assert.equal(files['main.wav'].frames,frames,track)
  assert.equal(files['main.ogg'].frames,frames,track)
  if(practiceBars) assert.equal(files['practice.wav'].frames,loopFrames,track)
  return {map,frames,loopFrames,rate,duration:frames/rate,loop:loopFrames/rate,chunks}
}
