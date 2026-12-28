// Play the charts using real key presses. Keep both captures at their native size.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { setSwitch } from './hub-settings.mjs'

const server=await createServer({server:{host:'127.0.0.1',open:false,port:0,hmr:false,watch:null}})
const viewport={width:1280,height:720}
const frames=[],errors=[]
let browser
try {
  await server.listen()
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
  page.on('requestfailed',r=>errors.push(r.url()))
  await page.goto(server.resolvedUrls.local[0])
  await setSwitch(page,'unlockAll',true)
  await page.evaluate(()=>document.fonts.ready)
  const until=sec=>page.waitForFunction(t=>{
    if(!window.song) return false
    const {ctx,start}=window.song
    const {contextTime,performanceTime}=ctx.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=start+t-.005
  },sec,{polling:4,timeout:20000})

  await page.evaluate(()=>{
    // Ignore the short practice loop and retain the first chunk's start in FINAL.
    const play=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args) {
      if(this.buffer.duration>10) window.song??={ctx:this.context,start:args[0]}
      return play.apply(this,args)
    }
    new MutationObserver(()=>{
      if(document.body.dataset.view==='result')
        window.firstLine=document.querySelector('#chat .row:last-child').childNodes[2].textContent
    }).observe(document.body,{attributes:true,attributeFilter:['data-view']})
  })

  // Play FINAL first so the fresh save matches the encore's first-day greeting.
  for(const [track,part] of [['final-remix',3],['sebae',2]]) {
    const solo=track==='sebae'
    const {taps,duration}=await page.evaluate(async id=>{
      const {charts}=await import('/src/stages/Session.ts')
      const {TempoMap}=await import('/src/engine/TempoMap.ts')
      const chart=charts[id], clock=new TempoMap(chart.tempo)
      window.song=undefined
      const taps=chart.notes.filter(n=>n.kind==='tap').map(n=>[clock.beatToSec(n.beat),n.lane])
      return {taps,duration:clock.beatToSec(chart.length)}
    },track)
    await page.click('[data-part="'+part+'"]')
    await page.click('[data-track="'+track+'"]')
    await page.mouse.move(0,0)
    if(solo) await page.click('#skip')
    for(const [sec,lane] of taps) {
      await until(sec)
      await page.keyboard.press(lane==='right'?'j':'a')
    }
    if(solo) {
      await until(duration+.84)
      frames.unshift(await page.locator('#game[data-scene="sebae"][data-bows="120"]').evaluate(c=>c.toDataURL()))
    }
    await page.waitForSelector('#return',{timeout:10000})
    assert.equal(await page.innerText('.stamp'),'S')
    assert.equal(await page.innerText('.stats div:nth-child(3) strong'),'0')
    const first=await page.evaluate(()=>window.firstLine)
    assert.equal(first,solo?'세배 그만!! 코코야 좀 쉬어!!':'이모챗 열어줘!!')
    console.log(track,taps.length,'taps, 0 misses, first clear line',first)
    if(solo) continue
    await page.waitForFunction(()=>{
      const last=document.querySelector('#chat .row:last-child')
      return last.textContent.includes('박수 짝짝짝') && getComputedStyle(last).opacity==='1'
    })
    const visible=await page.evaluate(async()=>{
      await Promise.all([...document.querySelectorAll('#result img,#chat img')].map(img=>img.decode()))
      const chat=document.querySelector('#chat').getBoundingClientRect()
      const row=[...document.querySelectorAll('#chat .row')].find(r=>r.childNodes[2].textContent==='이모챗 열어줘!!')
      const box=row.getBoundingClientRect()
      return !document.querySelector('aside.quiet') && box.top>=chat.top+30 && box.bottom<=chat.bottom &&
        document.querySelector('#chat').textContent.includes('무사고 달성!')
    })
    assert.ok(visible,'First emote request must be fully visible')
    frames.push('data:image/png;base64,'+(await page.screenshot()).toString('base64'))
    await page.click('#return')
  }

  const png=await page.evaluate(async frames=>{
    const w=1280,h=720,gap=24,bar=64
    const sheet=document.createElement('canvas')
    sheet.width=w+2*gap
    sheet.height=2*(bar+h)+3*gap
    const c=sheet.getContext('2d')
    c.fillStyle='#10141f'
    c.fillRect(0,0,sheet.width,sheet.height)
    c.textBaseline='middle'
    const labels=[['CH.08    세배는 한 번만!','어질어질   /   CLEAR OUTRO'],['FINAL REMIX    최종 종합','방종 채팅   /   CLEAR RESULT']]
    for(const [i,src] of frames.entries()) {
      const image=new Image()
      image.src=src
      await image.decode()
      const y=gap+i*(bar+h+gap)
      c.fillStyle='#20283b'
      c.fillRect(gap,y,w,bar)
      c.textAlign='left'
      c.font='900 26px "Pretendard Variable"'
      c.fillStyle='#7bf5d0'
      c.fillText('0'+(i+1),gap+24,y+bar/2)
      c.fillStyle='#fafbff'
      c.fillText(labels[i][0],gap+90,y+bar/2)
      c.textAlign='right'
      c.font='740 21px "Pretendard Variable"'
      c.fillStyle='#bdd0e7'
      c.fillText(labels[i][1],gap+w-24,y+bar/2)
      c.drawImage(image,gap,y+bar)
    }
    return sheet.toDataURL().split(',')[1]
  },frames)
  assert.equal(frames.length,2)
  assert.deepEqual(errors,[])
  await mkdir('test-results',{recursive:true})
  await writeFile('test-results/m95-sheet.png',Buffer.from(png,'base64'))
  console.log('test-results/m95-sheet.png · 2/2 panels · 0 browser errors')
} finally {
  await browser?.close()
  await server.close()
}
