// Real keyboard edges against the built player. cache-audit.mjs runs the
// separate 14-chunk FINAL with the same checks and samples each transition.
// Wave 3: node scripts/smoke-m7-wave2.mjs ch06 ch05 ch10 ch11 signoff
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { setSwitch } from './hub-settings.mjs'

const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('console',m=>{if(m.type()==='error') errors.console.push(m.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',r=>{if(r.status()>=400) errors.http.push(r.status()+' '+r.url())})
  page.on('requestfailed',r=>errors.http.push(r.url()+' '+r.failure()?.errorText))
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer?.duration>20) {
        window.ctx=this.context
        window.mainAt=args[0]
      }
      return start.apply(this,args)
    }
    const text=CanvasRenderingContext2D.prototype.fillText
    window.labels=new Set()
    const banners=new WeakMap()
    const blit=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.fillText=function(s,...args) {
      if(this.canvas.id==='game') window.labels.add(s)
      else if(s.startsWith('패자전 생존!') || s==='상대 거점이 남았습니다') banners.set(this.canvas,s)
      return text.call(this,s,...args)
    }
    // Only count pre-baked banners that actually reach the live canvas.
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args) {
      if(this.canvas.id==='game' && banners.has(img)) {
        window.labels.add(banners.get(img))
        window.bannerAt??=this.canvas.dataset.phase==='main'?
          (window.ctx.getOutputTimestamp().contextTime-window.mainAt)/window.beatSec:-1
      }
      return blit.call(this,img,...args)
    }
  })
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await page.evaluate(()=>document.fonts.ready)
  const until=beat=>page.waitForFunction(b=>{
    const {contextTime,performanceTime}=window.ctx.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.mainAt+b*window.beatSec-.012
  },beat,{polling:4,timeout:20000})
  const tracks=process.argv.length>2?process.argv.slice(2):['ch01','ch07','ch03','sebae','remix-2']
  if(tracks.some(id=>id.includes('remix'))) await setSwitch(page,'unlockAll',true)
  for(const id of tracks) {
    const part=['ch01','ch02','ch04','ch06','remix-1'].includes(id)?1:
      ['ch07','ch05','ch03','sebae','remix-2'].includes(id)?2:3
    await page.click('[data-part="'+part+'"]')
    await page.evaluate(sec=>{window.beatSec=sec;window.mainAt=null;window.bannerAt=null;window.labels.clear()},60/charts[id].tempo[0].bpm)
    await page.click('[data-track="'+id+'"]')
    if(!id.startsWith('remix-')) {
      await page.waitForSelector('#game[data-phase="listen"]')
      await page.keyboard.press('Enter')
    }
    await page.mouse.move(0,0)
    await page.waitForFunction(()=>Number.isFinite(window.mainAt))
    const chart=charts[id], order=[]
    const taps=chart.notes.filter(n=>n.kind==='tap')
    for(const {beat,lane} of taps) {
      await until(beat)
      await page.keyboard.press(lane==='right'?'d':lane==='left'?'a':'Space')
      const scene=await page.getAttribute('#game','data-chapter')
      if(scene!==order.at(-1)) order.push(scene)
    }
    if(id==='sebae') {
      await until(97)
      assert.equal(await page.getAttribute('#game','data-bows'),'120')
    }
    await page.waitForSelector('#return',{timeout:9000})
    const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
    console.log(id,stats[0]+'/'+taps.length,'Perfect, Good/Miss',stats.slice(1,3),'combo',stats[3],order)
    if(stats[0]!==taps.length) {
      const pending=page.waitForEvent('download')
      await page.click('#log')
      const replay=JSON.parse(await readFile(await (await pending).path(),'utf8'))
      console.log('Off-beat inputs',replay.results.filter(r=>r.grade!=='Perfect'))
    }
    assert.deepEqual(stats,[taps.length,0,0,taps.length])
    assert.deepEqual(order,chart.chapterOrder??[id])
    const seen=await page.evaluate(()=>[...window.labels])
    if(id==='ch06') {
      for(const label of ['한 번 더!','M포즈 확정!!','25%','50%','75%','100%','보정 완료!','오픈더도어!!!'])
        assert.ok(seen.includes(label),label)
    }
    if(id==='ch01') assert.ok(seen.includes('짜잔!') && !seen.includes('아 나 카메라!!'))
    if(id==='ch03') assert.ok(seen.includes('서부 탑승!') && seen.includes('✓  PERFECT'))
    if(id==='ch05') assert.ok(seen.includes('양지 너무 눈부셔!!') && seen.includes('잉쨔!  고인물 검거!'))
    if(id==='ch10') assert.ok(seen.includes('⭕ 정답!') && seen.includes('어? 나 딴겜 깔았어?!'))
    if(id==='ch11') assert.ok(seen.includes('LIVE · 3분할'))
    if(id==='signoff') assert.ok(seen.includes('정중한 방종 뽀뽀 요청서') && seen.includes('무사고 1일 차 달성!'))
    if(id==='ch07') {
      assert.ok(seen.includes('패자전 생존! · 아군 건물 2 · 상대 건물 0'))
      assert.ok(!seen.includes('상대 거점이 남았습니다'))
      assert.ok(await page.evaluate(()=>window.bannerAt>=94.8))
    }
    await page.click('#return')
  }
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  console.log('Console / page / HTTP errors 0 / 0 / 0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
