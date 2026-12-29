// Count live decoded channel data, RGBA art and canvas backing stores
// after multiple complete bank sweeps. The browser process also has its own
// compositor, video driver and engine overhead outside these game resources.
import { trackTiming } from './track-timing.mjs'
import { runFinal } from './smoke-final.mjs'
import { checkFreshHub, checkPart, parts, setSwitch } from './hub-settings.mjs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const cdp=await page.context().newCDPSession(page)
  const errors={console:[],page:[],http:[]}
  page.on('pageerror',e=>{errors.page.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error') {errors.console.push(m.text());console.error(m.text())}})
  page.on('response',r=>{if(r.status()>=400) errors.http.push(r.url())})
  page.on('requestfailed',r=>errors.http.push(r.url()+' '+r.failure()?.errorText))
  await page.addInitScript(()=>{
    const canvases=[],images=[],audio=[]
    const ref=(refs,value)=>{refs.push(new WeakRef(value));return value}
    const create=document.createElement.bind(document)
    document.createElement=(name,...args)=>{
      const el=create(name,...args)
      return name==='canvas'?ref(canvases,el):el
    }
    const bitmap=window.createImageBitmap.bind(window)
    window.createImageBitmap=async(...args)=>ref(images,await bitmap(...args))
    const decode=BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData=async function(...args){
      return ref(audio,await decode.apply(this,args))
    }
    const live=refs=>refs.map(v=>v.deref()).filter(Boolean)
    const rgba=items=>items.reduce((bytes,el)=>bytes+4*el.width*el.height,0)
    window.footprint=()=>{
      const samples=live(audio)
      return {
        main:samples.filter(b=>b.duration>10).map(b=>b.duration),
        pcm:samples.reduce((bytes,b)=>bytes+4*b.length*b.numberOfChannels,0),
        art:rgba(live(images)),canvases:rgba([...live(canvases),document.querySelector('#game')])
      }
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  await checkFreshHub(page)
  await setSwitch(page,'unlockAll',true)
  await checkPart(page,1,true)
  const timings=Object.fromEntries(parts.flat().map(id=>[id,trackTiming(id)]))
  const playlist=timings['final-remix']
  const readings=[]
  async function measure(track,beat,previous) {
    await cdp.send('HeapProfiler.collectGarbage')
    const {main,pcm,art,canvases}=await page.evaluate(()=>window.footprint())
    const {usedSize}=await cdp.send('Runtime.getHeapUsage')
    readings.push({track,beat,previous,main,pcm,art,canvases,heap:usedSize,total:pcm+art+canvases+usedSize})
    if(track==='final-remix') {
      const frame=playlist.map.beatToSample(beat??0,playlist.rate)
      const index=playlist.chunks.findLastIndex(chunk=>chunk.startFrame<=frame)
      assert.deepEqual(main,playlist.chunks.slice(index,index+2).map(chunk=>chunk.frames/playlist.rate))
    } else {
      assert.ok(main.includes(timings[track].duration),track+' main missing from '+main)
      if(previous) assert.ok(main.includes(timings[previous].duration),previous+' main not retained')
    }
  }
  const [,part2,part3]=parts
  async function visit(track,previous) {
    await page.click('[data-part="'+(part2.includes(track)?2:part3.includes(track)?3:1)+'"]')
    await page.click('[data-track="'+track+'"]')
    await page.waitForSelector('body[data-view="play"] #game')
    if(!track.includes('remix')) {
      await page.waitForSelector('#game[data-phase="listen"]')
      await page.keyboard.press('Enter')
    }
    await page.waitForSelector('#game[data-phase="main"]')
    await page.waitForTimeout(160)
    if(previous!==null) await measure(track,undefined,previous)
    await page.click('#leave')
  }
  for(let i=0;i<3;i++) for(const track of ['ch04','ch01','ch06','ch02','remix-1',...part2,...part3]) {
    console.log('Hub sweep',i+1,track)
    await visit(track)
  }
  // Start each pair with a fresh context so prior banks cannot inflate a pair's result.
  const solos=parts.flat().filter(id=>!id.includes('remix'))
  for(const [i,a] of solos.entries()) for(const b of solos.slice(i+1)) {
    await page.reload()
    await visit(a,null)
    await visit(b,a)
    console.log('Standalone pair',a,b,readings.at(-1).pcm,readings.at(-1).total)
  }
  const pairs=readings.filter(r=>r.previous)
  assert.equal(pairs.length,66)
  await mkdir('test-results',{recursive:true})
  const run=await runFinal({page,out:'test-results',sample:beat=>measure('final-remix',beat)})
  console.table(readings.filter(r=>!r.previous))
  const peak=rows=>({MB:Math.max(...rows.map(r=>r.total))/1e6,pcmMB:Math.max(...rows.map(r=>r.pcm))/1e6})
  const pairPeak=peak(pairs)
  console.log("66 pairs",pairPeak)
  const final=peak(readings.filter(r=>r.track==='final-remix')),all=peak(readings)
  await writeFile('test-results/m6-wave3.json',JSON.stringify({run,errors,all,final,pairPeak,readings},null,2))
  await writeFile('test-results/m3-cache.json',JSON.stringify(readings,null,2))
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  assert.ok(readings.every(s=>s.pcm<45e6))
  for(const track of ['remix-1','remix-2']) {
    const rows=readings.filter(r=>r.track===track)
    assert.equal(rows.length,3)
    for(const row of rows) assert.ok(row.main.includes(timings[track].duration))
    console.log(track,peak(rows))
  }
  assert.ok(readings.every(s=>s.total<150e6))
  console.log('PASS · peak game memory',all,'FINAL',final,'console/page/HTTP 0/0/0')
} finally {
  await browser.close()
  await server.close()
}
