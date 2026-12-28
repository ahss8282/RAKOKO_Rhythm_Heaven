import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { circle, clamp, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { coral, ivory, meter, response } from './Part2Hud'
import { impact } from './Part3Hud'
import { keyLabels, quizKey } from './KeyGuides'
import { phrasesIn } from './Reactions'
import type { Frame } from './StageRenderer'

const navy='#0b1c54'
const audience=['kimong/hd-idle','expr/idle_sparkle','kimong/hd-success','expr/idle_grin']

export function quizCard(f:Frame,p:Phrase) {
  const start=p.beat+4*Math.floor(Math.max(0,f.beat-p.beat)/4)
  const keys=f.chart.notes.filter(n=>n.kind==='tap' && n.beat>=start && n.beat<start+4).map(n=>{
    const result=f.reactions.onBeat(n.beat)
    const lane=n.lane==='left'?'left':'right'
    return {...quizKey(lane,p.pattern==='C'),buttons:keyLabels[lane],lane,
      checked:!!result && result.grade!=='Miss',miss:result?.grade==='Miss'}
  })
  const pending=keys.findIndex(k=>!k.checked && !k.miss)
  return {keys,pending,complete:keys.length>0 && keys.every(k=>k.checked)}
}

// The broadcaster gets every question right. Only the player's timing
// and lane are judged. No quiz outcome is carried into the launcher.
export class QuizBell {
  private board=layer(33,132,664,334,c=>{
    rect(c,39,142,652,322,27,'#693e37')
    rect(c,39,136,652,322,27,navy,gold)
    rect(c,52,149,626,296,19,'#163990','#ffdd70')
    for(let i=0;i<24;i++) for(const y of [167,425]) circle(c,79+i*25,y,5,i%2?ivory:gold)
    for(let i=0;i<11;i++) rect(c,64,186+i*21,599,1,0,'#ffffff12')
  })
  private desktop=layer(30,127,704,362,c=>{
    rect(c,38,142,689,343,17,'#1e3465')
    rect(c,38,132,689,344,17,'#eefaff',navy)
    rect(c,46,140,673,61,10,'#17294c')
    text(c,'STEAM  ·  라이브러리',74,171,28,ivory,880,'left')
    for(let j=0;j<3;j++) circle(c,628+j*30,169,8,[mint,gold,coral][j])
    for(let j=0;j<2;j++) {
      const y=247+j*80
      rect(c,60,y-35,646,71,10,j?'#204e95':'#dcebf6')
      const skin=j?'#ffa653':'#47bb6e'
      rect(c,70,y-28,62,56,9,j?'#f7eed2':'#225079')
      circle(c,101,y+1,20,skin)
      circle(c,108,y-5,11,ivory)
      circle(c,112,y-6,6,navy)
      circle(c,87,y+7,8,skin,ivory)
      text(c,j?'가짜 멧챠카멜레온':'멧챠 카멜레온',153,y+1,33,j?ivory:navy,910,'left')
      rect(c,563,y-21,121,42,9,j?gold:'#b7cde2')
      text(c,j?'Fake':'원본',623,y+1,25,navy,920)
    }
    rect(c,60,375,646,86,11,navy)
  })
  private cheer=layer(-166,-66,332,132,c=>{
    polygon(c,[-159,28,-128,-2,-157,-45,-70,-36,-39,-63,7,-43,63,-62,77,-36,155,-52,
      130,-1,161,35,88,34,66,60,9,43,-46,61,-79,38],gold,navy,5)
    text(c,'기~특!!',0,2,63,navy,980)
  })
  constructor(private c:Context,private atlas:AtlasManager) {}

  private keycaps(card:ReturnType<typeof quizCard>,launcher:boolean) {
    const c=this.c
    c.save()
    if(launcher) c.translate(1001,541)
    else c.translate(365,301)
    if(card.keys.length===2) text(c,launcher?'→':'·',0,0,launcher?32:54,gold)
    card.keys.forEach(({label,key,buttons,lane,checked,miss},i)=>{
      const x=(i-(card.keys.length-1)/2)*(launcher?238:224)
      const focus=i===card.pending && i>0
      const tint=lane==='left'?mint:coral
      if(key) {
        const done=checked||miss
        if(focus) rect(c,x-99,-31,198,62,16,gold)
        rect(c,x-94,-26,188,52,12,done?navy:focus?ivory:tint,done?tint:ivory)
        rect(c,x-84,-19,38,38,7,done?tint:navy)
        text(c,key,x-65,1,28,done?navy:ivory,950)
        text(c,label,x+(done?5:22),1,32,done?ivory:navy,950)
        if(done) text(c,checked?'✓':'×',x+66,1,30,checked?mint:coral,950)
        return
      }
      if(focus) rect(c,x-99,-55,198,112,23,gold)
      rect(c,x-90,-45,180,95,16,navy)
      rect(c,x-90,-46,180,88,16,checked||miss?navy:focus?ivory:tint,checked?tint:ivory)
      text(c,label,x-(checked||miss?23:0),0,66,checked||miss?ivory:navy,960)
      if(checked||miss) text(c,checked?'✓':'×',x+50,0,44,checked?mint:coral,950)
      text(c,buttons,x,85,30,ivory,890)
    })
    c.restore()
  }

  draw(f:Frame,p:Phrase,rail:boolean) {
    const {c,atlas}=this,{beat}=f
    const local=Math.max(0,beat-p.beat), t=local%4
    const launcher=p.pattern==='C', card=quizCard(f,p)
    const {age,hit,hop}=impact(f,p)
    const rounds=phrasesIn(f.chart,'ch10')
    const blend=launcher?f.practice?1:smooth((beat-rounds.find(r=>r.pattern==='C')!.beat)/1.15):0
    const launch=f.reactions.onBeat(p.beat+11)
    const launched=launcher && local>=11 && launch && launch.grade!=='Miss'
    const frozen=launched && local>=12
    const bob=frozen?0:Math.cos(beat*tau)*4
    const q=Math.min(6,1+Math.floor(Math.max(0,beat-rounds[0].beat)/8))
    atlas.background(c,'ch10')
    if(!launcher) {
      this.board(c)
      text(c,'Q'+q+'    도전! 기특벨',365,212,36,gold,950)
      if(card.complete) {
        text(c,'⭕ 정답!',365,303,76+8*hop,ivory,980)
        for(let i=0;i<9;i++) {
          const y=171+((i*79+age*349)%245)
          rect(c,75+i*70,y,7,15,1,i%2?gold:ivory)
        }
      } else this.keycaps(card,false)
    }
    if(launcher) {
      c.save();c.globalAlpha=blend
      c.fillStyle='#7eaff6'
      c.fillRect(0,0,1280,720)
      for(let i=0;i<4;i++) polygon(c,[740+i*160,0,823+i*160,0,425+i*160,596,342+i*160,596],'#ffffff29')
      rect(c,0,555,1280,38,0,'#3a62b7')
      this.desktop(c)
      const percent=Math.floor(100*clamp((local-2)/8))
      text(c,percent===100?'가짜 멧챠카멜레온 100% 설치 완료!':'가짜 멧챠카멜레온  다운로드  '+percent+'%',
        384,402,27,percent===100?mint:ivory,910)
      meter(c,88,425,589,percent,mint)
      c.restore()
    }
    // Leave the left side of the strip clear for the timing verdict.
    const heading=launcher?518:482
    rect(c,heading-208,80,416,49,23,navy,gold)
    text(c,launcher?'STEAM LAUNCHER?!':'QUIZ ROUND',heading,106,29,gold,950)
    c.save()
    c.beginPath();c.rect(739,78,541,451);c.clip()
    const actor=frozen?'face_cover':launcher?(hit || launched?'launcher_click':'focus'):
      hit?'buzzer_press':t>=1 && t<2?'present_ox':'focus'
    // The entire tabletop is part of the cel. Leave the mouse, paddles
    // and impact hand visible above the lower third.
    const height=frozen?352:390+bob-12*hop
    atlas.draw(c,'ch10-quiz/'+actor,1001,frozen?466:506,height,+(launcher && actor==='focus'))
    c.restore()
    rect(c,743,frozen?465:504,516,frozen?116:75,17,navy,gold)
    if(launcher && card.keys.length) this.keycaps(card,true)
    else {
      const tagline=frozen?'어? 나 딴겜 깔았어?!':launcher?'…?!':
        q%2?'코코야 오늘 에이스인데?!':'진짜 다 맞히네?'
      text(c,tagline,1002,frozen?498:543,34,frozen?gold:ivory,950)
    }
    if(frozen) {
      c.save();c.translate(857,392);c.rotate(-.105)
      const k=.52+.16*smooth((local-12)*5)
      c.scale(k,k);this.cheer(c);c.restore()
      spark(c,1179,204,29,gold)
      spark(c,1140,162,17,ivory)
    }
    for(let i=0;i<6;i++) {
      const jump=frozen?Math.abs(Math.sin(beat*4+i)):hop
      const cheering=hit||frozen
      const pose=cheering?audience[1+(i+Math.floor(local*2))%3]:audience[i%2]
      atlas.draw(c,pose,91+i*115,593-jump*22+bob,106+15*(i%2),i%3,1,1,!!(i%2),.08*Math.sin(beat*5+i))
    }
    if(frozen) {
      text(c,'이렇게 기특할 수가 있어?',1002,547,31,ivory,930)
    }
    const action=frozen?'기~특!!':card.complete?'✓':
      card.keys.map(k=>k.checked?'✓':k.miss?'×':'[ '+k.label+' ]').join(launcher?' → ':' · ')
    response(c,f,p,rail,action,quizKey('left',launcher).label,quizKey('right',launcher).label)
  }
}
