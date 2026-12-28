import { build } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const large={width:1824,height:1005}
const small={width:1280,height:720}
const snap=async(page,out,index)=>{
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
  await page.screenshot({path:resolve(out,'m35-panel-'+index+'.png'),animations:'disabled'})
}

async function atlasPanel(page,out) {
  await page.evaluate(async()=>{
    const ids=[...document.querySelectorAll('[data-emote]')].map(el=>el.dataset.emote)
    const url='/assets/atlases/rakoko-turret-atlas'
    const {frames}=await (await fetch(url+'.json')).json()
    const image=new Image()
    image.src=url+'.png'
    await image.decode()
    const panel=document.createElement('canvas')
    panel.id='atlasPreview'
    panel.width=innerWidth
    panel.height=innerHeight
    panel.style.cssText='position:fixed;inset:0;z-index:999'
    const c=panel.getContext('2d')
    c.fillStyle='#f1f5fb'
    c.fillRect(0,0,innerWidth,innerHeight)
    function label(s,x,y,px,align='center',color='#222740') {
      c.textAlign=align
      c.fillStyle=color
      c.font='850 '+px+'px "Pretendard Variable", sans-serif'
      c.fillText(s,x,y)
    }
    label('CH.05   /   터렛 두 개 남았어요!',70,86,48,'left')
    label('RAKOKO     ×     KIMONG     /     3.5',1740,84,25,'right','#317871')
    for(const [i,name] of ['focus','alert','victory'].entries()) {
      const [{x,y,w,h}]=frames['commander/'+name]
      const xx=338+574*i
      const z=Math.min(520/w,472/h)
      c.drawImage(image,x,y,w,h,xx-w*z/2,610-h*z,w*z,h*z)
      label(name.toUpperCase(),xx,664,29)
    }
    c.fillStyle='#d9e1ec'
    c.fillRect(74,715,1676,2)
    for(const [i,id] of ids.entries()) {
      const x=156+i*168
      const icon=document.querySelector('[data-emote="'+id+'"] img')
      c.drawImage(icon,x-56,774,112,112)
      label(':'+id+':',x,935,24)
    }
    document.body.append(panel)
  })
  await snap(page,out,4)
  await page.evaluate(()=>document.querySelector('#atlasPreview').remove())
}

export async function hubChecks(page,out,click) {
  assert.deepEqual(await page.locator('[data-level]').allTextContents(),['노말','어려움'])
  assert.equal(await page.isChecked('#unlockAll'),true)
  const tracks=[['ch01','ch02','ch06','ch04','remix-1'],['ch07','ch05','ch03','sebae','remix-2'],
    ['bongpang','ch10','ch11','signoff','final-remix']]
  for(const [i,open] of tracks.entries()) {
    await click('[data-part="'+(i+1)+'"]')
    assert.equal(await page.locator('.channel').count(),5)
    assert.deepEqual(await page.locator('.channel.open').evaluateAll(nodes=>nodes.map(n=>n.dataset.track)),open)
    assert.deepEqual(await page.locator('.channel-slot:not(.feature) .code').allTextContents(),
      [1,2,3,4].map(n=>'CH.'+String(i*4+n).padStart(2,'0')))
    assert.equal(await page.innerText('#openCount'),open.length+' / 5 OPEN')
    assert.equal(await page.locator('.locked[aria-disabled=true]').count(),5-open.length)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=720 &&
      document.documentElement.scrollWidth<=1280 && document.querySelector('.feature').offsetHeight>
      2*document.querySelector('.channel-slot').offsetHeight))
    await page.screenshot({path:resolve(out,'m35-hub-'+(i+1)+'-720.png'),animations:'disabled'})
  }
  await click('[data-part="1"]')
  await click('#settings')
  await click('#unlockAll')
  await click('#settings')
  assert.match(await page.innerText('[data-id="remix-1"]'),/0\/4 클리어 시 해금/)
  await click('#settings')
  await click('#unlockAll')
  await click('#settings')
  await page.setViewportSize(large)
  await page.mouse.move(0,0)
  await page.reload()
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('[data-id="ch02"]').hover()
  await page.locator('[data-id="ch04"]').focus()
  assert.equal(await page.locator('#chat .row').count(),13)
  assert.equal(await page.locator('#chat img[alt=":giteuk:"]').count(),0)
  for(const id of ['haikoko','peek','zero','onyx']) {
    const el=page.locator('#chat img[alt=":'+id+':"]').first()
    assert.equal((await el.boundingBox()).width,26)
  }
  assert.equal(await page.locator('#chat .subscriber').count(),13)
  await page.mouse.move(0,0)
  await page.evaluate(()=>document.activeElement.blur())
  await page.waitForTimeout(400)
  await snap(page,out,1)
  await click('[data-part="2"]')
  await click('#sticker')
  assert.equal(await page.locator('#picker button:visible').count(),10)
  assert.equal(await page.locator('#picker button').first().getAttribute('data-emote'),'haikoko')
  await snap(page,out,2)
  await click('[data-emote="petition"]')
  assert.equal(await page.locator('#chat .row:last-child img[alt=":petition:"]').count(),1)
  await page.fill('#message','<b> :peek: :unknown:')
  await page.press('#message','Enter')
  assert.equal(await page.locator('#chat .row:last-child b').count(),1)
  assert.match(await page.innerText('#chat'),/<b>.*:unknown:/)
  await atlasPanel(page,out)
  await page.setViewportSize(small)
  await page.mouse.move(0,0)
  await page.reload()
  await page.evaluate(()=>document.fonts.ready)
}

