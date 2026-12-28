// Run after npm run build. Optionally pass an already running Vite URL as well.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import { checkHubImages } from './smoke-m5.mjs'

const key='rakoko_rhythm_save_v1'
const record={cleared:true,bestRank:'A',bestAccuracy:94,bestStreak:18,plays:3}
const stages=Object.fromEntries(['ch01','ch02','ch06','ch04','remix-1','ch07','ch05','ch03','sebae','remix-2']
  .map(id=>[id,record]))
const legacy=JSON.stringify({stages,byDifficulty:{normal:stages,hard:{ch04:record}},
  accidentFreeDays:10,unlocks:{ch05Mask:true},ch05MaskEnabled:false})
const tracks=['bongpang','ch10','ch11','signoff','final-remix']

async function check(browser,url,profile) {
  const gated=profile==='M4.5 gated'
  const storage=profile==='clean'?[]:[
    {name:key,value:legacy},{name:'rakoko.difficulty',value:'hard'},
    {name:'rakoko.unlockAll',value:String(!gated)}
  ]
  const page=await browser.newPage({viewport:{width:1280,height:720},
    storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:storage}]}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
  page.on('requestfailed',req=>errors.push(req.failure()?.errorText+' '+req.url()))
  page.on('response',res=>{
    const type=res.headers()['content-type']??''
    if(res.status()>=400 || (/^\/(assets|audio)\//.test(new URL(res.url()).pathname) && type.includes('text/html')))
      errors.push(res.status()+' '+type+' '+res.url())
  })
  try {
    await page.goto(url)
    await page.evaluate(()=>{
      const notice=document.querySelector('#notice')
      window.toasts=[]
      new MutationObserver(()=>{if(!notice.hidden) window.toasts.push(notice.textContent)})
        .observe(notice,{attributes:true,childList:true,subtree:true})
    })
    for(const part of [1,2,3]) {
      await page.click('[data-part="'+part+'"]')
      await checkHubImages(page)
    }
    assert.deepEqual(await page.locator('.channel').evaluateAll(els=>els.map(el=>el.dataset.track)),tracks)
    assert.equal(await page.isChecked('#unlockAll'),!gated)
    assert.equal(await page.getAttribute('[data-track="final-remix"]','aria-disabled'),String(gated))
    for(const id of tracks) {
      const final=id==='final-remix'
      if(gated && final) {
        // The four abandoned runs must not unlock FINAL. Use the actual setting.
        assert.equal(await page.getAttribute('[data-track="final-remix"]','aria-disabled'),'true')
        await page.click('#settings')
        await page.check('#unlockAll')
        await page.click('#settings')
      }
      const chapter=final?'ch01':id
      await page.click('[data-track="'+id+'"]')
      await page.waitForSelector('body[data-view="play"] #game[data-chapter="'+chapter+'"][data-phase="'+
        (final?'main':'listen')+'"]',{timeout:10000})
      if(!final) await page.click('#skip')
      await page.waitForFunction(()=>document.querySelector('#game').dataset.phase==='main' &&
        document.querySelector('#clockRead').textContent.startsWith('0:01'),null,{timeout:7000})
      await page.click('#leave')
      await checkHubImages(page)
    }
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),storage.length?legacy:null)
    assert.deepEqual(await page.evaluate(()=>window.toasts),[])
    assert.deepEqual(errors,[])
    console.log(url,profile,'15/15 images, 5/5 main clocks, console/page/HTTP/toasts 0/0/0/0')
  } finally {
    if(errors.length) console.error(errors)
    await page.close()
  }
}

const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
const run=async url=>{
  for(const profile of ['clean','M4.5','M4.5 gated']) await check(browser,url,profile)
}
let dev,dist
try {
  if(process.argv[2]) await run(process.argv[2])
  dev=await createServer({server:{host:'127.0.0.1',port:5183,open:false}})
  await dev.listen()
  await run(dev.resolvedUrls.local[0])
  dist=await preview({preview:{host:'127.0.0.1',port:4183,open:false}})
  await run(dist.resolvedUrls.local[0])
} finally {
  await browser.close()
  await dist?.close()
  await dev?.close()
}
