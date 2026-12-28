// Real-time Chrome run. Only inspect Web Audio and the rendered canvas.
// Input travels through the same keydown handler as a player.
import { build } from 'vite'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export async function runFinal({page,out,sample,clearEvents,checkCount,events}) {
  const [bundle]=await build({configFile:false,logLevel:'error',
    build:{write:false,lib:{entry:'src/stages/final_remix.ts',formats:['es']}}})
  const {finalRemix:chart}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
  const taps=chart.notes.filter(n=>n.kind==='tap')
  const captures=[],overflow=[]
  await page.setViewportSize({width:1280,height:720})
  await page.evaluate(()=>document.fonts.ready)
  for(const part of [1,2,3]) {
    await page.click('[data-part="'+part+'"]')
    await page.locator('#hub .channel > img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
    overflow.push(await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      document.documentElement.scrollHeight-innerHeight]))
  }
  assert.deepEqual(overflow,[[0,0],[0,0],[0,0]])
  assert.equal(await page.innerText('[data-track="final-remix"] .code'),'112 BARS · 3 MIN')
  await page.mouse.move(0,0)
  await page.waitForTimeout(350)
  captures[0]=(await page.screenshot()).toString('base64')
  console.log('1280x720 hub overflow',overflow)
  await clearEvents?.()
  await page.evaluate(()=>{
    const start=AudioBufferSourceNode.prototype.start
    const draw=CanvasRenderingContext2D.prototype.fillText
    const canvas=document.querySelector('#game')
    const state=window.finale={starts:[],cuts:[],text:new Set()}
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer?.duration>10) {
        state.ctx=this.context
        state.starts.push({time:args[0],frames:this.buffer.length,lead:args[0]-this.context.currentTime})
      }
      return start.apply(this,args)
    }
    CanvasRenderingContext2D.prototype.fillText=function(value,...args) {
      if(this.canvas===canvas) state.text.add(value)
      return draw.call(this,value,...args)
    }
    const observer=new MutationObserver(()=>state.cuts.push(canvas.dataset.chapter))
    observer.observe(canvas,{attributes:true,attributeFilter:['data-chapter']})
    state.restore=()=>{
      observer.disconnect()
      AudioBufferSourceNode.prototype.start=start
      CanvasRenderingContext2D.prototype.fillText=draw
    }
  })
  await page.click('[data-track="final-remix"]')
  await page.mouse.move(0,0)
  await page.waitForFunction(()=>window.finale.starts.length>=2,null,{timeout:12000})
  const start=await page.evaluate(()=>window.finale.starts[0].time)
  if(checkCount) checkCount(await events(),start)
  assert.equal(await page.isVisible('#skip'),false)
  const game=page.locator('#game')
  const until=beat=>page.waitForFunction(t=>{
    const {contextTime,performanceTime}=window.finale.ctx.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=t-.012
  },start+beat*.4,{polling:4,timeout:20000})
  const actions=taps.map(n=>[n.beat,()=>page.keyboard.press(n.lane==='right'?'j':n.lane==='left'?'a':'Space')])
  for(const [i,id] of chart.chapterOrder.entries()) {
    const beat=i*32
    actions.push([beat+.8,async()=>{
      assert.equal(await game.getAttribute('data-chapter'),id,'Beat '+beat)
      await sample?.(beat+.8)
      console.log('FINAL beat',beat,id)
    }])
    if(sample) {
      actions.push([beat+16.45,()=>sample(beat+16.45)])
      actions.push([beat+31.35,()=>sample(beat+31.35)])
    }
  }
  for(const [beat,scene,panel] of [[148.43,'turret'],[220.45,'fortune',1],[269.4,'bongpang',2],[317.2,'launcher',3],
    [342.45,'karaoke',4],[350.45,'karaoke'],[358.4,'signoff'],[400.6,'fever'],[422.4,'signoff'],
    [433.2,'blackout'],[435.4,'mic'],[442.45,'encore',5]]) {
    actions.push([beat,async()=>{
      assert.equal(await game.getAttribute('data-scene'),scene,'Beat '+beat)
      if(scene==='karaoke') {
        const different=await game.evaluate(canvas=>{
          const ctx=canvas.getContext('2d')
          const panel=x=>new Uint32Array(ctx.getImageData(x,80,408,456).data.buffer)
          const a=panel(20),b=panel(436),c=panel(852)
          if(a.every(v=>v===a[0])) throw Error('Empty panel')
          let diff=0
          for(let i=0;i<a.length;i++) if(a[i]!==b[i] || a[i]!==c[i]) diff++
          return diff
        })
        assert.equal(different,0)
      }
      if(scene==='mic') assert.match(await page.innerText('#hint'),/D .*J .*→.*반려/)
      if(panel) captures[panel]=await game.evaluate(c=>c.toDataURL().split(',')[1])
    }])
  }
  for(const [beat,action] of actions.sort(([a],[b])=>a-b)) {
    await until(beat)
    await action()
  }
  await page.waitForSelector('#return',{timeout:10000})
  const {starts,cuts,missing}=await page.evaluate(()=>{
    const {starts,cuts,text,restore}=window.finale
    restore()
    return {starts,cuts,missing:['서부 막차 탑승!!','가짜 멧챠카멜레온 100% 설치 완료!','LIVE · 3분할','정중한 방종 뽀뽀 요청서',
      'ON AIR?','무사고 1일 차 달성!','오늘도 고생했어, 잘자라~ 💚'].filter(label=>!text.has(label))}
  })
  assert.deepEqual(missing,[])
  assert.deepEqual(cuts[0]==='ch01'?cuts:['ch01',...cuts],chart.chapterOrder)
  assert.equal(starts.length,14)
  const drift=Math.max(...starts.map(({time},i)=>Math.abs(time-start-i*12.8)*1000))
  assert.equal(drift.toFixed(3),'0.000')
  assert.ok(starts.every(s=>s.frames===614400 && s.lead>0))
  const download=page.waitForEvent('download')
  await page.click('#log')
  const replay=JSON.parse(await readFile(await (await download).path(),'utf8'))
  await writeFile(resolve(out,'final-remix.json'),JSON.stringify(replay,null,2))
  const score=replay.score
  const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
  console.log('FINAL',score,'Max drift',drift.toFixed(3),'ms')
  if(score.perfect!==taps.length) console.error(replay.results.filter(r=>r.grade!=='Perfect'))
  assert.deepEqual(stats,[taps.length,0,0,taps.length])
  assert.equal(score.accuracy,100)
  assert.equal(replay.results.at(-1).index,chart.notes.length-1)
  assert.deepEqual(replay.chart.cuts,chart.cuts)
  if(events) {
    const calls=(await events()).filter(e=>e.at>=start-.0001 && /^(cue_|anchor_|sfx_)/.test(e.name))
    assert.deepEqual(calls.map(c=>c.name),chart.cues.map(c=>c.name))
    assert.ok(calls.every((c,i)=>Math.abs(c.at-start-chart.cues[i].beat*.4)<1e-6))
  }
  const sheet=resolve(process.env.CONTACT_SHEET || resolve(out,'m6-wave3-sheet.png'))
  execFileSync('python',['scripts/contact-sheet.py',sheet],{input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  await page.click('#return')
  await page.click('[data-part="3"]')
  assert.equal(await page.isVisible('[data-track="final-remix"] .record'),true)
  return {score,starts,cuts,driftMs:+drift.toFixed(3),sheet,overflow}
}
