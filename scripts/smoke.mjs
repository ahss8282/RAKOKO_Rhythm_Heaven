import { trackTiming } from './track-timing.mjs'
import { parts } from './hub-settings.mjs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { checkPart, setSwitch } from './hub-settings.mjs'

const hardOnly=process.argv.includes('--hard-only')
const out=resolve('test-results',hardOnly?'hard-only':process.argv.includes('--final-only')?'remix-only':'')
await mkdir(out,{recursive:true})
const core=['ch01','ch02','ch04','ch06','ch07']
const soloTracks=parts.flat().filter(id=>!id.includes('remix'))
const timings=Object.fromEntries(parts.flat().map(track=>[track,trackTiming(track)]))
const studioMap=timings.ch06.map, shrineMap=timings.ch02.map
const grid=JSON.parse(await readFile('src/stages/ch06_patterns.json','utf8'))
const spell=JSON.parse(await readFile('src/stages/ch02_patterns.json','utf8'))
const vitest=JSON.parse(execFileSync(process.execPath,['node_modules/vitest/vitest.mjs','run','--reporter=json'],{encoding:'utf8'}))
assert.ok(vitest.success)
for(const gate of ['G1','G2','G3','G4','H1','H2','H3','H4','H5','H6','B1','B2','B3','B4','B5']) {
  assert.ok(vitest.testResults.some(t=>t.assertionResults.some(a=>a.fullName.includes(gate) && a.status==='passed')))
}
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const base=server.resolvedUrls.local[0]
console.log('Isolated QA preview',base)
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL || 'chrome'})
const page=await browser.newPage({viewport:{width:1280,height:720}})
const consoleErrors=[],pageErrors=[],httpErrors=[],captures=[]
page.on('pageerror',e=>pageErrors.push(e.message))
page.on('console',m=>{if(m.type()==='error') consoleErrors.push(m.text())})
page.on('response',r=>{if(r.status()>=400) httpErrors.push(r.url())})
page.on('requestfailed',r=>httpErrors.push(r.url()+' '+r.failure().errorText))
const scene=name=>page.waitForSelector('#game[data-scene="'+name+'"]',{timeout:10000})
const wait=ms=>page.waitForTimeout(ms)
const click=async selector=>{
  const track=selector.match(/^\[data-track="(.+)"\]$/)?.[1]
  if(track && track!=='m1-transition' && !await page.locator(selector).count())
    await page.click('[data-part="'+(track==='ch07'?2:track==='final-remix'?3:1)+'"]')
  await page.locator(selector).click()
}
const data=()=>page.evaluate(()=>({...document.getElementById('game').dataset}))
const broadcasts={
  hub:['오늘은 진짜 준비 다 해왔어','라하아 :haikoko:','방제에 진짜가 붙었네 ㅋㅋ'],
  ch01:['[데뷔] 오늘은 진짜 완벽한 오프닝','어 앞머리','대기 화면도 눈을 깜빡이네','데뷔 무사고 성공!!'],
  ch02:['폐기된 주문은 절대 안 읽습니다','아 뒤에 내가 안다 ㅋㅋ','폐기한 주문에 출석률 뭐임','소환진 완벽 전개!!'],
  ch04:['[2/26] 키몽이 생태조사 (익명 보장)','시트 켜자마자 조용해짐','연구 대상이 연구 중','생태조사 통계 완료!'],
  ch06:['모캡 캘리브레이션 금방 끝나요','바로 모캡이당','와 오자마자 m포즈','보정 완료!'],
  ch07:['[우주캠프] 테란 라코코 출격!','잠깐 건물 몇 개야','둘 다 터렛임 ㅋㅋ','우리마을의 영웅이야!!!']
}
async function checkBroadcast(channel,fresh=true) {
  const [title,a,b,clear]=broadcasts[channel]
  const {stream,divider,lines}=await page.evaluate(()=>({
    stream:document.querySelector('#title').textContent,
    divider:document.querySelector('#chatChannel').textContent,
    lines:[...document.querySelectorAll('#chat .row')].map(row=>[...row.childNodes].slice(2).map(n=>n.alt??n.textContent).join(''))
  }))
  assert.equal(stream,title)
  assert.ok(divider.startsWith(channel==='hub'?'채널 선택':'CH.'+({ch06:'03',ch07:'05'}[channel]??channel.slice(2))))
  if(fresh) {
    assert.ok(lines.length>=5 && lines.length<=32)
    assert.equal(new Set(lines.slice(0,5)).size,5)
    assert.ok(lines.includes(a) && lines.includes(b),channel+' / '+lines.join(' / '))
  } else assert.ok(lines.includes(clear),channel+' clear burst')
}
const cueErrorsMs={}
function checkChapterBank(sounds,chart,start) {
  const fills=sounds.filter(e=>e.name.startsWith('trn_'))
  const expected=chart.transitions??[]
  assert.deepEqual(fills.map(e=>e.name),expected.map(e=>e.sound))
  fills.forEach((e,i)=>assert.ok(Math.abs(e.at-start-timings[chart.track].map.beatToSec(expected[i].beat))<.001))
  for(const e of sounds) assert.ok(e.name===chart.track+'/main' || e.name.includes('_'+chart.track+'_') ||
    fills.includes(e),'Unexpected '+chart.track+' sound: '+e.name)
}
const checkSuspended=async()=>{
  await page.waitForFunction(()=>window.device?.state==='suspended' && window.suspends>0,null,{timeout:2500})
}
const readLog=async name=>{
  await page.waitForSelector('#log',{timeout:7000})
  const promise=page.waitForEvent('download')
  await click('#log')
  const path=resolve(out,name+'.json')
  await (await promise).saveAs(path)
  const log=JSON.parse(await readFile(path,'utf8'))
  await checkSuspended()
  if(!name.includes('remix')) await checkBroadcast(name==='m1-transition'?'ch06':name,false)
  const scheduled=await events()
  const main=scheduled.findLast(e=>e.name===name+'/main')
  assert.equal(main.file,name+'/main.ogg')
  const calls=scheduled.filter(e=>e.at>=main.at-.0001 && !(e.stopAt<=e.at) && /^(cue_|anchor_|sfx_)/.test(e.name))
  assert.equal(calls.length,log.chart.cues.length,name+' scheduled calls')
  let worst=0
  calls.forEach((call,i)=>{
    const cue=log.chart.cues[i]
    assert.equal(call.name,cue.name)
    worst=Math.max(worst,Math.abs(call.at-main.at-cue.beat*60/log.chart.tempo[0].bpm)*1000)
  })
  assert.ok(worst<=5,name+' cue timing '+worst+' ms')
  cueErrorsMs[name]=+worst.toFixed(6)
  console.log(name,log.score,'maximum cue error (ms)',worst.toFixed(3))
  return log
}
const capture=async (name,expected,include=false)=>{
  const state=await data()
  console.log('Capture',name,state)
  assert.equal(state.rail,'false')
  for(const [key,value] of Object.entries(expected)) assert.equal(state[key],value)
  if(include) {
    const channel=include<=2?'ch04':include===3?'ch02':'ch07'
    const [title]=broadcasts[channel]
    const visible=await page.evaluate(()=>{
      const chat=document.querySelector('#chat').getBoundingClientRect()
      return [...document.querySelectorAll('#chat .row')].filter(row=>{
        const box=row.getBoundingClientRect()
        return box.top>=chat.top+25 && box.bottom<=chat.bottom+1
      }).map(row=>row.textContent).join(' / ')
    })
    assert.equal(await page.innerText('#title'),title)
    assert.equal(await page.locator('aside.quiet').count(),0)
    if(channel==='ch04') assert.match(visible,/미자키몽|성인키몽|익명|생태조사|시트|연구|표 한 칸/)
    else if(channel==='ch02') assert.match(visible,/오닉스|폐기|소환|주문|종 울렸다/)
    else assert.match(visible,/터렛|마인|저그|테란|엘리/)
    if(channel==='ch07') await page.screenshot({path:resolve(out,'m35-panel-3.png')})
    const png=await page.screenshot({path:resolve(out,'m27-panel-'+include+'.png')})
    captures[include-1]=png.toString('base64')
  }
}

