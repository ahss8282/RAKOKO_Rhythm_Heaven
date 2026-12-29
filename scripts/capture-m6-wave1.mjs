// Test the built game with Playwright keydowns. Observe the Web Audio output
// timestamp without seeking, replacing the clock or sending fabricated scores.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { captureTarget } from './capture-target.mjs'
import { setSwitch } from './hub-settings.mjs'

const target=captureTarget('M6_SHEET','m6-wave1-sheet.png')
const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
const server=await preview({configFile:false,build:{outDir:'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
const captures=[]
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1600,height:1000},hasTouch:true})
  page.on('console',msg=>{if(msg.type()==='error') errors.console.push(msg.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',res=>{if(res.status()>=400) errors.http.push(res.status()+' '+res.url())})
  page.on('requestfailed',req=>errors.http.push(req.url()+' '+req.failure()?.errorText))
  await page.addInitScript(()=>{
    const files=new WeakMap()
    const read=Response.prototype.arrayBuffer, decode=BaseAudioContext.prototype.decodeAudioData
    Response.prototype.arrayBuffer=async function(){
      const bytes=await read.call(this)
      files.set(bytes,this.url.split('/').at(-1))
      return bytes
    }
    BaseAudioContext.prototype.decodeAudioData=async function(bytes,...args){
      const buffer=await decode.call(this,bytes,...args)
      files.set(buffer,files.get(bytes))
      return buffer
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const file=files.get(this.buffer)
      if(file==='practice.wav' || file==='main.ogg' || file==='main.wav' || file==='chunk-00.wav') {
        window.device=this.context
        window.origin=args[0]
      }
      if(file==='sfx_demo_click.wav') window.clicks.push(args[0])
      return start.apply(this,args)
    }
    window.clicks=[]
  })
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await setSwitch(page,'unlockAll',true)
  await page.evaluate(()=>document.fonts.ready)
  const phase=mode=>page.waitForSelector('body[data-view=play] #game[data-phase="'+mode+'"]')
  let beatSec
  const until=beat=>page.waitForFunction(b=>{
    const {contextTime,performanceTime}=window.device.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.origin+b-.006
  },beat*beatSec,{polling:4,timeout:16000})
  const scene=async name=>assert.equal(await page.getAttribute('#game','data-scene'),name)
  async function snap(index,name) {
    await scene(name)
    captures[index]=await page.locator('#game').evaluate(canvas=>canvas.toDataURL('image/png').split(',')[1])
  }
  async function open(part,id) {
    beatSec=60/charts[id].tempo[0].bpm
    await page.click('[data-part="'+part+'"]')
    await page.evaluate(()=>{window.clicks=[];window.origin=null})
    await page.click('[data-track="'+id+'"]')
    await phase(id.includes('remix')?'main':'listen')
  }
  async function demoButton(id,touch) {
    const game=await page.locator('#game').boundingBox(),pill=await page.locator('#demoHold').boundingBox()
    const x=game.x+game.width*1115/1280
    const y=game.y+game.height*(['ch01','ch02','ch06'].includes(id)?672:48)/720
    assert.ok(Math.abs(x-pill.x-pill.width/2)<1 && Math.abs(y-pill.y-pill.height/2)<1,id+' demo alignment')
    assert.ok(Math.abs(pill.width-game.width*282/1280)<1 && Math.abs(pill.height-game.height*56/720)<1)
    if(touch) await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    await phase('assist')
  }
  await open(1,'ch02')
  await until(2.17)
  await snap(0,'practice')
  const clicks=await page.evaluate(()=>window.clicks.map(c=>c-window.origin))
  assert.equal(clicks.length,2)
  assert.ok(clicks.every((t,i)=>Math.abs(t-(i+2)*beatSec)<1/48000))
  await phase('try')
  await until(2)
  await page.keyboard.press('a')
  await until(2.3)
  assert.equal(await page.getAttribute('#game','data-reaction'),'Perfect')
  assert.equal(await page.evaluate(()=>window.clicks.length),2)
  await demoButton('ch02',true)
  await page.click('#leave')
  for(const [part,id] of [[1,'ch01'],[1,'ch06'],[1,'ch04'],[2,'ch07'],[2,'sebae'],[3,'bongpang'],[3,'ch11']]) {
    await open(part,id)
    await demoButton(id,part!==1)
    await page.click('#leave')
  }
  const runs=[[2,'ch05'],[2,'ch03'],[3,'ch10'],[3,'signoff'],[2,'remix-2'],[3,'final-remix']]
  for(const [part,id] of runs) {
    await open(part,id)
    if(!id.includes('remix')) {
      await demoButton(id,id==='ch10'||id==='ch03')
      await page.keyboard.press('Enter')
      await phase('main')
    }
    await page.mouse.move(0,0)
    assert.ok(await page.isHidden('#demoHold'))
    await page.evaluate(()=>{window.clicks=[]})
    const notes=charts[id].notes.filter(n=>n.kind==='tap')
    for(const [i,{beat,lane}] of notes.entries()) {
      await until(beat)
      await page.keyboard.press(lane==='right'?i%2?'d':'j':lane==='left'?'a':'Space')
      if(id==='ch05' && (beat===35 || beat===36)) {
        await until(beat+.36)
        await snap(beat===35?4:5,'interview')
      }
      if(id==='ch03' && beat===70) {await until(72.7);await snap(3,'fortune')}
      if(id==='ch10' && beat===38) {await until(38.59);await snap(1,'quiz')}
      if(id==='signoff') {
        if(beat===34) {await until(34.27);await snap(2,'signoff')}
        if(beat===91) {
          await until(92.6);await scene('signoff-blackout')
          await until(94.3);await scene('signoff-mic')
        }
        if(beat===95) {await until(95.6);await scene('signoff-offline')}
      }
      if(id==='final-remix' && beat===436) {await until(437);await scene('encore')}
    }
    await page.waitForSelector('#return',{timeout:10000})
    const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
    console.log(id,'Perfect',stats[0],'Good',stats[1],'Miss',stats[2],'max combo',stats[3])
    assert.deepEqual(stats,[notes.length,0,0,notes.length],id+' perfect score')
    assert.deepEqual(await page.evaluate(()=>window.clicks),[],'demo click leaked into '+id)
    await page.click('#return')
  }
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  assert.equal(captures.filter(Boolean).length,6)
  execFileSync('python',['scripts/contact-sheet.py',target],{input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  assert.ok((await stat(target)).size>0)
  console.log('12/12 demo hitboxes, console / page / HTTP errors 0 / 0 / 0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
