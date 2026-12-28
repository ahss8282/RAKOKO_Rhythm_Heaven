import { chromium } from 'playwright'
import { preview } from 'vite'
import { playPart2 } from './smoke-m4.mjs'
import { setSwitch } from './hub-settings.mjs'
import { execFileSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { captureTarget } from './capture-target.mjs'

const target=captureTarget('M4_SHEET','m45-contact-sheet.png')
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
  const fits=()=>page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight &&
    document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('.channel,#result .actions,.screen')].every(el=>{
      const r=el.getBoundingClientRect()
      return r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
    }))
  async function snap() {
    assert.ok(await fits(),'1280x720 viewport overflow')
    captures.push((await page.screenshot({animations:'disabled'})).toString('base64'))
  }
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await page.evaluate(()=>document.fonts.ready)
  await setSwitch(page,'unlockAll',true)
  for(const part of [1,3,2]) {
    await page.click('[data-part="'+part+'"]')
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
    assert.equal(await page.innerText('#openCount'),'5 / 5 OPEN')
    assert.ok(await fits())
  }
  assert.deepEqual(await page.locator('.channel:has(.keys)').evaluateAll(els=>els.map(e=>e.dataset.id)),
    ['ch07','ch05','ch03','remix-2'])
  const banner=page.locator('[data-track="remix-2"] img')
  assert.deepEqual(await banner.evaluate(img=>[new URL(img.src).pathname,img.naturalWidth,img.naturalHeight]),
    ['/assets/ch-remix2.webp',640,880])
  await page.mouse.move(0,0)
  await page.waitForTimeout(230)
  await snap()
  assert.equal(await page.isChecked('#chaos'),true)
  await playPart2(page,snap)
  assert.equal(captures.length,6)
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  execFileSync('python',['scripts/contact-sheet.py',target],{input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  assert.ok((await stat(target)).size>0)
  console.log('All three tabs fit at 1280x720. 0 console errors, 0 page errors, 0 failed HTTP requests.')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