// Read Web Audio source names and native schedule times without injecting
// gameplay events, changing timing, or enabling a special rendering mode.
await page.addInitScript(()=>{
  const urls=new WeakMap()
  const fill=CanvasRenderingContext2D.prototype.fillText
  const blit=CanvasRenderingContext2D.prototype.drawImage
  const cachedText=new WeakMap()
  window.copy=new Set()
  window.chatAlphas=new Set()
  CanvasRenderingContext2D.prototype.fillText=function(...args) {
    const value=args[0]
    if(this.canvas.id==='game') {
      window.copy.add(value)
      if(value==='데뷔 LIVE') window.chatAlphas.add(this.globalAlpha)
    } else {
      if(!cachedText.has(this.canvas)) cachedText.set(this.canvas,new Set())
      cachedText.get(this.canvas).add(value)
    }
    return fill.apply(this,args)
  }
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
    // Credit cached text only once its bitmap actually reaches the stage.
    if(this.canvas.id==='game' && cachedText.has(image)) {
      for(const s of cachedText.get(image)) window.copy.add(s)
      cachedText.delete(image)
    }
    return blit.call(this,image,...args)
  }
  window.suspends=0
  for(const op of ['suspend','resume']) {
    const action=AudioContext.prototype[op]
    AudioContext.prototype[op]=function(...args) {
      window.device=this
      if(op==='suspend') window.suspends++
      return action.apply(this,args)
    }
  }
  const read=Response.prototype.arrayBuffer
  Response.prototype.arrayBuffer=async function() {
    const buffer=await read.call(this)
    urls.set(buffer,this.url.split('/audio/').at(-1))
    return buffer
  }
  const decode=BaseAudioContext.prototype.decodeAudioData
  BaseAudioContext.prototype.decodeAudioData=async function(buffer,...args) {
    const result=await decode.call(this,buffer,...args)
    urls.set(result,urls.get(buffer))
    return result
  }
  const start=AudioBufferSourceNode.prototype.start
  const stop=AudioBufferSourceNode.prototype.stop
  const sources=new WeakMap()
  window.scheduled=[]
  AudioBufferSourceNode.prototype.start=function(...args) {
    window.device=this.context
    const file=urls.get(this.buffer)
    const name=file.replace(/\.(wav|ogg)$/,'').replace('cues/','')
    const source={name,file,at:args[0],length:this.buffer.duration}
    window.scheduled.push(source)
    sources.set(this,source)
    return start.apply(this,args)
  }
  AudioBufferSourceNode.prototype.stop=function(...args) {
    const source=sources.get(this)
    if(source) source.stopAt=Math.min(source.stopAt??Infinity,Math.max(this.context.currentTime,args[0]??0))
    return stop.apply(this,args)
  }
})
const clearEvents=()=>page.evaluate(()=>{window.scheduled=[]})
const events=()=>page.evaluate(()=>window.scheduled)
const origin=async duration=>{
  await page.waitForFunction(d=>window.scheduled.some(s=>s.length===d),duration,{timeout:11000})
  return page.evaluate(d=>window.scheduled.filter(s=>s.length===d).at(-1).at,duration)
}
const until=time=>page.waitForFunction(t=>{
  const {contextTime,performanceTime}=window.device.getOutputTimestamp()
  return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=t-.005
},time,{polling:4,timeout:17000})
async function taps(at,beats) {
  for(const b of beats) {
    await until(at+shrineMap.beatToSec(b))
    await page.keyboard.press('a',{delay:18})
  }
}
const gridTaps=pattern=>grid.patterns[pattern].taps
const studioBeats=grid.sections.flatMap(({pattern},i)=>gridTaps(pattern).map(b=>b+i*grid.length))
const jitter=[-60,37,-44,46,31,-65,39,-48,50,-34]
async function human(at,beats,record=false) {
  for(const [i,b] of beats.entries()) {
    await until(at+studioMap.beatToSec(b)+jitter[i%jitter.length]/1000)
    if(i%4===2) await page.mouse.click(411,355)
    else await page.keyboard.press(i%2?'Space':'a',{delay:18})
    if(record && b===18) {
      await until(at+studioMap.beatToSec(b)+.162)
      await capture('N-pose',{studio:'pose',steps:'0',scene:'studio'})
    }
    if(record && b===38) {
      await until(at+studioMap.beatToSec(b)+.145)
      await capture('Double N-pose',{studio:'pose',pattern:'C',scene:'studio'})
    }
    if(record && b===73) {
      await until(at+studioMap.beatToSec(b)+.132)
      await capture('Warudo',{scene:'curtain',steps:'2'})
    }
    if(record && b===94) {
      await until(at+studioMap.beatToSec(b)+.225)
      await capture('finale',{studio:'result',reaction:'wave',steps:'4'})
    }
  }
}
async function quiet() {
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('aside')).opacity==='0.35',null,{timeout:1200})
  return page.innerText('#chat')
}
async function shrineFull(at) {
  const beats=[]
  let b=0
  for(const {pattern,count} of spell.sections) for(let i=0;i<count;i++) {
    const p=spell.patterns[pattern]
    beats.push(...p.responses.map(offset=>offset+b))
    b+=p.length
  }
  await taps(at,beats.slice(0,6))
  await until(at+shrineMap.beatToSec(11)+.141)
  await capture('폐기된 주문입니다',{scene:'spell',phase:'main',legion:'6'},3)
  await taps(at,beats.slice(6))
  const log=await readLog('ch02')
  assert.equal(log.score.miss,0)
  assert.equal(log.score.best,beats.length)
  await click('#return')
}

