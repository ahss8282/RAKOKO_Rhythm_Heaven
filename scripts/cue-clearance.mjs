// Read-only timing audit. Compile the same chart and drill builders as the game.
import { build } from 'vite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'scripts/audit-charts.ts',formats:['es']}}})
const {charts,practiceSteps,displayOrder,channelCode,supportedBpms}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))

const durations=new Map()
function durationMs(name) {
  if(durations.has(name)) return durations.get(name)
  const wav=readFileSync('public/audio/cues/'+name+'.wav')
  assert.equal(wav.toString('ascii',8,12),'WAVE')
  let bytesPerSec,bytes
  for(let i=12;i+8<=wav.length;) {
    const tag=wav.toString('ascii',i,i+4), size=wav.readUInt32LE(i+4)
    if(tag==='fmt ') {
      assert.equal(wav.readUInt16LE(i+8),1)
      bytesPerSec=wav.readUInt32LE(i+16)
    }
    if(tag==='data') bytes=size
    i+=8+size+(size%2)
  }
  assert.ok(bytesPerSec>0 && bytes>0,name)
  const ms=bytes*1000/bytesPerSec
  durations.set(name,ms)
  return ms
}

const stages=displayOrder.map(track=>{
  const programs=[charts[track],...practiceSteps[track].map(step=>step.chart)]
  const events=programs.flatMap((chart,i)=>{
    // Simultaneous layers (e.g. shrine anchors) have the same onset.
    // The end of a drill is the downbeat of the next repetition.
    const timeline=[...chart.cues,...chart.notes,...chart.transitions??[],{beat:chart.length,kind:'end'}]
      .sort((a,b)=>a.beat-b.beat)
    return chart.cues.map(({name,beat})=>{
      const next=timeline.find(event=>event.beat>beat)
      return {program:i?'drill '+i:'main',beat,name,next:next.name??next.sound??next.kind,
        gap:next.beat-beat,ms:durationMs(name)}
    })
  })
  const limits=supportedBpms.map(bpm=>{
    const rows=events.map(e=>({...e,margin:e.gap*60000/bpm-e.ms}))
    return {bpm,...rows.sort((a,b)=>a.margin-b.margin)[0],overlaps:rows.filter(e=>e.margin<0).length}
  })
  return {chapter:channelCode(track),track,drills:programs.length-1,cues:events.length,
    shortestGap:Math.min(...events.map(e=>e.gap)),limits}
})
if(process.argv.includes('--json')) console.log(JSON.stringify(stages,null,2))
else {
  for(const {chapter,track,drills,cues,shortestGap,limits} of stages) {
    const active=limits.find(e=>e.bpm===charts[track].tempo[0].bpm)
    console.log(chapter,track,drills,'drills',cues,'cues',shortestGap,'beats min')
    console.log(' ',active.program,active.beat,active.name,active.ms.toFixed(3),'ms →',active.next,active.gap,'beats')
    for(const e of limits) console.log(' ',e.bpm,e.margin.toFixed(3),'ms',e.overlaps,'overlaps',
      e.name===active.name && e.gap===active.gap?'':e.name+' '+e.ms.toFixed(3)+' ms / '+e.gap+' beats')
  }
}
