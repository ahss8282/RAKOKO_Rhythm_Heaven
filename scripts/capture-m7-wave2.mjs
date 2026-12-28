import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'scripts/wave2-preview.ts',name:'stageShots',formats:['iife']}}})
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('console',m=>{if(m.type()==='error') errors.console.push(m.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',r=>{if(r.status()>=400) errors.http.push(r.status()+' '+r.url())})
  page.on('requestfailed',r=>errors.http.push(r.url()))
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await page.click('[data-part="2"]')
  await page.mouse.move(0,0)
  await page.evaluate(()=>document.fonts.ready)
  await page.locator('#hub .channel > img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
  const overflow=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
    document.documentElement.scrollHeight-innerHeight,scrollX,scrollY])
  assert.deepEqual(overflow,[0,0,0,0])
  for(const [id,name] of [['ch03','03'],['sebae','sebae']]) {
    assert.equal(await page.locator('[data-track="'+id+'"] > img').evaluate(img=>new URL(img.src).pathname),'/assets/ch-'+name+'.webp')
  }
  const hub=(await page.screenshot({animations:'disabled'})).toString('base64')
  await page.addScriptTag({content:bundle.output[0].code})
  const frames=await page.evaluate(()=>window.stageShots.panels())
  const shots=[frames.ng,frames.turrets,frames.presenter,frames.grid,frames.sebae,hub]
  const target=process.env.M7_SHEET||'test-results/m7-wave2-sheet.png'
  if(process.env.M7_PROOFS) {
    await mkdir(process.env.M7_PROOFS,{recursive:true})
    for(const [k,v] of Object.entries(frames))
      await writeFile(process.env.M7_PROOFS+'/'+k+'.png',Buffer.from(v,'base64'))
  }
  execFileSync('python',['scripts/contact-sheet.py',target],{
    input:JSON.stringify(shots),stdio:['pipe','inherit','inherit']})
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  console.log('1280×720 PART 2 overflow and scroll',overflow,'console/page/HTTP 0/0/0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