// Render the actual practice PCM through Chromium's native looping source.
// Compare 100 downbeats and the first frame of the independently queued main.
async function renderLoops(track) {
  // Only the sample-count comparison needs the local master.
  await page.route('**/audio/'+track+'/main.wav', route =>
    route.fulfill({path:'public/audio/'+track+'/main.wav'}), {times:1})
  const {rate,map,frames,loopFrames}=timings[track]
  assert.equal(loopFrames,map.beatToSample(16,rate))
  const exit=map.beatToSample(100*16,rate)/rate
  const maxDrift=await page.evaluate(async ({track,n,rate,frames,exit})=>{
    const context=new OfflineAudioContext(2,100*n+4800,rate)
    async function source(name,at,loop) {
      const node=context.createBufferSource()
      const ext=loop?'.wav':'.ogg'
      node.buffer=await context.decodeAudioData(await (await fetch('/audio/'+track+'/'+name+ext,{cache:'no-store'})).arrayBuffer())
      node.loop=loop
      node.connect(context.destination)
      node.start(at)
      return node
    }
    const practice=await source('practice',0,true)
    practice.stop(exit)
    const main=await source('main',exit,false)
    if(practice.buffer.length!==n) throw Error('Unexpected practice sample count')
    const mainWav=await context.decodeAudioData(await (await fetch('/audio/'+track+'/main.wav')).arrayBuffer())
    if(mainWav.length!==frames || main.buffer.length!==frames) throw Error('Main sample counts differ')
    const data=(await context.startRendering()).getChannelData(0)
    let drift=0
    for(let i=0;i<=100;i++){
      const reference=(i===100?main:practice).buffer.getChannelData(0)
      for(let sample=0;sample<4096;sample++) {
        if(data[i*n+sample]!==reference[sample])
          throw Error('PCM mismatch on downbeat '+i+' at sample '+sample)
      }
      const first=reference.findIndex(v=>Math.abs(v)>.01)
      const actual=data.subarray(i*n).findIndex(v=>Math.abs(v)>.01)
      drift=Math.max(drift,Math.abs(first-actual)*1000/rate)
    }
    return drift
  },{track,n:loopFrames,rate,frames,exit})
  console.log(track,'100 native loops, maximum drift (ms)',maxDrift)
  assert.equal(maxDrift,0)
  return maxDrift
}

const waitPhase=(step,phase)=>page.waitForFunction(([s,p])=>{
  // The hidden canvas retains the last phase while the next bank loads.
  if(document.body.dataset.view!=='play') return false
  const {step,phase}=document.querySelector('#game').dataset
  return step===String(s) && phase===p
},[step,phase],{timeout:11000})
function checkCount(sounds,main,track='final-remix') {
  const {map}=timings[track]
  const count=sounds.filter(s=>s.name.startsWith('ui_count_'))
  assert.deepEqual(count.map(c=>c.name),['ui_count_tick','ui_count_tick','ui_count_tick','ui_count_go'])
  count.forEach((c,i)=>assert.ok(Math.abs(main-c.at-map.beatToSec(4-i))<.0001))
  assert.ok(!sounds.some(s=>s.at>=count[0].at && s.at<main-.001 && /^(cue_|hit_|anchor_)/.test(s.name) && !(s.stopAt<=s.at)))
}
async function checkAutoSkip() {
  await setSwitch(page,'skipPractice',true)
  await page.reload()
  assert.equal(await page.isChecked('#skipPractice'),true)
  for(const track of ['ch01','ch10']) {
    if(track==='ch10') await click('[data-part="3"]')
    await clearEvents()
    await click('[data-track="'+track+'"]')
    await waitPhase(0,'count')
    assert.equal(await page.isVisible('#skip'),false)
    assert.equal(await page.isVisible('#demoHold'),false)
    await waitPhase(0,'main')
    const sounds=await events()
    assert.ok(!sounds.some(e=>e.name.endsWith('/practice')))
    checkCount(sounds,sounds.find(e=>e.name===track+'/main').at,track)
    await click('#leave')
  }
  await setSwitch(page,'skipPractice',false)
  await click('[data-track="ch10"]')
  await waitPhase(1,'listen')
  assert.ok(await page.isVisible('#skip'))
  assert.ok((await events()).some(e=>e.name==='ch10/practice'))
  await click('#leave')
  await page.reload()
  assert.equal(await page.isChecked('#skipPractice'),false)
  console.log('Auto-skip persisted ON, four-count to main at 150/180 BPM, OFF restored practice')
}

function checkLaunches(sounds,track,origin,beats) {
  const {map,rate}=timings[track]
  const launches=sounds.filter(e=>e.name==='hit_ch10_launch')
  const voices=sounds.filter(e=>e.name==='react_ch10_giteuk')
  assert.equal(launches.length,beats.length)
  assert.equal(voices.length,beats.length)
  for(const [i,beat] of beats.entries()) {
    const hit=launches[i], voice=voices[i]
    const end=Math.min(hit.at+hit.length,hit.stopAt??Infinity)
    assert.ok(hit.at<voice.at && end<=voice.at+1/rate)
    assert.equal(Math.round((voice.at-origin)*rate),map.beatToSample(beat,rate))
    const gap=origin+map.beatToSec(beat+4)-voice.at-voice.length
    assert.ok(gap>.8)
    console.log(track,'voice beat',beat,'0 frames error, no overlap, clearance (ms)',(gap*1000).toFixed(3),
      'from chart beat (ms)',(map.beatToSec(1)*1000).toFixed(3),'from live hit (ms)',((voice.at-hit.at)*1000).toFixed(3))
  }
}

