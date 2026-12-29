// Re-render actual judged frames. The proof sheet only crops the game canvas.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}})
const errors={console:[],page:[],http:[]}
let browser
try {
  await server.listen()
  browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('pageerror',e=>errors.page.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.console.push(m.text())})
  page.on('response',r=>{if(r.status()>=400) errors.http.push(r.url())})
  page.on('requestfailed',r=>errors.http.push(r.url()))
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port)
  const {shots,proofs,differences}=await page.evaluate(async save=>{
    const {AtlasManager}=await import('/src/engine/AtlasManager.ts')
    const {finalSection}=await import('/src/engine/ChartLinter.ts')
    const {charts}=await import('/src/stages/Session.ts')
    const {Reactions}=await import('/src/stages/Reactions.ts')
    const {StageRenderer}=await import('/src/stages/StageRenderer.ts')
    await document.fonts.ready
    const atlas=new AtlasManager()
    await atlas.warm()
    const surface=()=>Object.assign(document.createElement('canvas'),{width:1280,height:720})
    const game=surface(), tile=surface(), c=tile.getContext('2d')
    const renderer=new StageRenderer(game,atlas)
    const shots=[],proofs={},differences=[]
    const png=el=>el.toDataURL().split(',')[1]
    async function shot(name,id,beat,fail=[]) {
      // Seek directly to this two-room window, without playing intervening cuts.
      renderer.release()
      await atlas.prepare(id,finalSection(beat))
      const chart=charts[id], reactions=new Reactions(chart), beatSec=60/chart.tempo[0].bpm
      for(const [index,n] of chart.notes.entries()) {
        const miss=fail.includes(n.beat)
        if(n.beat>beat || n.kind==='rest' && !miss) continue
        const sec=n.beat*beatSec
        reactions.respond({index,kind:n.kind,lane:n.lane,grade:miss?'Miss':'Perfect',deltaMs:0,sec},sec)
      }
      const frame={chart,beatSec,beat,sec:beat*beatSec,beatsLeft:Infinity,combo:reactions.streak,reactions}
      // Studio's calibration flash lasts two frames after the initial lock.
      if(id==='ch06') for(const offset of [2/(60*beatSec),1/(60*beatSec)])
        renderer.render({...frame,beat:beat-offset,sec:(beat-offset)*beatSec})
      renderer.render(frame)
      if(id==='ch11' && beat>=67) {
        const ctx=game.getContext('2d')
        const panel=x=>new Uint32Array(ctx.getImageData(x,80,408,456).data.buffer)
        const a=panel(20), b=panel(436), d=panel(852)
        if(a.every(pixel=>pixel===a[0])) throw Error('Empty camera')
        let diff=0
        for(let i=0;i<a.length;i++) if(a[i]!==b[i] || a[i]!==d[i]) diff++
        differences.push(diff)
      }
      if(save) proofs[name]=png(game)
      return game
    }
    c.imageSmoothingQuality='high'
    function label(value,x,y,size,color,align='left') {
      c.fillStyle=color
      c.font='850 '+size+'px "Pretendard Variable", sans-serif'
      c.textBaseline='middle'
      c.textAlign=align
      c.fillText(value,x,y)
    }
    const paper='#fffbef', base='#151829'
    function heading(channel,title,detail,tint) {
      c.fillStyle=base
      c.fillRect(0,0,1280,720)
      c.fillStyle=tint
      c.fillRect(0,0,10,85)
      label(channel,34,46,34,tint)
      label(title,315,45,37,paper)
      label(detail,1248,46,24,tint,'right')
    }
    function crop(view,x,y,width,side,caption,cols=2) {
      const w=(1280-(cols-1)*10)/cols, left=(w+10)*side
      c.drawImage(view,x,y,width,566*width/w,left,86,w,566)
      label(caption,left+w/2,688,28,paper,'center')
    }
    const mint='#6df4c5', peach='#ffb697', yellow='#ffdb72'
    heading('CH.03','모션 캡처','MOCAP  /  4 STEPS',mint)
    crop(await shot('left','ch06',8.4),210,151,525,0,'+8   왼발')
    crop(await shot('right','ch06',9.4),210,151,525,1,'+9   오른발')
    shots.push(png(tile))
    heading('CH.06','저 오늘 처음 왔어요','INTERVIEW  /  B + C',peach)
    crop(await shot('shield','ch05',36.35),672,78,583,0,'식사 질문  ·  눈 가리기')
    crop(await shot('counter','ch05',55.35),672,78,583,1,'고인물 검거  ·  잉쨔!')
    shots.push(png(tile))
    heading('CH.10','도전! 기특벨','QUIZ  /  STEAM',yellow)
    crop(await shot('buzzer','ch10',34.32),730,99,550,0,'O / X   버저')
    crop(await shot('shock','ch10',60.7),730,99,550,1,'가짜 멧챠카멜레온  ·  설치 완료')
    shots.push(png(tile))
    heading('CH.11','코코구리의 3분할 노래방','KARAOKE  /  LIVE','#ff9bdd')
    c.drawImage(await shot('vibrato','ch11',78.38),0,77,1280,519,0,109,1280,519)
    label('고음 비브라토   ·   408 × 456   ×   3',640,688,28,paper,'center')
    shots.push(png(tile))
    await shot('split-miss','ch11',78.38,[78])
    heading('CH.04 + 12','생태조사와 방종 민원','SURVEY  /  SIGNOFF',mint)
    crop(await shot('sheet','ch04',.45),842,95,425,0,'응답 검토',3)
    crop(await shot('stamp','signoff',2.37),454,80,372,1,'연장 신청 반려',3)
    crop(await shot('kiss','signoff',69.5),454,80,372,2,'방종 뽀뽀',3)
    shots.push(png(tile))
    heading('FINAL REMIX','올스타 피날레','FEVER LIVE  /  ENCORE',yellow)
    crop(await shot('concert','final-remix',399.32),342,84,596,0,'마이크 라이브')
    crop(await shot('wave','final-remix',439.7),435,226,410,1,'작별 인사')
    shots.push(png(tile))
    if(save) {
      for(const [name,id,b,miss] of [
        ['lower','final-remix',61.2],['alert','ch07',2.28,[2]],['stumble','ch06',9.32,[9]],
        ['nod','ch04',2.29],['squint','ch04',1.38],['smile','ch04',2.8],
        ['greet','ch05',3.3],['suspect','ch05',7.3],['paddles','ch10',1.55],
        ['pc','ch10',49.5],['click','ch10',59.3],
        ['squash','ch11',4.1],['up','ch11',4.52],['desk','signoff',1.4],
        ['offline','signoff',95.9],['group','final-remix',443.4]
      ]) await shot(name,id,b,miss)
    }
    atlas.release()
    return {shots,proofs,differences}
  },!!process.env.M7_PROOFS)
  assert.deepEqual(differences,[0,0])
  assert.deepEqual(errors,{console:[],page:[],http:[]})
  if(process.env.M7_PROOFS) {
    await mkdir(process.env.M7_PROOFS,{recursive:true})
    for(const [key,raw] of Object.entries(proofs))
      await writeFile(process.env.M7_PROOFS+'/'+key+'.png',Buffer.from(raw,'base64'))
  }
  const target=process.env.M7_SHEET||'test-results/m7-wave3-sheet.png'
  execFileSync('python',['scripts/contact-sheet.py',target],{input:JSON.stringify(shots),stdio:['pipe','inherit','inherit']})
  console.log('3-split differing pixels (Perfect/Miss)',differences,'console/page/HTTP 0/0/0')
} finally {
  if(Object.values(errors).some(list=>list.length)) console.error(errors)
  await browser?.close()
  await server.close()
}
