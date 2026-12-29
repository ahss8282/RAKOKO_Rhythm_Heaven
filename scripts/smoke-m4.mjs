// Read Web Audio start times and use the compiled charts to drive real
// keyboard edges against the built app. No gameplay hooks in the client.
import { build } from 'vite'
import assert from 'node:assert/strict'

export async function playPart2(page,snap=async()=>{}) {
  const [bundle]=await build({configFile:false,logLevel:'error',
    build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
  const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
  await page.evaluate(()=>{
    const start=AudioBufferSourceNode.prototype.start
    window.restoreStart=()=>{AudioBufferSourceNode.prototype.start=start}
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer?.duration>20) {
        window.device=this.context
        window.mainStart=args[0]
      }
      return start.apply(this,args)
    }
  })
  await page.click('[data-part="2"]')
  // Second recoil, Eastern ranking, 108th bow, then the 뿌뿌 counter in FEVER LIVE.
  for(const [id,photo,scene] of [['ch05',36,'interview'],['ch03',34,'fortune'],['sebae',91,'sebae'],['remix-2',119,'fever']]) {
    const chart=charts[id],order=[]
    await page.evaluate(()=>{window.mainStart=null})
    await page.click('[data-track="'+id+'"]')
    if(id!=='remix-2') {
      await page.waitForSelector('#game[data-phase="listen"]')
      await page.keyboard.down('h')
      await page.waitForSelector('#game[data-phase="assist"]')
      await page.keyboard.up('h')
      await page.keyboard.press('Enter')
    }
    await page.mouse.move(0,0)
    await page.waitForFunction(()=>Number.isFinite(window.mainStart))
    const until=beat=>page.waitForFunction(b=>{
      const {contextTime,performanceTime}=window.device.getOutputTimestamp()
      return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.mainStart+b-.005
    },beat*60/charts[id].tempo[0].bpm,{polling:4,timeout:12000})
    let taken=false
    for(const {beat,lane} of chart.notes) {
      await until(beat)
      await page.keyboard.press(lane==='right'?'d':lane==='left'?'a':'Space')
      const channel=await page.getAttribute('#game','data-chapter')
      if(order.at(-1)!==channel) order.push(channel)
      if(beat===photo) {
        await until(photo+(id==='sebae'?.19:id==='ch05'?.32:.35))
        assert.equal(await page.getAttribute('#game','data-scene'),scene)
        if(id==='ch05') {
          assert.equal(await page.getAttribute('#game','data-pattern'),'B')
          assert.match(await page.getAttribute('#game','data-reaction'),/Perfect|Good/)
        }
        if(id==='ch03' || id==='remix-2') assert.equal(await page.getAttribute('#game','data-lane'),'right')
        if(id==='remix-2') {
          assert.match(await page.innerText('#title'),/REMIX 2 · 2부 종합\s+\/\s+저 오늘 처음 왔어요/)
          assert.equal(await page.innerText('#liveBadge'),'FEVER LIVE')
          assert.ok(await page.locator('#title').evaluate(el=>el.scrollWidth<=el.clientWidth))
        }
        if(id==='sebae') assert.equal(await page.getAttribute('#game','data-bows'),'108')
        await snap()
        taken=true
      }
    }
    assert.ok(taken)
    if(chart.chapterOrder) assert.deepEqual(order,chart.chapterOrder)
    if(id==='sebae') {
      await until(98)
      assert.equal(await page.getAttribute('#game','data-bows'),'120')
    }
    await page.waitForSelector('#return',{timeout:8000})
    const score=await page.locator('.stats strong').allTextContents()
    console.log(id,order.join(' / '),score)
    assert.equal(score[2],'0','Miss in '+id)
    assert.equal(+score[3],chart.notes.length)
    if(id==='remix-2') {
      await page.locator('#result img').evaluate(i=>i.decode())
      await snap()
    }
    await page.click('#return')
  }
  await page.evaluate(()=>{window.restoreStart(); delete window.restoreStart})
}
