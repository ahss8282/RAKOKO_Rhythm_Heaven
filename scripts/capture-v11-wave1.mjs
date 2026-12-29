// Full viewport Hub and Result shots, plus the two native 1280×720 stage frames.
// Drive the built game with real keyboard events on its Web Audio output clock.
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { setSwitch } from './hub-settings.mjs'

const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'scripts/audit-charts.ts',formats:['es']}}})
const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
// --wave2 adds a live field-journal stamp and exports only the four sign-off panels.
const wave2=process.argv.includes('--wave2')
const viewport={width:1280,height:720}
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const errors=[], panels=[]
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport})
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
  page.on('response',r=>{if(!r.ok()) errors.push(r.url())})
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer?.duration>20) {
        window.mainAt=args[0]
        window.mainDuration=this.buffer.duration
        window.device=this.context
      }
      return start.apply(this,args)
    }
    window.beat=()=>{
      const {contextTime,performanceTime}=window.device.getOutputTimestamp()
      return (contextTime+(performance.now()-performanceTime)/1000-window.mainAt)/window.beatSec
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.evaluate(()=>document.fonts.ready)
  await setSwitch(page,'unlockAll',true)
  assert.equal(await page.innerText('[data-track="remix-1"] .code'),'32 BARS')
  assert.deepEqual(await page.locator('.stream-info > *').evaluateAll(els=>els.map(el=>el.className)),
    ['avatar','titles','counter'])
  const layout=async(view,difficulty)=>{
    assert.equal(await page.getAttribute('body','data-view'),view)
    for(const [width,height] of [[320,720],[390,844],[690,820],[1440,900],[1280,720]]) {
      await page.setViewportSize({width,height})
      const issues=await page.evaluate(()=>{
        const box=selector=>document.querySelector(selector).getBoundingClientRect()
        const issues=[]
        const check=selector=>{
          const el=document.querySelector(selector)
          const {left,right,width}=box(selector)
          if(!width || left<0 || right>innerWidth || el.scrollWidth>el.clientWidth+1) issues.push(selector)
        }
        const intersects=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top
        // The compact stream title intentionally ellipsizes at narrow widths.
        for(const selector of ['.titles','.counter']) check(selector)
        if(intersects(box('.titles'),box('.counter'))) issues.push('counter')
        if(document.body.dataset.view==='result') {
          for(const selector of ['.report','.score-impact','.rank-gauge','.stats','.actions']) check('#result '+selector)
          const labels=[...document.querySelectorAll('.gauge-labels span')].map(el=>el.getBoundingClientRect())
          if(labels.some((el,i)=>i && intersects(el,labels[i-1]))) issues.push('rank ticks')
        }
        if(document.documentElement.scrollWidth>innerWidth) issues.push('horizontal overflow')
        if(innerWidth>=1280 && document.documentElement.scrollHeight>innerHeight)
          issues.push('vertical overflow '+(document.documentElement.scrollHeight-innerHeight))
        return issues
      })
      assert.deepEqual(issues,[],[view,difficulty,width,height,issues].join(' '))
    }
    console.log(view,difficulty,'layout passed')
  }
  async function snap(i) {
    await page.mouse.move(0,0)
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
    await page.waitForTimeout(350)
    panels[i]=(await page.screenshot({animations:'disabled'})).toString('base64')
  }
  const choose=difficulty=>page.click('[data-level="'+difficulty+'"]')
  for(const [i,difficulty] of ['hard','normal'].entries()) {
    await choose(difficulty)
    await layout('hub',difficulty)
    if(!wave2 || i===0) await snap(i)
  }
  async function ring(index,beat,curtain) {
    const frame=await page.evaluate(async({beat,curtain})=>{
      const canvas=document.querySelector('#game')
      const c=canvas.getContext('2d')
      const [x,y]=curtain?[448,603]:[653,354]
      const rgb=(dx,dy)=>Array.from(c.getImageData(x+dx,y+dy,1,1).data).slice(0,3).join(',')
      while(window.beat()<beat) await new Promise(resolve=>requestAnimationFrame(resolve))
      return {beat:window.beat(),scene:canvas.dataset.scene,pointer:rgb(0,-63),zone:rgb(10,-38),
        tick:rgb(0,-40),png:canvas.toDataURL().split(',')[1]}
    },{beat,curtain})
    const {png,...info}=frame
    console.log('CH.03',info)
    assert.equal(frame.scene,curtain?'curtain':'studio')
    assert.equal(frame.tick,'255,255,255')
    assert.equal(frame.zone,curtain?'255,199,84':'255,123,84')
    assert.equal(frame.pointer,curtain?'255,123,84':'255,199,84')
    panels[index]=png
  }
  for(const [track,difficulty,index] of [['ch04','hard',2],['ch06','normal',3]]) {
    await choose(difficulty)
    const beatSec=60/charts[track].tempo[0].bpm
    await page.evaluate(sec=>{window.mainAt=null;window.beatSec=sec},beatSec)
    await page.click('[data-track="'+track+'"]')
    await page.waitForSelector('#game[data-phase=listen]')
    await layout('play',difficulty)
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>Number.isFinite(window.mainAt))
    const hard=difficulty==='hard'
    for(const [i,{beat,lane}] of charts[track].notes.entries()) {
      if(!hard && beat===18) {
        await ring(4,17.81,false)
        if(wave2) break
      }
      // One intentional Miss lets us check both loss rows in the same report.
      if(wave2 && hard && i===6) continue
      if(!hard && beat===72) {
        // Leave this response unplayed to see the full flash and the Miss cost.
        await ring(5,72.02,true)
        continue
      }
      const offset=i<(hard?(wave2?5:8):4)?(i%3===0?1:-1)*(hard?.041:.105):0
      await page.waitForFunction(t=>window.beat()>=t,beat+(offset-.004)/beatSec,{polling:3})
      await page.keyboard.press(lane==='right'?'d':'a')
      if(wave2 && track==='ch04' && beat===42) {
        await page.waitForFunction(t=>window.beat()>=t,beat+.38)
        const shot=await page.evaluate(()=>{
          const game=document.querySelector('#game')
          return {phase:game.dataset.phase,beat:window.beat(),duration:window.mainDuration,
            png:game.toDataURL().split(',')[1]}
        })
        assert.equal(shot.phase,'main')
        assert.equal(shot.duration,charts[track].length*60/charts[track].tempo[0].bpm)
        console.log('CH.04 live at',charts[track].tempo[0].bpm,'BPM, beat',shot.beat)
        panels[3]=shot.png
      }
    }
    if(wave2 && !hard) break
    await page.waitForSelector('#return')
    await layout('result',difficulty)
    const rank=await page.innerText('.stamp')
    const details=await page.innerText('.score-impact')
    console.log(track,rank,await page.innerText('.accuracy'),details)
    assert.match(details,/빠름 [1-9]\d* · 늦음 [1-9]/)
    assert.match(rank,hard?/[BC]/:/[AS]/)
    if(!hard) assert.match(details,/Miss/)
    if(wave2) {
      assert.deepEqual(await page.locator('#result .stats span').allTextContents().then(a=>a.slice(0,3)),
        ['Perfect ×100%','Good ×50%','Miss ×0%'])
      const stats=await page.locator('#result .stats strong').allTextContents()
      assert.ok(+stats[0]>0 && +stats[1]>0 && +stats[2]===1)
      assert.match(details,/Good .*%p/)
      assert.match(details,/Miss .*%p/)
      assert.match(details,/까지 \+\d+\.\d+%p/)
      assert.deepEqual(await page.locator('.gauge-labels span').allTextContents(),['B 85%','A 90%','S 98%'])
    }
    await snap(index)
    await page.click('#return')
  }
  assert.deepEqual(errors,[])
  const captures=wave2?[panels[0],panels[2],panels[4],panels[3]]:panels
  const sheet=await page.evaluate(async panels=>{
    const columns=panels.length/2
    const canvas=document.createElement('canvas')
    canvas.width=1280*columns
    canvas.height=1440
    const c=canvas.getContext('2d')
    for(const [i,png] of panels.entries()) {
      const img=new Image()
      img.src='data:image/png;base64,'+png
      await img.decode()
      if(img.width!==1280 || img.height!==720) throw Error('Unexpected panel size')
      c.drawImage(img,(i%columns)*1280,Math.floor(i/columns)*720)
    }
    return canvas.toDataURL().split(',')[1]
  },captures)
  await mkdir('test-results',{recursive:true})
  const target=wave2?'test-results/v11-wave2-sheet.png':'test-results/v11-wave1-sheet.png'
  await writeFile(target,Buffer.from(sheet,'base64'))
  console.log('PASS',captures.length,'native 1280×720 panels',target)
} finally {
  await browser?.close()
  await server.close()
}
