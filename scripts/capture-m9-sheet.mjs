// Seek the real renderer with judged input. Captions sit outside the native frames.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',open:false,port:0,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
  page.on('requestfailed',r=>errors.push(r.url()))
  await page.goto(server.resolvedUrls.local[0])
  const {png,scenes}=await page.evaluate(async()=>{
    const {AtlasManager}=await import('/src/engine/AtlasManager.ts')
    const {finalSection}=await import('/src/engine/ChartLinter.ts')
    const {Judgement}=await import('/src/engine/Judgement.ts')
    const {TempoMap}=await import('/src/engine/TempoMap.ts')
    const {charts}=await import('/src/stages/Session.ts')
    const {practiceSteps,PracticeController}=await import('/src/stages/PracticeController.ts')
    const {Reactions,phraseAt}=await import('/src/stages/Reactions.ts')
    const {bowPose}=await import('/src/stages/NewYear.ts')
    const {StageRenderer}=await import('/src/stages/StageRenderer.ts')
    const {closing}=await import('/src/stages/final_remix.ts')
    const atlas=new AtlasManager()
    await atlas.warm()
    await document.fonts.ready
    const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height})
    const w=1280,h=720,gap=24,bar=68
    const game=canvas(w,h), sheet=canvas(2*w+3*gap,3*(bar+h)+4*gap)
    const renderer=new StageRenderer(game,atlas), c=sheet.getContext('2d')
    c.fillStyle='#10141f'
    c.fillRect(0,0,sheet.width,sheet.height)
    const lesson=new PracticeController(practiceSteps.ch10)
    lesson.index=2
    lesson.mode='try'
    const panels=[
      ['ch10',5.25,'CH.10    런처 두 번째 입력','PRACTICE C',lesson],
      ['ch07',95.65,'CH.05    터렛 방어 성공','VICTORY'],
      ['ch05',3.35,'CH.06    인터뷰 데스크','LIVE'],
      ['sebae',71.8,'CH.08    다섯 번 세배 후 기립','PATTERN C'],
      ['ch11',78.35,'CH.11    염소 비브라토','3-SPLIT'],
      ['final-remix',441.5,'FINAL REMIX    방종 실패','BLACKOUT']
    ]
    const scenes=[]
    for(const [i,[id,beat,title,detail,practice]] of panels.entries()) {
      renderer.release()
      await atlas.prepare(id,finalSection(beat))
      const chart=practice?.step.chart??charts[id], sec=new TempoMap(chart.tempo).beatToSec(beat)
      const judge=new Judgement(chart,'normal'), reactions=new Reactions(chart)
      for(const [index,n] of chart.notes.entries()) {
        if(n.beat>beat) break
        if(n.kind==='tap' && !(id==='final-remix' && n.beat===closing.cover))
          judge.input(judge.times[index],true,n.lane)
      }
      judge.advance(sec)
      for(const row of judge.results) reactions.respond(row,row.sec)
      const {miss,combo}=judge.score()
      if(miss!==Number(id==='final-remix')) throw Error('Unexpected misses in '+id)
      const f={chart,practice,reactions,beat,sec,combo,beatsLeft:Infinity}
      if(id==='sebae' && bowPose(f,phraseAt(chart,beat))!=='stand') throw Error('Expected a standing rest')
      renderer.render(f)
      scenes.push(game.dataset.scene)
      const x=gap+i%2*(w+gap),y=gap+Math.floor(i/2)*(bar+h+gap)
      c.fillStyle='#20283b'
      c.fillRect(x,y,w,bar)
      c.textBaseline='middle'
      c.textAlign='left'
      c.font='900 28px "Pretendard Variable"'
      c.fillStyle='#7bf5d0'
      c.fillText('0'+(i+1),x+24,y+bar/2)
      c.fillStyle='#fafbff'
      c.fillText(title,x+91,y+bar/2)
      c.textAlign='right'
      c.font='740 23px "Pretendard Variable"'
      c.fillStyle='#bdd0e7'
      c.fillText(detail+'    /    BEAT '+beat,x+w-24,y+bar/2)
      c.drawImage(game,x,y+bar)
    }
    atlas.release()
    return {png:sheet.toDataURL().split(',')[1],scenes}
  })
  assert.deepEqual(scenes,['launcher','turret','interview','sebae','karaoke','offline'])
  assert.deepEqual(errors,[])
  await mkdir('test-results',{recursive:true})
  await writeFile('test-results/m9-sheet.png',Buffer.from(png,'base64'))
  console.log('2 × 3 PNG test-results/m9-sheet.png · 6/6 scenes · 0 browser errors')
} finally {
  await browser?.close()
  await server.close()
}
