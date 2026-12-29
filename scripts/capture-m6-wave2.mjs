// Observe the built game's Web Audio start times and send actual Playwright
// key presses. The game clock, judgment windows and score remain unmodified.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { checkPart } from './hub-settings.mjs'

const target=process.env.M6_SHEET || 'test-results/m6-wave2-sheet.png'
const [bundle]=await build({configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'src/stages/Session.ts',formats:['es']}}})
const {charts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.output[0].code).toString('base64'))
const server=await preview({configFile:false,preview:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
const sprites=JSON.parse(await readFile('dist/assets/hamma.json','utf8')).frames
const captures=[],regression=[]
const scores={bongpang:60,ch11:40,ch10:34,signoff:32,'final-remix':159}
let browser
try {
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const loads=[]
  page.on('console',msg=>{if(msg.type()==='error') errors.console.push(msg.text())})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('response',res=>{
    if(res.status()>=400) errors.http.push(res.status()+' '+res.url())
    if(res.url().includes('/assets/hamma.')) loads.push(res.url().split('.').at(-1))
  })
  page.on('requestfailed',req=>errors.http.push(req.url()+' '+req.failure()?.errorText))
  await page.addInitScript(frames=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if((this.buffer?.duration>10 && !window.mainPlaying) || this.loop) {
        window.device=this.context
        window.downbeat=args[0]
        window.mainPlaying=!this.loop
      }
      return start.apply(this,args)
    }
    const draw=CanvasRenderingContext2D.prototype.drawImage
    const names=Object.entries(frames)
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
      if(this.canvas.id==='game' && image instanceof ImageBitmap && image.width===1280 && image.height===1280) {
        window.pose=names.find(([, [f]])=>f.x===args[0] && f.y===args[1])?.[0]
      }
      return draw.call(this,image,...args)
    }
    const text=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(value,...args) {
      if(this.canvas.width===408 && this.canvas.height===456) window.syllable=value
      return text.call(this,value,...args)
    }
  },sprites)
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  await page.click('[data-part="3"]')
  await page.mouse.move(0,0)
  await page.evaluate(()=>document.fonts.ready)
  const dimensions=await page.locator('#hub .channel:not([data-track="final-remix"]) > img').evaluateAll(
    imgs=>Promise.all(imgs.map(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]})))
  assert.deepEqual(dimensions,Array(4).fill([800,520]))
  await checkPart(page,3,false)
  const overflow=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight])
  assert.deepEqual(overflow,[0,0])
  await page.waitForTimeout(350)
  captures[0]=(await page.screenshot()).toString('base64')
  assert.deepEqual(loads,[])
  console.log('PART 3 · 4 / 5 OPEN',dimensions,'overflow',overflow)
  const phase=(mode,step)=>page.waitForSelector('body[data-view="play"] #game[data-phase="'+mode+'"]'+(step?'[data-step="'+step+'"]':''))
  let beatSec
  const until=beat=>page.waitForFunction(b=>{
    const {contextTime,performanceTime}=window.device.getOutputTimestamp()
    return performanceTime>0 && contextTime+(performance.now()-performanceTime)/1000>=window.downbeat+b-.016
  },beat*beatSec,{polling:4,timeout:16000})
  const game=page.locator('#game')
  async function snap(scene,pose) {
    assert.equal(await game.getAttribute('data-scene'),scene)
    if(pose) assert.equal(await page.evaluate(()=>window.pose),pose)
    return game.evaluate(c=>c.toDataURL().split(',')[1])
  }
  async function verifySplit(beat) {
    await until(beat+.42)
    const differences=await game.evaluate(canvas=>{
      const ctx=canvas.getContext('2d')
      const panel=x=>new Uint32Array(ctx.getImageData(x,80,408,456).data.buffer)
      const a=panel(20), b=panel(436), c=panel(852)
      let n=0
      for(let i=0;i<a.length;i++) if(a[i]!==b[i] || a[i]!==c[i]) n++
      if(window.syllable!=='메-에-에!' || a.every(pixel=>pixel===a[0])) throw Error('Missing live vibrato')
      return n
    })
    assert.equal(differences,0)
    console.log('CH.11',beat,'three identical 408x456 frames,',differences,'different pixels')
  }
  for(const [id,count] of Object.entries(scores)) {
    beatSec=60/charts[id].tempo[0].bpm
    if(id==='final-remix') await checkPart(page,3,true)
    await page.evaluate(()=>{window.mainPlaying=false})
    await page.click('[data-track="'+id+'"]')
    if(id!=='final-remix') {
      await phase('listen',1)
      if(id==='ch11') {
        // One 16-beat demo and one successful trial per lesson.
        for(const step of [1,2]) {
          await phase('try',step)
          const base=16+(step-1)*32
          const part=charts.ch11.phrases.find(p=>p.pattern===(step===1?'A':'B'))
          for(const n of charts.ch11.notes.filter(n=>n.beat>=part.beat && n.beat<part.beat+16)) {
            await until(base+n.beat-part.beat)
            await page.keyboard.press('Space')
          }
        }
        await phase('listen',3)
        await verifySplit(64+6)
        await verifySplit(64+14)
      }
      await page.keyboard.press('Enter')
    }
    await page.waitForFunction(()=>window.mainPlaying,undefined,{polling:4})
    await page.mouse.move(0,0)
    for(const {beat,lane,kind} of charts[id].notes) {
      if(kind!=='tap') continue
      await until(beat)
      await page.keyboard.press(lane==='right'?'d':lane==='left'?'a':'Space')
      if(id==='bongpang' && beat===73) {await until(73.37);captures[1]=await snap('bongpang','pack')}
      if(id==='ch11' && [70,78,86,94].includes(beat)) {
        await verifySplit(beat)
        if(beat===78) captures[3]=await snap('karaoke')
      }
      if(id==='ch10' && beat===26) {await until(26.38);regression[0]=await snap('quiz')}
      if(id==='ch10' && beat===59) {await until(59.45);regression[1]=await snap('launcher')}
      if(id==='signoff' && beat===34) {await until(34.31);regression[2]=await snap('signoff')}
      if(id==='signoff' && beat===87) {await until(87.35);regression[3]=await snap('signoff')}
    }
    if(id==='bongpang') {
      await until(96.55)
      captures[2]=await snap('bongpang','shock')
    }
    await page.waitForSelector('#return',{timeout:10000})
    const stats=(await page.locator('.stats strong').allTextContents()).map(Number)
    console.log(id,'Perfect',stats[0],'Good',stats[1],'Miss',stats[2],'max combo',stats[3])
    if(stats[0]!==count) {
      const pending=page.waitForEvent('download')
      await page.click('#log')
      const replay=JSON.parse(await readFile(await (await pending).path(),'utf8'))
      console.log('Off-beat inputs',replay.results.filter(r=>r.grade!=='Perfect'))
    }
    assert.deepEqual(stats,[count,0,0,count])
    await page.click('#return')
  }
  assert.deepEqual(loads.sort(),['json','json','webp','webp'])
  const atlas=(await readFile('dist/assets/hamma.webp')).toString('base64')
  ;[captures[4],captures[5]]=await page.evaluate(async ({atlas,sprites,regression})=>{
    async function load(base64,type='png') {
      const im=new Image()
      im.src='data:image/'+type+';base64,'+base64
      await im.decode()
      return im
    }
    const canvas=document.createElement('canvas')
    canvas.width=1280;canvas.height=720
    const c=canvas.getContext('2d')
    const image=await load(atlas,'webp')
    c.imageSmoothingQuality='high'
    const label=(value,x,y,size,fill)=>{
      c.fillStyle=fill;c.font='850 '+size+'px "Pretendard Variable",sans-serif'
      c.fillText(value,x,y)
    }
    c.fillStyle='#111420';c.fillRect(0,0,1280,720)
    label('CH.09   /   오구라함마',30,54,29,'#fff6df')
    label('BONGPANG    •    05 POSES',994,51,20,'#72ffd6')
    c.textAlign='center'
    Object.entries(sprites).forEach(([pose,[{x,y,w,h}]],i)=>{
      const mid=136+252*i
      c.fillStyle='#212c42';c.beginPath();c.roundRect(mid-119,84,238,324,17);c.fill()
      const s=Math.min(225/w,258/h)
      c.drawImage(image,x,y,w,h,mid-w*s/2,355-h*s,w*s,h*s)
      label(pose,mid,389,24,'#ffce59')
      c.fillStyle='#304463';c.fillRect(mid-116,455,232,223)
      c.drawImage(image,x+Math.round(w*.48)-116,y+80,232,223,mid-116,455,232,223)
    })
    label('1 : 1',640,440,17,'#96aecf')
    const strip=canvas.toDataURL().split(',')[1]
    const scenes=await Promise.all(regression.map(frame=>load(frame)))
    scenes.forEach((scene,i)=>c.drawImage(scene,i%2*640,Math.floor(i/2)*360,640,360))
    return [strip,canvas.toDataURL().split(',')[1]]
  },{atlas,sprites,regression})
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  assert.equal(captures.filter(Boolean).length,6)
  execFileSync('python',['scripts/contact-sheet.py',target],{input:JSON.stringify(captures),stdio:['pipe','inherit','inherit']})
  assert.ok((await stat(target)).size>0)
  console.log('Console / page / HTTP errors 0 / 0 / 0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
