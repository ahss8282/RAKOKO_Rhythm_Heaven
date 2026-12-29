// Capture from the real renderer at controlled output times. No debug hooks in the game.
import { AtlasManager } from '../src/engine/AtlasManager'
import { StageRenderer } from '../src/stages/StageRenderer'
import { charts } from '../src/stages/Session'
import { Reactions } from '../src/stages/Reactions'
import { rect, text } from '../src/stages/Drawing'
import { signs, animals } from '../src/stages/ch03_patterns.json'

function surface() {
  const el=document.createElement('canvas')
  el.width=1280
  el.height=720
  return el
}

export async function panels() {
  const atlas=new AtlasManager(), game=surface(), sheet=surface()
  const c=sheet.getContext('2d')!, renderer=new StageRenderer(game,atlas)
  const png=(el=game)=>el.toDataURL().split(',')[1]
  const shots:Record<string,string>={}
  await atlas.warm()
  const prepare=async(id:'ch01'|'ch07'|'ch03'|'sebae'|'remix-1')=>{
    await atlas.prepare(id)
    renderer.prepare(id)
    const chart=charts[id], beatSec=60/chart.tempo[0].bpm
    return (beat:number,fail:number[]=[]):HTMLCanvasElement=>{
      const reactions=new Reactions(chart)
      for(const [index,n] of chart.notes.entries()) {
        const miss=fail.includes(n.beat)
        if(n.beat>beat || n.kind==='rest' && !miss) continue
        const sec=n.beat*beatSec
        reactions.respond({index,kind:n.kind,grade:miss?'Miss':'Perfect',deltaMs:0,sec,lane:n.lane},sec)
      }
      const f={chart,beat,beatSec,sec:beat*beatSec,beatsLeft:Infinity,combo:reactions.streak,reactions}
      renderer.render(f)
      return game
    }
  }
  const booth=await prepare('ch01')
  shots.ng=png(booth(35.43,[35]))
  shots.lock=png(booth(35.38))
  shots.peek=png(booth(34.6))
  shots.greet=png(booth(3.4))
  shots.miss=png(booth(3.59,[3]))
  shots.standby=png(booth(35.95,[35]))
  const remix=await prepare('remix-1')
  shots.fever=png(remix(115.35))
  const defense=await prepare('ch07')
  shots.turrets=png(defense(54.29))
  shots.mine=png(defense(55.32))
  shots.chain=png(defense(85.4))
  shots.win=png(defense(95.85))
  shots.fail=png(defense(95.85,Array.from({length:96},(_,i)=>i)))
  const fortune=await prepare('ch03')
  shots.train=png(fortune(75.48))
  shots.board=png(fortune(76.45))
  shots.eastMiss=png(fortune(6.48,[6]))
  shots.call=png(fortune(0))
  const dark='#16152b', ivory='#fff8e7', coral='#ff9d8c', mint='#74efc9', gold='#ffd686'
  rect(c,0,0,1280,720,0,dark)
  for(const [i,t] of [2.56,6.8].entries()) {
    const y=360*i, color=i?'#99bcff':coral
    const item=fortune(t)
    shots[i?'east':'west']=png(item)
    c.drawImage(item,0,79,1280,520,339,y+4,866,352)
    rect(c,75,y+42,225,276,24,i?'#242d58':'#492738')
    text(c,i?'EAST':'WEST',187,y+97,26,color,900)
    text(c,i?'D':'A',187,y+180,91,ivory,970)
    text(c,i?'동부  ▼':'서부  ▲',187,y+268,26,color,900)
  }
  shots.presenter=png(sheet)
  rect(c,0,0,1280,720,0,dark)
  text(c,'CH.07    /    열두 띠 키몽',40,51,34,ivory,960,'left')
  text(c,'띠별 운세    ✦    ZODIAC',1236,51,24,gold,850,'right')
  signs.forEach((name,i)=>{
    const x=32+i%4*306,y=95+Math.floor(i/4)*201
    rect(c,x,y,295,188,16,i%2?'#252545':'#2a2a4d')
    atlas.draw(c,'zodiac-kimong/'+name+'_idle',x+92,y+168,151)
    text(c,String(i+1).padStart(2,'0'),x+184,y+61,21,mint,910,'left')
    text(c,animals[i]+'띠',x+184,y+105,animals[i].length===3?26:32,ivory,940,'left')
  })
  shots.grid=png(sheet)
  const bow=await prepare('sebae')
  shots.bow=png(bow(78.22))
  shots.kneel=png(bow(80.8))
  shots.tired=png(bow(92.9))
  shots.fall=png(bow(69.25,[69]))
  c.drawImage(bow(78.22),0,0)
  rect(c,0,578,1280,142,0,dark)
  const cells=['stand','hands_together','kneel_down','kneel_ready','deep_bow','rise_kneel','tired','miss']
  const labels=['기립','공수','내려가기','무릎 준비','큰절','일으키기','지침','실수']
  cells.forEach((name,i)=>{
    const x=80+i*160
    if(i===4) rect(c,x-77,582,154,134,12,'#5e3441',gold)
    atlas.draw(c,'ch08-sebae/'+name,x,683,[96,96,79,73,55,70,73,69][i])
    text(c,labels[i],x,700,19,i===4?gold:ivory,860)
  })
  shots.sebae=png(sheet)
  atlas.release()
  return shots
}
