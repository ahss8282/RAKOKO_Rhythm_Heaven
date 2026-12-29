// Headless Chrome, real Web Audio timestamps and keyboard events on the built game.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { setSwitch } from './hub-settings.mjs'

const target=process.env.M7_SHEET || 'test-results/m7-wave1-sheet.png'
const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
const captures=[]
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1664,height:1008}})
  page.on('console',m=>{if(m.type()==='error') errors.console.push(m.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',r=>{if(r.status()>=400) errors.http.push(r.status()+' '+r.url())})
  page.on('requestfailed',r=>errors.http.push(r.url()+' '+r.failure()?.errorText))
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.loop || (this.buffer?.duration>10 && !window.playing)) {
        window.device=this.context
        window.originTime=args[0]
        window.playing=!this.loop
      }
      return start.apply(this,args)
    }
    const fill=CanvasRenderingContext2D.prototype.fillText
    window.drawn=new Set()
    CanvasRenderingContext2D.prototype.fillText=function(value,...args) {
      if(this.canvas.id==='game') window.drawn.add(value)
      return fill.call(this,value,...args)
    }
  })
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await setSwitch(page,'unlockAll',true)
  await page.click('[data-part="3"]')
  await page.evaluate(()=>document.fonts.ready)
  let beatSec
  const until=beat=>page.waitForFunction(b=>{
    const {contextTime,performanceTime}=window.device.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.originTime+b-.012
  },beat*beatSec,{polling:4,timeout:20000})
  const game=page.locator('#game')
  async function select(id) {
    beatSec=60/charts[id].tempo[0].bpm
    await page.evaluate(()=>{window.playing=false;window.drawn.clear()})
    await page.click('[data-track="'+id+'"]')
    await page.mouse.move(0,0)
    if(id!=='final-remix') await page.waitForSelector('body[data-view="play"] #game[data-phase="listen"]')
  }
  async function snap(scene) {
    assert.equal(await game.getAttribute('data-scene'),scene)
    captures.push((await page.screenshot()).toString('base64'))
    console.log('Captured',scene)
  }
  await select('ch11')
  await until(4.04)
  await snap('karaoke')
  const demo=await page.evaluate(()=>[...window.drawn])
  for(const count of '①②③④⑤⑥⑦⑧') assert.ok(demo.includes(count))
  await page.click('#leave')
  for(const [id,expected] of Object.entries({ch10:34,signoff:32,'final-remix':159})) {
    await select(id)
    if(id!=='final-remix') await page.keyboard.press('Enter')
    await page.waitForFunction(()=>window.playing,undefined,{polling:4})
    await page.waitForSelector('#game[data-phase="main"]')
    await page.evaluate(()=>window.drawn.clear())
    for(const {beat,lane,kind} of charts[id].notes) {
      if(kind!=='tap') continue
      await until(beat)
      await page.keyboard.press(lane==='right'?'d':lane==='left'?'a':'Space')
      if(id==='ch10' && beat===2) {await until(2.43);await snap('quiz')}
      if(id==='signoff' && beat===82) {await until(84.26);await snap('signoff')}
    }
    if(id==='final-remix') {
      await until(442.45)
      await snap('encore')
      assert.match(await page.innerText('#title'),/잘자라/)
      assert.match(await page.innerText('#chat'),/내 아내임|잘자라|고생했다|내일 또 봐/)
    }
    const drawn=await page.evaluate(()=>[...window.drawn])
    assert.ok(!drawn.includes('⑧'))
    assert.doesNotMatch(drawn.join(' '),/라바|풀밴드 회귀/)
    if(id==='ch10') {
      assert.match(drawn.join(' '),/코코야/)
      assert.doesNotMatch(drawn.join(' '),/코코님/)
    }
    if(id==='final-remix') assert.ok(drawn.includes('올스타 피날레!'))
    await page.waitForSelector('#return',{timeout:10000})
    const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
    console.log(id,'Perfect',stats[0],'Good',stats[1],'Miss',stats[2],'max combo',stats[3])
    if(stats[0]!==expected) {
      const pending=page.waitForEvent('download')
      await page.click('#log')
      const replay=JSON.parse(await readFile(await (await pending).path(),'utf8'))
      console.log('Off-beat inputs',replay.results.filter(r=>r.grade!=='Perfect'))
    }
    assert.deepEqual(stats,[expected,0,0,expected])
    await page.click('#return')
  }
  assert.equal(captures.length,4)
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  execFileSync('python',['scripts/contact-sheet.py',target],
    {input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  console.log('Console / page / HTTP errors 0 / 0 / 0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
