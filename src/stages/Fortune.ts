import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { zodiacCard } from '../engine/CycleGrid'
import { circle, clamp, ellipse, gold, layer, mint, rect, smooth, spark, text, type Context } from './Drawing'
import { currentCall, dark, ivory, response } from './Part2Hud'
import type { Frame } from './StageRenderer'

const blue='#2459c2', red='#c43d51'
const rankX=(rank:number)=>113+(rank-1)*51+(rank>6?13:0)

// Card and sound travel on the same scheduled cue, including across remix cuts.
export function forecast(f:Frame,p:Phrase) {
  const call=currentCall(f,p)
  const card=zodiacCard(call)
  const session=f.chart.track==='ch03' && !f.practice
  const a=f.reactions.onBeat(call.beat+(card.clutch?3:2))
  const b=card.clutch?f.reactions.onBeat(call.beat+4):undefined
  const result=b??a
  const miss=a?.grade==='Miss'||b?.grade==='Miss'
  const age=result?f.sec-result.at:Infinity
  const first=card.clutch && !!a && a.grade!=='Miss'
  const boarded=first && !!b && b.grade!=='Miss'
  const progress=session?clamp(f.beat<32?f.beat/64:.5+(f.beat-32)/128):
    p.pattern==='A'?.28+.28*clamp((f.beat-p.beat)/16):.78
  return {...card,rank:boarded?6:card.rank,first,boarded,progress,miss,age,grade:result?.grade,elapsed:f.beat-call.beat}
}

export class Fortune {
  private screen=layer(36,118,728,423,c=>{
    rect(c,38,119,723,420,22,'#201b43','#ffe8bd')
    rect(c,51,132,697,392,13,ivory)
    rect(c,51,132,697,63,12,'#453483')
    rect(c,51,178,697,17,0,'#453483')
    for(let i=0;i<3;i++) circle(c,82+i*22,163,6,['#ff8985',gold,mint][i])
    text(c,'PPT',702,165,21,'#e9dbff',930)
    rect(c,72,405,320,103,13,'#ffdbd7')
    rect(c,406,405,320,103,13,'#dbe7ff')
    rect(c,397,395,4,122,1,'#43336a')
    for(let i=1;i<=12;i++) text(c,String(i),rankX(i),431,22,i>6?blue:red,920)
    text(c,'서부  (1–6위)',233,480,25,red,950)
    text(c,'동부  (7–12위)',566,480,25,blue,950)
  })
  private charts=[false,true].map(east=>layer(52,195,696,199,c=>{
    const tint=east?'#418eff':'#ff886e'
    rect(c,52,195,696,199,0,east?'#e7f3ff':'#fff6eb')
    for(let i=0;i<5;i++) rect(c,60,214+i*40,680,1,0,tint+'24')
    const data=[0,22,13,55,42,59,102,89,127,111,144]
    c.beginPath()
    for(const [i,h] of data.entries()) c.lineTo(432+i*29,east?221+h:368-h)
    c.strokeStyle=tint+'55';c.lineWidth=6;c.stroke()
    for(let j=0;j<3;j++) spark(c,79+j*116,240+j%2*85,8+j*3,tint+'a6')
  }))
  constructor(private c:Context,private atlas:AtlasManager) {}

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c,atlas}=this
    const {rank,animal,sign,clutch,first,boarded,progress,elapsed,age,miss,grade}=forecast(f,p)
    const east=rank>6, tint=east?blue:red
    const chatting=p.pattern==='A' && progress<.125
    const slide=p.pattern==='A'?'곤방요루!  ·  띠별 운세':'어흐아사  ·  띠별 운세'
    const clock=Math.floor(870+480*progress)
    const hour=Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0')
    const phase=smooth(progress<.5?progress*2:progress*2-1)
    atlas.background(c,progress<.5?'ch03':'sunset')
    c.save();c.globalAlpha=phase
    atlas.background(c,progress<.5?'sunset':'night')
    c.restore()
    this.screen(c)
    this.charts[Number(east)](c)
    text(c,slide,395,165,31,ivory,930)
    const success=!!grade && !miss && (!clutch||boarded)
    const jumping=first && !boarded && !miss
    const pop=1+.12*Math.exp(-6*Math.max(0,elapsed))
    const travel=smooth(age/.24)
    const pose=boarded?'land':jumping?'jump':!success?'idle':east?'east_slump':'west_cheer'
    const mx=clutch?rankX(rank)-(jumping?39*travel:0):
      377+(success?(east?68:-80)*travel:0)
    const leap=jumping?Math.sin(Math.PI*.85*clamp(age/.43)):success && !east?Math.sin(Math.PI*clamp(age/.48)):0
    const y=394-49*leap
    const size=success && east?138:153
    const badge=clutch?615:621
    ellipse(c,mx,392,63-23*leap,8,'#41214b29')
    atlas.draw(c,'zodiac-kimong/'+sign+'_'+pose,mx,y,size*pop)
    text(c,animal+'띠'+(clutch&&!boarded?'?':''),157,271,animal.length>2?34:41,dark,950)
    const verdict=miss?'다음 기회에':success?'✓  '+grade!.toUpperCase():clutch?'막차 도전':'오늘의 운세'
    rect(c,69,309,176,45,16,success?'#00784d':dark)
    text(c,verdict,157,333,success?22:21,success?'#bdffdd':ivory,920)
    text(c,'#'+rank,badge,267,79*pop,tint,970)
    const move=clutch?boarded?'서부 탑승!':'7위 → 6위':east?'▼ 동부네요!':'▲ 서부네요!'
    rect(c,519,323,204,55,13,east?blue:'#d23d50')
    text(c,move,badge,352,26,ivory,930)
    const x=rankX(rank)
    circle(c,x,430,21,tint)
    text(c,String(rank),x,431,24,ivory,920)
    if(miss) {
      const lane=f.reactions.last?.lane??(clutch||!east?'left':'right')
      const mark=lane==='right'?683:109
      circle(c,mark,479,19,'#a5203c')
      text(c,'×',mark,480,32,'white',970)
    }
    const presenter=miss && age<.6?'miss_flustered':clutch&&!boarded?'train_call':
      elapsed<.34?'idle':east?'east_pointer':'west_present'
    rect(c,970,104,271,57,19,dark)
    circle(c,996,132,7,'#ff617f')
    text(c,chatting?'방송 시작':'방송 중',1061,133,22,ivory)
    text(c,hour,1173,133,31,gold,930)
    ellipse(c,1032,570,105,15,'#25153773')
    atlas.draw(c,'ch03-presenter/'+presenter,1013,573,404)
    if(boarded) {
      for(const x of [792,873,1144,1225]) spark(c,x,202+38*Math.cos(f.sec*8+x),15,gold)
      rect(c,164,532,470,54,23,dark,gold)
      text(c,'서부 막차 탑승!!',399,560,32,gold,970)
    }
    const prompt=miss?clutch?'7위에 잔류':'방향 확인!':clutch?boarded?'탑승 성공!':first?'한 번 더!':'막차 두 번!':east?'올 블루…':'서부 진입!'
    response(c,f,p,rail,prompt,clutch?'막차 ×2':'서부 환호','동부 오열')
  }
}
