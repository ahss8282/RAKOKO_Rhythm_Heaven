// Play the unmodified production app via keyboard against the Web Audio output clock.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { checkHubImages, playPart3 } from './smoke-m5.mjs'
import { execFileSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { captureTarget } from './capture-target.mjs'

const target=captureTarget('M5_SHEET','m5-contact-sheet.png')
const server=await preview({configFile:false,build:{outDir:'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const captures=[],errors={console:[],page:[],http:[]}
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('console',msg=>{if(msg.type()==='error') errors.console.push(msg.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',res=>{if(res.status()>=400) errors.http.push(res.status()+' '+res.url())})
  page.on('requestfailed',req=>errors.http.push(req.url()+' '+req.failure()?.errorText))
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await page.evaluate(()=>document.fonts.ready)
  async function snap() {
    captures.push((await page.screenshot({animations:'disabled'})).toString('base64'))
  }
  const parts=[['ch01','ch02','ch06','ch04','remix-1'],['ch07','ch05','ch03','sebae','remix-2'],
    ['bongpang','ch10','ch11','signoff','final-remix']]
  for(const [i,tracks] of parts.entries()) {
    await page.click('[data-part="'+(i+1)+'"]')
    await checkHubImages(page)
    assert.equal(await page.innerText('#openCount'),'5 / 5 OPEN')
    assert.deepEqual(await page.locator('.channel.open').evaluateAll(els=>els.map(e=>e.dataset.track)),tracks)
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#hub,#channels,.channel,.channel strong')]
      .filter(el=>{
        const r=el.getBoundingClientRect()
        return el.scrollHeight>el.clientHeight || el.scrollWidth>el.clientWidth ||
          r.bottom>innerHeight+.5 || r.top<0 || r.left<0 || r.right>innerWidth+.5
      }).map(el=>[el.id||el.tagName,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]))
    assert.deepEqual(overflow,[])
    console.log('PART '+(i+1)+'  5 / 5 OPEN  thumbnails 5/5  1280x720 overflow 0')
  }
  assert.deepEqual(await page.locator('.channel:has(.keys)').evaluateAll(els=>els.map(e=>e.dataset.id)),
    ['ch10','signoff','final-remix'])
  assert.deepEqual(await page.locator('.channel img').evaluateAll(els=>els.map(e=>new URL(e.src).pathname)),
    ['bongpang','10','11','12','final'].map(n=>'/assets/ch-'+n+'.webp'))
  assert.equal(await page.innerText('[data-track="final-remix"] .code'),'112 BARS · 3 MIN')
  await page.mouse.move(0,0)
  await page.waitForTimeout(250)
  await snap()
  await page.click('#settings')
  await page.check('#chaos')
  await page.click('#settings')
  await playPart3(page,snap,process.argv.includes('--include-final'))
  assert.equal(captures.length,6)
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  execFileSync('python',['scripts/contact-sheet.py',target],{input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  assert.ok((await stat(target)).size>0)
  console.log('Console / page / HTTP errors  0 / 0 / 0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