async function lastTrial(name) {
  return (await events()).filter(s=>s.name===name).at(-1).at
}
async function skipTest(track,key) {
  await clearEvents()
  await click('[data-track="'+track+'"]')
  await waitPhase(1,'listen')
  await checkBroadcast(track)
  const at=await origin(timings[track].loop)
  await until(at+.12)
  await page.keyboard.down('a')
  await page.keyboard.press(key)
  const main=await origin(timings[track].duration)
  await waitPhase(0,'main')
  await page.keyboard.up('a')
  await until(main+.62)
  const sounds=await events()
  const mainIndex=sounds.findIndex(s=>s.name===track+'/main')
  assert.ok(sounds.slice(0,mainIndex).every(s=>s.stopAt<=main || s.at+s.length<=main))
  assert.ok(!sounds.some(s=>s.name.startsWith('hit_') && s.at>=main && !(s.stopAt<=s.at)))
  assert.equal((await data()).reaction,'idle')
  assert.ok(!(await page.innerText('#title')).includes('사고'))
  return main
}

const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rakoko_rhythm_save_v1')))
async function runChapter(track) {
  const spec=JSON.parse(await readFile('src/stages/'+track+'_patterns.json','utf8'))
  const {map,rate,loop:loopSec}=timings[track]
  assert.equal(map.beatToSec(1),60/spec.bpm)
  const two=track==='ch07'||track==='ch04'
  await clearEvents()
  await click('[data-track="'+track+'"]')
  await waitPhase(1,'listen')
  await checkBroadcast(track)
  const loop=await origin(loopSec)
  assert.equal(await page.evaluate(()=>window.device.state),'running')
  assert.ok((await events()).some(e=>e.file===track+'/practice.wav'))
  const bounds=await page.locator('#game').boundingBox()
  const play=async(at,id,practice,cycle=0)=>{
    const notes=spec.patterns[id]
    const hits=[...(notes.taps??[]),...(notes.left??[]),...(notes.right??[])].sort((a,b)=>a-b)
    for(const [idx,b] of hits.entries()) {
      const left=notes.left?.includes(b)
      const keys=two?left?['a','z','ArrowLeft']:['j','d','k','l','ArrowRight']:['Space','a','j','z']
      await until(at+map.beatToSec(b)+(practice?jitter[idx]/1000:0))
      if(idx%4===2 || idx%4===3)
        await page.mouse.click(bounds.x+bounds.width*(left?.25:.75),bounds.y+bounds.height*.53)
      else await page.keyboard.press(keys[(idx+Math.round((at-loop)/loopSec))%keys.length])
      if(practice) continue
      if(track==='ch01' && !cycle && idx===0) {
        await until(at+map.beatToSec(b)+.061)
        await capture('Debut stand',{scene:'booth',phase:'main',reaction:'Perfect'})
      } else if(track==='ch04' && ((!cycle && b===2) || (cycle===5 && b===14))) {
        await until(at+map.beatToSec(b)+.219)
        await capture(cycle?'성인키몽! + 익명 보호!':'미자키몽!',{
          scene:'fieldnote',phase:'main',lane:cycle?'right':'left',reaction:'Perfect'
        },cycle?2:1)
      } else if(track==='ch04' && cycle===4 && b===7) {
        await until(at+map.beatToSec(b)+.19)
        await capture('익명 보호!',{scene:'fieldnote',reaction:'Perfect'})
      } else if(track==='ch07' && !cycle && b===14) {
        await until(at+map.beatToSec(b)+.12)
        await capture('터렛 두 개 남았어요!',{scene:'turret',phase:'main',reaction:'Perfect'},4)
      } else if(track==='ch07' && (cycle===2 && b===6 || cycle===5 && b===15)) {
        await until(at+map.beatToSec(b)+(cycle===2?.143:.19))
        await capture(cycle===2?'Base defense':'Hero mine',{scene:'turret',phase:'main',reaction:'Perfect'})
      }
    }
  }
  const lessons=Object.keys(spec.patterns)
  for(const [i,id] of lessons.entries()) {
    await waitPhase(i+1,'listen')
    const at=loop+i*2*loopSec
    if(two && !i) {
      await page.keyboard.down('h')
      await waitPhase(1,'assist')
      await until(at+map.beatToSec(2)+.109)
      await capture(track+' left demo',{scene:track==='ch04'?'fieldnote':'turret',phase:'assist',lane:'left',reaction:'Perfect'})
      await until(at+map.beatToSec(6)+.105)
      assert.equal((await data()).lane,'right')
      await page.keyboard.up('h')
    }
    await waitPhase(i+1,'try')
    assert.equal((await data()).required,'1')
    await play(at+loopSec,id,true)
  }
  const duration=spec.sections.length*spec.length*60/spec.bpm
  const main=await origin(duration)
  checkCount(await events(),main,track)
  assert.equal(Math.round((main-loop)*rate),map.beatToSample(lessons.length*32+8,rate))
  assert.ok(!(await events()).some(s=>s.name==='ui_practice_retry'))
  await waitPhase(0,'main')
  for(const [i,id] of spec.sections.entries()) {
    const at=main+i*loopSec
    await play(at,id,false,i)
  }
  const log=await readLog(track)
  assert.equal(log.score.miss,0)
  assert.equal(log.score.best,{ch01:12,ch04:30,ch07:40}[track])
  if(track==='ch01') assert.deepEqual(await page.evaluate(()=>[...window.chatAlphas].map(a=>a.toFixed(6))),['0.880000'])
  if(track==='ch01') assert.ok(await page.evaluate(()=>['아직!  ·  쉬기','ON AIR','머리카락 움직이는데?','01/18 11:52'].every(s=>window.copy.has(s))))
  const sounds=(await events()).filter(s=>s.at>=main-.001)
  checkChapterBank(sounds,log.chart,main)
  if(two) {
    const counts=track==='ch07'?{left:8,right:8,mine_plant:8,mine_boom:16}:{reward:10,imcha:8,yeongcha:12}
    for(const [suffix,count] of Object.entries(counts))
      assert.equal(sounds.filter(s=>s.name==='hit_'+track+'_'+suffix).length,count,suffix)
    assert.equal(log.results.filter(r=>r.lane==='left').length,track==='ch04'?10:20)
    assert.equal(log.results.filter(r=>r.lane==='right').length,20)
    if(track==='ch07') assert.ok(await page.evaluate(()=>['본진 전소 · 터렛 2기 생존','펑! 마인 요격!','우리마을의 영웅이야','31:23 패자전 생존! · 아군 터렛 2 / 상대 0','PING!'].every(s=>window.copy.has(s))))
    assert.ok(await page.evaluate(()=>['L','R','A / ←','D / J / →'].every(s=>window.copy.has(s))))
  }
  await click('#return')
  await checkBroadcast('hub')
  if(track==='ch04') {
    assert.ok(await page.evaluate(()=>['미자키몽!','성인키몽!','익명!','보호!','██████','익명 보호!','성인 비율','24건','33%',
      '미자 10','성인 8','익명 6','익명성은 지켜드립니다~!!!','10대 · 고등학생','20대 · 평범한 회사원','30대 · 연구원',
      '비공개 · 공인이라 밝힐 수 없음','성인키몽 출석!','오늘도 야근 화이팅!','어?! 미자키몽 귀하다~','공부도 열심히 해!',
      '키몽이들 덕분에 정상인 같아요','STEP 1/3 · 미자키몽(A/←) · 성인키몽(D/J/→)',
      'STEP 2/3 · 익명 보호 2연타(D/J/→ ×2)','STEP 3/3 · 실전 시트 3종 분류'].every(s=>window.copy.has(s))))
    assert.ok((await saved()).stages.ch04.cleared)
    assert.equal('ch05MaskEnabled' in await saved(),false)
    assert.equal('unlocks' in await saved(),false)
    await page.reload()
    await page.waitForSelector('[data-track="ch04"]')
    assert.equal(await page.locator('#maskToggle').count(),0)
    await clearEvents()
    await click('[data-track="ch04"]')
    await waitPhase(1,'listen')
    await until(await origin(loopSec)+.718)
    await capture('Field note after reload',{scene:'fieldnote',phase:'listen'})
    assert.ok(await page.evaluate(()=>![...window.copy].some(s=>String(s).includes('양지 가면'))))
    await click('#leave')
  }
}

