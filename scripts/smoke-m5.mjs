// Send real keydown events on the production Web Audio output clock.
import { build } from 'vite'
import assert from 'node:assert/strict'

export async function checkHubImages(page) {
  const broken=await page.evaluate(async()=>{
    const images=[...document.images]
    await Promise.allSettled(images.map(img=>img.decode()))
    return images.filter(img=>!img.complete || !img.naturalWidth).map(img=>img.src)
  })
  assert.deepEqual(broken,[])
  assert.equal(await page.locator('#channels .channel img').count(),5)
}

export async function playPart3(page,snap=async()=>{},includeFinal=false) {
  const [bundle]=await build({configFile:false,logLevel:'error',
    build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
  const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
  await page.click('[data-part="3"]')
  await page.evaluate(()=>{
    const start=AudioBufferSourceNode.prototype.start
    window.restoreStart=()=>{AudioBufferSourceNode.prototype.start=start}
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer?.duration>10 && window.mainStart===null) {
        window.device=this.context
        window.mainStart=args[0]
      }
      return start.apply(this,args)
    }
  })
  const scene=async expected=>assert.equal(await page.getAttribute('#game','data-scene'),expected)
  const shots={
    bongpang:[[73.32,'bongpang']], ch10:[[26.36,'quiz'],[60.8,'launcher']],
    ch11:[[78.36,'karaoke']], signoff:[[87.36,'signoff']]
  }
  if(includeFinal) shots['final-remix']=[]
  for(const [id,photos] of Object.entries(shots)) {
    await page.evaluate(()=>{window.mainStart=null})
    await page.click('[data-track="'+id+'"]')
    if(id!=='final-remix') {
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
      return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.mainStart+b-.006
    },beat*60/charts[id].tempo[0].bpm,{polling:4,timeout:12000})
    const notes=charts[id].notes.filter(n=>n.kind==='tap')
    for(const [i,{beat,lane}] of notes.entries()) {
      await until(beat)
      await page.keyboard.press(lane==='right'?i%2?'d':'j':lane==='left'?'a':'Space')
      if(id==='final-remix') assert.equal(await page.getAttribute('#game','data-chapter'),charts[id].chapterOrder[Math.floor(beat/32)])
      for(const [time,name] of photos) if(time>=beat && time<(notes[i+1]?.beat??charts[id].length)) {
        await until(time)
        await scene(name)
        await snap()
      }
      if(id==='signoff' && beat===91) {
        await until(92.6);await scene('signoff-blackout')
        await until(94.4);await scene('signoff-mic')
      }
    }
    if(id==='final-remix') {
      assert.equal(notes.length,159)
      await until(437);await scene('encore')
    }
    if(id==='signoff') {
      await until(95.7);await scene('signoff-offline')
      assert.equal(await page.innerText('#liveBadge'),'OFFLINE')
    }
    await page.waitForSelector('#return',{timeout:8000})
    const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
    console.log(id,'Perfect',stats[0],'Good',stats[1],'Miss',stats[2],'max combo',stats[3])
    assert.deepEqual(stats,[notes.length,0,0,notes.length],id+' requires a perfect playthrough')
    await page.click('#return')
    assert.ok(await page.isVisible('[data-track="'+id+'"] .record'))
  }
  await page.evaluate(()=>{window.restoreStart();delete window.restoreStart})
}