export async function runSet({page,out,click,clearEvents,events,until,origin,checkCount,readLog}) {
  const [bundle]=await build({configFile:false,logLevel:'error',
    build:{write:false,lib:{entry:'src/stages/remix1.ts',formats:['es']}}})
  const {remix1:chart}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
  await page.setViewportSize(large)
  await click('[data-part="1"]')
  await click('#settings')
  await page.check('#chaos')
  await click('#settings')
  await clearEvents()
  await click('[data-track="remix-1"]')
  const at=await origin(51.2)
  checkCount(await events(),at)
  assert.equal(await page.isVisible('#skip'),false)
  const order=[]
  for(const {beat,lane,kind} of chart.notes) {
    if(kind!=='tap') continue
    await until(at+beat*.4)
    await page.keyboard.press(lane==='right'?'d':'a')
    const id=await page.getAttribute('#game','data-chapter')
    if(order.at(-1)!==id) order.push(id)
    if(beat===34) {
      await until(at+beat*.4+.17)
      assert.match(await page.innerText('#title'),/REMIX 1 · 1부 종합/)
      await snap(page,out,5)
    }
  }
  assert.deepEqual(order,chart.chapterOrder)
  assert.ok(!(await events()).some(e=>e.name==='remix-1/practice'))
  const log=await readLog('remix-1')
  assert.equal(log.score.miss,0)
  assert.equal(log.score.best,chart.notes.filter(n=>n.kind==='tap').length)
  await click('#return')
  assert.ok(await page.isVisible('[data-track="remix-1"] .record'))
  console.log('REMIX 1 order verified',order)
}

// Fresh browser context only. Carry three old clears through a real Hard session.
export async function hardProgression({page,out,click,skipTest,readLog,until,saved}) {
  await page.evaluate(()=>{
    const win={cleared:true,bestRank:'A',bestAccuracy:93,bestStreak:10,plays:2}
    localStorage.setItem('rakoko_rhythm_save_v1',JSON.stringify({
      stages:{ch02:win,ch06:win,ch04:win},accidentFreeDays:3
    }))
    localStorage.setItem('rakoko.unlockAll','false')
    localStorage.setItem('rakoko.difficulty','expert')
  })
  await page.reload()
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.getAttribute('[data-level="hard"]','aria-pressed'),'true')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rakoko.difficulty')),'hard')
  assert.match(await page.innerText('[data-id="remix-1"]'),/3\/4 클리어 시 해금/)
  assert.equal(await page.isVisible('[data-id="ch02"] .record'),false)
  const start=await skipTest('ch01',25.6,'Enter')
  for(const beat of [3,7,11,15,19,23,27,31,39,47,55,63]) {
    await until(start+beat*.4)
    await page.keyboard.press('Space')
  }
  const log=await readLog('ch01')
  assert.equal(log.difficulty,'hard')
  assert.ok(log.score.accuracy>=85)
  assert.match(await page.innerText('#result'),/어려움/)
  assert.match(await page.innerText('.accuracy'),/통과 기준 85%/)
  await click('#return')
  await page.reload()
  await page.evaluate(()=>document.fonts.ready)
  const save=await saved()
  assert.equal(save.byDifficulty.normal.ch02.bestAccuracy,93)
  assert.equal(save.byDifficulty.hard.ch02.plays,0)
  assert.equal(save.byDifficulty.normal.ch01.plays,0)
  assert.equal(save.byDifficulty.hard.ch01.cleared,true)
  assert.equal(save.accidentFreeDays,4)
  assert.equal(await page.getAttribute('[data-id="remix-1"]','aria-disabled'),'false')
  assert.match(await page.innerText('[data-id="ch01"] .record'),/★ 어려움/)
  await click('[data-level="normal"]')
  assert.match(await page.innerText('[data-id="ch02"] .record'),/✓ A/)
  assert.match(await page.innerText('[data-id="ch01"] .record'),/★ 어려움/)
  await page.screenshot({path:resolve(out,'records.png'),animations:'disabled'})
  await click('[data-track="final-remix"]')
  assert.match(await page.innerText('#notice'),/연습하지 않은 채널/)
  await page.waitForSelector('body[data-view="play"] #game')
  await click('#leave')
}