async function remix() {
  const {runFinal}=await import('./smoke-final.mjs')
  const result=await runFinal({page,out,click,clearEvents,events,until,origin,checkCount,readLog,saved})
  result.allClear=await page.isVisible('#allClear')
  assert.deepEqual([...consoleErrors,...pageErrors,...httpErrors],[])
  console.log('FINAL REMIX',result,{consoleErrors,pageErrors,httpErrors})
  await writeFile(resolve(out,'m3-smoke.json'),JSON.stringify({...result,consoleErrors,pageErrors,httpErrors,cueErrorsMs},null,2))
  return result
}
try {
  await page.goto(base)
  await page.evaluate(()=>document.fonts.ready)
  await wait(500)
  await checkBroadcast('hub')
  const {hubChecks,runSet}=await import('./smoke-m35.mjs')
  await hubChecks(page,out,click)
  await checkAutoSkip()
  assert.deepEqual([...consoleErrors,...pageErrors,...httpErrors],[])
  const room=await page.evaluate(async ()=>{
    const response=await fetch('/assets/bg_ch06_mocap.jpg')
    const image=await createImageBitmap(await response.blob())
    return [response.status,response.headers.get('content-type'),image.width/image.height]
  })
  assert.deepEqual(room,[200,'image/jpeg',16/9])
  await click('#settings')
  assert.equal(await page.isChecked('#chaos'),true)
  assert.equal(await page.isChecked('#assistRail'),false)
  assert.equal(await page.isChecked('#fps60'),false)
  await click('#settings')
  if(hardOnly) {
    const {hardProgression}=await import('./smoke-m35.mjs')
    await hardProgression({page,out,click,skipTest,readLog,until,saved})
    assert.deepEqual([...consoleErrors,...pageErrors,...httpErrors],[])
    console.log('Hard migration, records and 3/4 → 4/4 unlock passed',{consoleErrors,pageErrors,httpErrors})
  } else if(process.argv.includes('--hub-only')) {
    console.log('Hub checks passed',{consoleErrors,pageErrors,httpErrors})
  } else if(process.argv.includes('--m35-only')) {
    await page.setViewportSize({width:1824,height:1005})
    await setSwitch(page,'unlockAll',true)
    const at=await skipTest('ch07','Enter')
    for(const beat of [2,6,10,14]) {
      await until(at+timings.ch07.map.beatToSec(beat))
      await page.keyboard.press(beat%8===2?'a':'d')
    }
    await until(at+timings.ch07.map.beatToSec(14)+.12)
    assert.equal((await data()).reaction,'Perfect')
    await page.screenshot({path:resolve(out,'m35-panel-3.png')})
    await click('#leave')
    await runSet({page,out,click,clearEvents,events,until,origin,checkCount,readLog})
    await remix()
  } else if(process.argv.includes('--final-only')) {
    await setSwitch(page,'unlockAll',true)
    await remix()
  } else {
  const idle=async()=>{
    await click('#sync')
    await page.waitForFunction(()=>window.device?.state==='running')
    assert.equal(await page.getAttribute('#modal','data-state'),'IDLE')
    assert.equal(await page.innerText('#again'),'측정 시작')
    assert.equal(await page.innerText('#readout'),'준비가 되면 [측정 시작]을 누른 뒤, 1·2·3·4 준비 박자 후 8번 눌러주세요')
    assert.equal(await page.locator('#paws span, #taps .lit').count(),0)
  }
  await idle()
  await page.keyboard.press('a')
  await click('#drum')
  await page.locator('#offsetSlider').fill('15')
  await click('#minus')
  assert.equal(await page.innerText('#draft'),'+10ms')
  await click('#reset')
  assert.equal(await page.inputValue('#offsetSlider'),'0')
  assert.equal((await events()).length,0)
  // Hold the first fetch across a close/reopen to exercise stale warmups.
  const bell='**/audio/cues/cue_ch02_bell.wav'
  let unblock
  const pending=new Promise(resolve=>{unblock=resolve})
  await page.route(bell,async route=>{await pending;await route.continue()},{times:1})
  const request=page.waitForRequest(bell)
  await click('#again')
  await request
  assert.equal(await page.getAttribute('#modal','data-state'),'LOADING')
  assert.ok(await page.isDisabled('#again'))
  await click('#close')
  await idle()
  const loaded=page.waitForResponse(bell)
  unblock()
  await loaded
  await wait(150)
  assert.equal((await events()).length,0)
  assert.equal(await page.getAttribute('#modal','data-state'),'IDLE')
  await click('#again')
  await page.waitForFunction(()=>window.scheduled.length===24)
  assert.equal(await page.getAttribute('#modal','data-state'),'COUNT_IN')
  assert.equal(await page.innerText('#again'),'다시 측정')
  const metro=(await events())[0].at
  assert.ok((await events()).every((s,i)=>s.name==='cue_ch02_bell' && Math.abs(s.at-metro-i*.5)<.0001))
  await until(metro+.02)
  await page.keyboard.down('a')
  await click('#drum')
  await until(metro+.57)
  assert.equal(await page.innerText('#readout'),'준비! 1 · 2 · 3 · 4')
  await until(metro+1.5)
  await page.keyboard.down('a') // repeated keydown
  assert.equal(await page.locator('#paws span').count(),0)
  await page.keyboard.up('a')
  for(let i=0;i<8;i++) {
    await until(metro+2+i*.5+(i===0?-.07:.025))
    await page.keyboard.press('a')
    if(!i) {
      assert.equal(await page.getAttribute('#modal','data-state'),'MEASURING')
      await page.keyboard.press('a')
      assert.equal(await page.locator('#paws span').count(),1)
    }
  }
  assert.equal(await page.locator('#paws span').count(),8)
  assert.match(await page.innerText('#readout'),/측정 완료/)
  assert.equal(await page.getAttribute('#modal','data-state'),'COMPLETE')
  assert.equal(await page.innerText('#again'),'다시 측정')
  await clearEvents()
  await click('#again')
  await page.waitForFunction(()=>window.scheduled.length===24)
  await page.keyboard.press('Escape')
  await idle()
  assert.ok((await events()).slice(1).every(s=>s.stopAt<=s.at))
  await click('#reset')
  await click('#plus')
  await click('#apply')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rakoko.offset')),'5')
  await clearEvents()
  await idle()
  await click('#minus')
  await click('#apply')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rakoko.offset')),'0')
  assert.equal((await events()).length,0)
  await checkSuspended()
  console.log('Hub, room JPG, idle, stale loads, count-in, 8 calibrated taps and cancellation passed')

  // Exercise live play before writing any chat preference.
  assert.equal(await page.evaluate(()=>localStorage.getItem('rakoko.chaos')),null)
  await click('[data-track="ch02"]')
  await scene('practice')
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('aside')).opacity==='1',null,{timeout:1200})
  assert.ok(await page.isEnabled('#sticker'))
  await checkBroadcast('ch02')
  await page.waitForFunction(()=>document.querySelectorAll('#chat .row').length===6,null,{timeout:1500})
  await click('#pause')
  const paused=await page.innerText('#chat')
  await wait(1200)
  assert.equal(await page.innerText('#chat'),paused)
  await click('#pause')
  await page.waitForFunction(()=>document.querySelectorAll('#chat .row').length===7,null,{timeout:1500})
  await setSwitch(page,'chaos',false)
  await quiet()
  assert.ok(await page.isDisabled('#sticker'))
  await click('#leave')
  await page.reload()
  assert.equal(await page.isChecked('#chaos'),false)
  console.log('Default play chat visible and updating, pause/resume and persisted OFF passed')

  await clearEvents()
  await click('[data-track="ch02"]')
  await scene('practice')
  const practice=await origin(timings.ch02.loop)
  const chat=await quiet()
  await checkBroadcast('ch02')
  assert.equal((await data()).rail,'false')
  await waitPhase(1,'try')
  await taps(await lastTrial('cue_ch02_bell_1'),[2,3,6,7])
  await waitPhase(2,'try')
  const onyx=(await events()).filter(s=>s.name==='cue_ch02_onyx').at(-3).at
  await taps(onyx,[4,5,6,12,13,14])
  await waitPhase(3,'listen')
  await page.keyboard.down('h')
  await waitPhase(3,'assist')
  const shy=(await events()).filter(s=>s.name==='cue_ch02_shy').at(-2).at
  await until(shy+.895)
  await capture('shy demo',{scene:'practice',phase:'assist',step:'3'})
  await until(shy+1.43)
  await page.keyboard.up('h')
  await waitPhase(3,'try')
  const demoHits=(await events()).filter(s=>s.name.startsWith('hit_ch02_perfect') && s.at>=shy && s.at<shy+1.6)
  assert.equal(demoHits.length,2)
  const drift=Math.max(...demoHits.map((s,i)=>Math.abs(s.at-shy-[.8,1.4][i])))*1000
  assert.ok(drift<=5)
  await taps((await events()).filter(s=>s.name==='cue_ch02_shy').at(-2).at,[2,3.5,6,7.5])
  const main=await origin(timings.ch02.duration)
  checkCount(await events(),main,'ch02')
  assert.ok((await events()).every(s=>!s.name.endsWith('_miss')))
  await waitPhase(0,'main')
  assert.equal((await data()).rail,'false')
  assert.notEqual(await quiet(),chat)
  assert.ok(await page.locator('#chat img').count()>0)
  assert.ok(await page.isDisabled('#sticker'))
  const quietCount=await page.locator('#chat .row').count()
  assert.ok(Math.abs(quietCount-5-(main-practice)/3.2)<=1)
  console.log('CH.02 graduation, demo drift (ms)',drift,'practice span',main-practice)
  await taps(main,[1.5,2,3,6,7,10,11,14,15,18,19])
  await until(main+shrineMap.beatToSec(20.25))
  await capture('choir',{scene:'spell',legion:'10'})
  await until(main+shrineMap.beatToSec(22)+.158)
  await page.keyboard.press('a')
  await wait(250)
  await capture('glare',{scene:'spell',reaction:'splat',legion:'7'})
  const shrineSounds=(await events()).map(e=>e.name)
  assert.ok(shrineSounds.includes('hit_ch02_whiff') && shrineSounds.includes('hit_ch02_miss'))
  assert.equal(shrineSounds.filter(s=>s==='react_ch02_phrase_clear').length,5)
  const priorSuspends=await page.evaluate(()=>window.suspends)
  await page.keyboard.press('Escape')
  await checkSuspended()
  assert.equal(await page.evaluate(()=>window.suspends),priorSuspends+1)

  await clearEvents()
  await click('[data-track="ch06"]')
  await waitPhase(1,'listen')
  await checkBroadcast('ch06')
  const rehearsal=await origin(timings.ch06.loop)
  assert.equal((await data()).required,'1')
  assert.equal(await page.innerText('#hint'),grid.patterns.A.hint)
  await until(rehearsal+studioMap.beatToSec(6.1))
  await capture('Step 1',{step:'1',phase:'listen',studio:'walk',steps:'0'})
  await waitPhase(1,'try')
  await human(rehearsal+studioMap.beatToSec(16),gridTaps('A'))
  await waitPhase(2,'listen')
  assert.equal(await page.innerText('#hint'),grid.patterns.B.hint)
  await waitPhase(2,'try')
  await human(rehearsal+studioMap.beatToSec(48),gridTaps('B'))
  await waitPhase(3,'listen')
  assert.equal(await page.innerText('#hint'),grid.patterns.C.hint)
  await waitPhase(3,'try')
  await human(rehearsal+studioMap.beatToSec(80),gridTaps('C'))
  const studio=await origin(timings.ch06.duration)
  const trials=await events()
  checkCount(trials,studio,'ch06')
  assert.ok(trials.every(s=>!s.name.endsWith('_miss') && s.name!=='ui_practice_retry'))
  assert.equal(Math.round((studio-rehearsal)*48000),studioMap.beatToSample(104))
  const loop=trials.find(s=>s.name==='ch06/practice')
  assert.equal(Math.round((loop.stopAt-loop.at)*48000),studioMap.beatToSample(96))
  const dings=trials.filter(s=>s.name==='cue_ch06_ding_1' && s.at<studio)
  assert.deepEqual(dings.map(e=>Math.round((e.at-rehearsal)*48000)),
    ['A','A','B','B','C','C'].flatMap((id,i)=>grid.patterns[id].calls.cue_ch06_ding_1.map(b=>studioMap.beatToSample(i*16+b))))
  console.log('CH.03 jitter practice A → B → C → main, PCM downbeats verified')
  await waitPhase(0,'main')
  await taps(studio,[.5])
  await human(studio,studioBeats,true)
  const log=await readLog('ch06')
  assert.equal(log.score.best,36)
  assert.equal(log.score.miss,0)
  assert.ok(log.results.every(r=>r.kind==='tap'))
  assert.ok(log.results.some(r=>r.deltaMs< -25) && log.results.some(r=>r.deltaMs>25))
  const bank=(await events()).filter(e=>e.at>=studio-.001)
  checkChapterBank(bank,log.chart,studio)
  assert.ok(bank.some(e=>e.name==='hit_ch06_barely'))
  assert.equal(bank.filter(e=>e.name==='hit_ch06_complete').length,5)
  assert.equal(bank.filter(e=>e.name==='cue_ch06_once_more').length,2)
  assert.equal(bank.filter(e=>e.name.startsWith('hit_ch06_curtain_')).length,4)
  const calls=bank.filter(e=>e.name.startsWith('cue_'))
  assert.equal(calls.length,log.chart.cues.length)
  calls.forEach((e,i)=>{
    assert.equal(e.name,log.chart.cues[i].name)
    assert.ok(Math.abs(e.at-studio-studioMap.beatToSec(log.chart.cues[i].beat))<.001)
  })
  await clearEvents()
  await click('#retry')
  const failed=await origin(timings.ch06.duration)
  await scene('studio')
  await checkBroadcast('ch06')
  await click('#settings')
  await click('#assistRail')
  await wait(80)
  assert.equal((await data()).rail,'true')
  await click('#assistRail')
  await click('#settings')
  assert.equal((await data()).rail,'false')
  await until(failed+studioMap.beatToSec(14.8))
  const lost=await data()
  assert.equal(lost.reaction,'tracking-lost')
  assert.ok(await page.evaluate(()=>window.copy.has('발 꼬였다 ㅋㅋ')))
  console.log('CH.03 missed steps showed the updated broadcast reaction')
  assert.equal((await events()).filter(e=>e.name==='hit_ch06_miss').length,4)
  assert.ok(!(await events()).some(e=>e.name==='hit_ch06_complete'))
  await page.waitForFunction(()=>document.querySelector('#chat').textContent.includes('트래킹 튕겼다 ㅋㅋ'),null,{timeout:1800})
  assert.equal(await page.innerText('#title'),broadcasts.ch06[0])
  await click('#leave')

  // Real mouse chords plus cancellation must not strand H or the right button.
  await clearEvents()
  await click('[data-track="ch06"]')
  await waitPhase(1,'listen')
  await page.locator('#game').hover()
  await page.mouse.down()
  await page.mouse.down({button:'right'})
  await waitPhase(1,'assist')
  await page.keyboard.down('h')
  await page.mouse.up()
  await page.mouse.up({button:'right'})
  await page.keyboard.up('h')
  await page.mouse.down({button:'right'})
  await page.mouse.down()
  await page.locator('#game').dispatchEvent('pointercancel',{pointerId:1,isPrimary:true})
  await page.mouse.up({button:'right'})
  await page.mouse.up()
  await page.keyboard.down('h')
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await waitPhase(1,'try')
  await page.keyboard.up('h')
  await page.locator('#demoHold').hover()
  await page.mouse.down()
  await waitPhase(1,'assist')
  await page.mouse.up()
  await click('#leave')
  console.log('Mouse chords, H, pointer cancellation, blur and demo pill passed')

  await page.goto(base+'?track=m1-transition')
  await page.evaluate(()=>document.fonts.ready)
  await click('[data-track="m1-transition"]')
  await scene('spell')
  const cut=await origin(44.8)
  const spellChat=await quiet()
  await checkBroadcast('ch02')
  await taps(cut,[2,3,6,7,10,11])
  await until(cut+6.32)
  await page.keyboard.down('a')
  await scene('studio')
  await until(cut+6.57)
  await page.keyboard.up('a')
  const studioChat=await quiet()
  assert.notEqual(studioChat,spellChat)
  assert.doesNotMatch(studioChat,/오닉스|00:21/)
  await checkBroadcast('ch06')
  await taps(cut+6.4,studioBeats)
  const proof=await readLog('m1-transition')
  assert.equal(proof.score.best,42)
  assert.equal(proof.score.miss,0)
  assert.ok(proof.results.every(r=>r.kind==='tap'))
  assert.deepEqual(proof.chart.notes.slice(6),log.chart.notes.map(n=>({...n,beat:n.beat+16})))
  assert.equal((await saved()).accidentFreeDays,1) // QA cut is unranked
  await wait(400)
  assert.match(await page.innerText('#chat'),/오픈더도어!!!/)
  await click('#return')
  await checkBroadcast('hub')

  await skipTest('ch06','Tab')
  await page.keyboard.press('Escape')
  // Keep the full 1280 x 720 canvas at native resolution alongside live chat.
  await page.setViewportSize({width:1824,height:1005})
  await setSwitch(page,'chaos',true)
  const retry=await skipTest('ch02','Enter')
  await shrineFull(retry)
  await page.goto(base)
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('#maskToggle').count(),0)
  for(const track of ['ch01','ch04','ch07']) await runChapter(track)
  await setSwitch(page,'chaos',false)
  await page.setViewportSize({width:1280,height:720})
  await page.reload()
  await page.evaluate(()=>document.fonts.ready)
  const save=await saved()
  assert.equal(save.accidentFreeDays,5)
  assert.equal(await page.textContent('#days'),'05')
  assert.equal(await page.locator('.record:visible').count(),4)
  assert.equal(await page.isChecked('#unlockAll'),false)
  await checkPart(page,1,true)
  for(const track of core) {
    if(track==='ch07') await click('[data-part="2"]')
    const stat=save.stages[track]
    assert.ok(stat.cleared && stat.bestStreak>0 && stat.plays===1)
    assert.match(await page.innerText('[data-track="'+track+'"] .record'),/✓\s+[SAB]/)
  }
  await checkPart(page,2,false,1)
  await click('[data-part="1"]')
  assert.equal(await page.locator('#maskToggle').count(),0)
  await wait(350)
  await page.screenshot({path:resolve(out,'m27-hub.png')})
  for(const track of ['ch04','ch07']) {
    const {map}=timings[track]
    const wrongAt=await skipTest(track,'Enter')
    await until(wrongAt+map.beatToSec(2))
    await page.keyboard.press('j')
    await page.waitForSelector('[data-reaction="wrong-lane"][data-lane="right"]',{timeout:1000})
    assert.ok((await events()).some(s=>s.name==='hit_'+track+'_wrong'))
    await page.keyboard.press('Space')
    await page.waitForSelector('#game[data-space=true]',{timeout:1000})
    assert.ok(await page.evaluate(()=>window.copy.has('2버튼 스테이지! A / ← 또는 D / J / →')))
    await until(wrongAt+map.beatToSec(6))
    await page.keyboard.press('ArrowRight')
    await page.waitForSelector('#game[data-reaction="Perfect"]',{timeout:1000})
    assert.equal((await data()).space,'false')
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    const bounds=await page.locator('#game').boundingBox()
    const points=[1,2].map(id=>({id,x:bounds.x+bounds.width*(id===1?.23:.78),y:bounds.y+bounds.height*.5}))
    for(const id of [1,2]) {
      await until(wrongAt+map.beatToSec(id===1?10:14))
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points.slice(0,id)})
      await page.waitForSelector('#game[data-reaction="Perfect"][data-lane="'+(id===1?'left':'right')+'"]',{timeout:700})
      assert.equal((await data()).phase,'main')
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await cdp.detach()
    await click('#leave')
  }
  assert.deepEqual(await saved(),save)
  assert.equal(captures.filter(Boolean).length,4)
  // A failed broadcast resets days, preserving earned ranks.
  const ng=await skipTest('ch01','Enter')
  await until(ng+timings.ch01.map.beatToSec(35))
  await page.keyboard.press('z')
  await page.waitForFunction(()=>window.copy.has('아직 나오시면 안 됩니다!!'),null,{timeout:1300})
  await page.waitForSelector('#return',{timeout:13500})
  assert.match(await page.innerText('#chat'),/오프닝 한 번 더!/)
  assert.equal(await page.innerText('.stamp'),'C')
  assert.equal(await page.textContent('#days'),'00')
  assert.deepEqual((await saved()).stages.ch01,{...save.stages.ch01,plays:2})
  assert.deepEqual((await saved()).stages.ch04,save.stages.ch04)
  await click('#return')
  await setSwitch(page,'chaos',true)
  await page.setViewportSize({width:390,height:844})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.setViewportSize({width:1280,height:720})
  const loopDrift={}
  for(const track of soloTracks) loopDrift[track]=await renderLoops(track)
  await runSet({page,out,click,clearEvents,events,until,origin,checkCount,readLog})
  const {playPart2}=await import('./smoke-m4.mjs')
  await playPart2(page)
  await checkPart(page,2,true)
  await click('[data-part="3"]')
  await checkPart(page,3,false)
  const {playPart3}=await import('./smoke-m5.mjs')
  await playPart3(page)
  const part3=await events()
  checkLaunches(part3,'ch10',part3.find(e=>e.name==='ch10/main').at,[60,76,92])
  await checkPart(page,3,true)
  const final=await remix()
  checkLaunches(await events(),'final-remix',final.starts[0].time,[316])
  assert.ok(final.allClear)
  assert.equal(Object.values((await saved()).stages).filter(s=>s.cleared).length,15)
  assert.equal(await page.isChecked('#unlockAll'),false)
  assert.deepEqual([...consoleErrors,...pageErrors,...httpErrors],[])
  const checks=[
    ['G1','Independent audio banks',log.score.best+' studio hits   /   0 crossovers'],
    ['G2','Input reactions','4 bots × 5 stages   /   whiff & glare'],
    ['G3','Charts & guide','15 tracks + QA cut / rail off'],
    ['G4','Calibration','A/B/C/B/B/C, 4 curtain steps, '+proof.score.best+' cut combo'],
    ['G5','Public hub and calibration','4 / 5 OPEN × 3 → 5 / 5 by toggle or four clears, idle 0 bells, manual 24 bells, 8 measured taps'],
    ['G6','Practice','Five graduations, H1–H6, jitter, right/left chords, touch target, Enter and Tab'],
    ['B1–B5','CH.04 + CH.07','Wrong lane, chord, Space, jitter, multitouch and H demo'],
    ['M2.6','Audio and rendering','OGG main, WAV loops, idle suspend, chat alpha 0.88, sheet classifications and keys'],
    ['M2.7','Survey and live chat','24 age/privacy rows, 6 feeds, default ON, persisted OFF, pause, cut, clear/retry and full viewport captures'],
    ['M2','Persistence and lanes','5 ranks, CH.04 reload, wrong lane, CH.06 miss line'],
    ['M3','Final remix',final.score.best+' taps, 15 ranks, ALL CLEAR, FEVER and offline celebration']
  ]
  await page.evaluate(()=>document.fonts.ready)
  assert.deepEqual([...consoleErrors,...pageErrors,...httpErrors],[])
  const report={checks,save:await saved(),sheet:final.sheet,final,cueErrorsMs,full:true,consoleErrors,pageErrors,httpErrors,loopDrift,drift,bank}
  console.log("15/15 PASS", {loopDrift})
  console.log(checks,{consoleErrors,pageErrors,httpErrors})
  await writeFile(resolve(out,'smoke.json'),JSON.stringify(report,null,2))
  }
} catch(error) {
  console.error(await data().catch(()=>null),{consoleErrors,pageErrors,httpErrors})
  await page.screenshot({path:resolve(out,'failure.png')})
  throw error
} finally {
  await browser.close()
  await server?.close()
}
