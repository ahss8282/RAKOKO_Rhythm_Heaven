import type { AtlasManager } from '../engine/AtlasManager'
import type { Phrase } from '../engine/ChartLinter'
import { packingOrder } from '../engine/CycleGrid'
import { circle, ellipse, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { dark, ivory, response } from './Part2Hud'
import { impact } from './Part3Hud'
import { phrasesIn } from './Reactions'
import type { Frame } from './StageRenderer'

const edge='#422a2c', gold='#ffcc45', navy='#152642', paper='#fff3ce'
const center=603, left=center-240, hinge=268, depth=258
type Stamp=ReturnType<typeof layer>
type Order=ReturnType<typeof packingOrder>
const drills={
  A:{name:'피규어',prompt:'둘씩 담기',count:2,tint:'#ffc445',line:['일단 돈을 벌어!','그게 어른이야.']},
  B:{name:'휴대폰',prompt:'다섯 번씩',count:5,tint:'#91e5ff',line:['서울대 보낼 거라고!','스카이 보낼 거라고!']},
  C:{name:'맥주병',prompt:'네 번씩',count:4,tint:'#7df7c4',line:['독일 미대 보내 줄 거라고.','저 애들 대학 보내야 돼요.']}
}

function sticker(c:Context,stamp:Stamp,x:number,y:number,scale:number) {
  c.save()
  c.translate(x,y)
  c.scale(scale,scale)
  stamp(c)
  c.restore()
}

// Products are drawn once, centered on their sockets. The figure inside the
// window is the original Kimong cel, also used by the two helpers.
function products(atlas:AtlasManager) {
  const figure=layer(-54,-66,108,132,c=>{
    ellipse(c,1,54,50,10,'#4a254a45')
    polygon(c,[-47,-49,-36,-61,47,-61,37,-49],'#8dd6ff',navy,3)
    polygon(c,[37,-49,47,-61,47,44,37,56],'#26438f',navy,3)
    rect(c,-47,-49,84,105,6,'#3075d6',navy)
    rect(c,-39,-40,68,70,5,'#cef5ff',navy)
    atlas.draw(c,'kimong/hd-success',-5,26,61,1)
    polygon(c,[-37,-38,-17,-38,-37,0],'#ffffff8c')
    rect(c,-46,29,82,26,3,'#d53277')
    text(c,'KIMONG',-5,43,16,'#fff6a4',980)
    spark(c,27,-37,9,'white')
  })
  const phone=layer(-43,-61,86,122,c=>{
    ellipse(c,0,50,42,9,'#21365b42')
    rect(c,-36,-48,72,102,5,navy,dark)
    rect(c,-36,-56,72,99,6,'white',navy)
    rect(c,-26,-51,52,88,8,'#0d1b33')
    rect(c,-22,-46,44,71,5,'#275185')
    polygon(c,[-22,0,22,-34,22,24,-22,24],'#4182bc')
    polygon(c,[-22,18,22,-14,22,24,-22,24],'#69cde1')
    rect(c,-11,-47,22,5,3,navy)
    circle(c,0,31,3,ivory)
    for(let i=0;i<7;i++) rect(c,-14+i*4,46,i%2+1,6,0,'white')
  })
  const bottle=layer(-41,-54,82,108,c=>{
    ellipse(c,3,42,36,9,'#481c2549')
    const glass=c.createLinearGradient(-24,0,24,0)
    for(const [at,color] of [[0,'#542029'],[.32,'#ae5325'],[.62,'#7e331a'],[1,'#3a1621']] as const)
      glass.addColorStop(at,color)
    polygon(c,[-10,-44,10,-44,11,-24,21,-13,24,-4,24,39,18,44,-18,44,-24,39,-24,-4,-21,-13,-11,-24],glass,edge,3)
    rect(c,-13,-48,26,10,3,'#ffbf28',edge)
    for(let i=-8;i<=8;i+=5) rect(c,i,-46,2,5,0,'#fff7ac')
    polygon(c,[-9,-35,9,-31,9,-22,-9,-26],'#ffe39a')
    rect(c,-22,1,44,31,4,'#ffeeb1','#ffc85d')
    circle(c,0,16,13,'#cf4537')
    spark(c,0,16,11,paper)
    rect(c,-17,-11,5,45,3,'#fffbd370')
    rect(c,-12,37,18,3,2,'#f9a44188')
  })
  return {figure,phone,bottle}
}

function slot(order:Order,i:number) {
  const w=480/order.columns,h=depth/order.rows
  // The first row lies closest to the viewer.
  const x=left+w*(i%order.columns+.5),y=hinge+depth-h*(Math.floor(i/order.columns)+.5)
  return {x,y,w,h,stockX:161+(x-center)*.526,stockY:394+(y-397)*.64}
}

function bench(id:keyof typeof drills,items:ReturnType<typeof products>) {
  const order=packingOrder(id), {tint}=drills[id]
  const item=items[order.product as keyof typeof items]
  const suitcase=id==='B', carton=id==='A'
  const rim=suitcase?'#e6eef7':carton?'#ebad65':'#f7d597'
  const line=suitcase?'#415576':edge
  const fixtures=layer(10,85,1258,503,c=>{
    // Metal monitor on the right. Its three products follow the video's order.
    c.save()
    c.translate(1101,166)
    c.rotate(.047)
    rect(c,-155,-70,310,147,10,'#253044',dark)
    rect(c,-147,-62,294,126,6,'#354570','#6a819e')
    text(c,'BOX STATION',0,-40,25,ivory,950)
    const display=[items.figure,items.bottle,items.phone]
    display.forEach((icon,i)=>{
      const x=(i-1)*94
      rect(c,x-42,-20,84,76,7,icon===item?tint:'#293758',icon===item?'white':'#7382a6')
      sticker(c,icon,x,18,icon===items.bottle?.63:.54)
    })
    circle(c,133,71,3,mint)
    c.restore()
    // Time and item counters live on a shipping slip on the raised lid.
    polygon(c,[left-9,hinge,left+5,98,left+475,98,left+489,hinge],rim,line,4)
    polygon(c,[left+6,104,left+474,104,left+475,112,left+5,112],'#ffffff91')
    rect(c,396,120,414,130,10,navy,line)
    rect(c,410,132,96,33,7,tint)
    text(c,'택배 포장',458,150,19,navy,940)
    text(c,'진행도',677,150,18,'#c4d8ec')
    text(c,order.title.replace(' 포장',''),414,198,id==='A'?29:32,ivory,920,'left')
    rect(c,414,225,377,8,4,'#455372')
    for(const x of [375,831]) {
      circle(c,x,138,5,line)
      circle(c,x,231,5,line)
    }
    // Empty wells carry a faint image of the item, visible before the tap.
    rect(c,343,268,527,292,16,'#56352a47')
    rect(c,349,257,508,290,10,rim,line)
    for(let i=0;i<order.taps.length;i++) {
      const {x,y,w,h}=slot(order,i)
      rect(c,x-w/2+3,y-h/2+3,w-6,h-6,6,suitcase?'#adbbcb':'#b88454',line)
      rect(c,x-w/2+6,y-h/2+10,w-12,h-16,5,suitcase?'#d5e2ee':'#eac083')
      c.globalAlpha=.18
      sticker(c,item,x,y,.84)
      c.globalAlpha=1
    }
    if(suitcase) {
      rect(c,535,535,136,28,13,navy)
      rect(c,548,535,110,17,7,'#a9bdd0')
      for(const x of [392,787]) rect(c,x,529,29,22,5,'#73859d',navy)
    } else if(!carton) {
      for(const x of [389,787]) text(c,'↑ ↑',x,536,19,line,960)
      text(c,'BONGPANG',center,537,15,line,950)
    }
    // Loose stock sits on the left of the bench.
    rect(c,25,302,271,232,13,'#dedacb','#beb7a6')
    rect(c,30,307,261,222,10,'#f5efde')
    rect(c,56,274,211,39,9,navy)
    text(c,'오구라함마  ·  12번',162,295,21,ivory,850)
    for(let i=0;i<order.taps.length;i++) {
      const {stockX,stockY}=slot(order,i)
      ellipse(c,stockX,stockY+22,18,5,'#795e3821')
    }
    rect(c,36,484,248,37,8,'#e1d9c5')
    text(c,'포장 완료',92,504,19,navy,840)
  })
  const front=carton?layer(-284,-2,568,46,c=>{
    polygon(c,[-253,0,253,0,280,39,-280,39],rim,line,3)
    text(c,'BONGPANG',0,21,19,line,950)
    for(const x of [-207,207]) text(c,'↑ ↑',x,21,19,line,960)
  }):undefined
  const lid=layer(-257,0,514,275,c=>{
    rect(c,-252,1,504,269,10,rim,line)
    rect(c,-242,10,484,249,5,'#ffffff26',line)
    if(carton) {
      rect(c,-251,127,502,15,0,'#fff0b5')
      rect(c,-29,4,58,262,1,'#ffe098')
    }
    rect(c,-161,51,322,168,13,ivory,line)
    text(c,'BONGPANG',0,82,24,navy,950)
    text(c,'포장을 완료했습니다',0,128,30,'#17604e',940)
    text(c,'현금 ×15750',0,178,35,navy,970)
    for(const x of [-200,200]) text(c,'↑↑',x,56,29,line,980)
  })
  return {order,fixtures,front,lid,item}
}

const caption=(line:string)=>layer(880,245,397,96,c=>{
  rect(c,889,255,374,62,21,navy)
  polygon(c,[1051,307,1083,337,1099,307],navy)
  rect(c,889,249,374,62,21,ivory,navy)
  polygon(c,[1053,305,1080,328,1096,305],ivory)
  text(c,line,1076,282,line.length>14?24:27,navy,920)
})

export class Bongpang {
  private readonly orders:Record<keyof typeof drills,ReturnType<typeof bench>>
  private readonly lines:Record<keyof typeof drills,Stamp[]>
  private readonly news:Stamp
  private readonly pointer=layer(-4,-4,49,57,c=>{
    polygon(c,[0,0,35,27,20,29,28,43,19,48,11,32,1,42],'white',navy,4)
  })

  constructor(private c:Context,private atlas:AtlasManager) {
    const items=products(atlas)
    this.orders={A:bench('A',items),B:bench('B',items),C:bench('C',items)}
    this.lines={A:drills.A.line.map(caption),B:drills.B.line.map(caption),C:drills.C.line.map(caption)}
    this.news=layer(-301,-134,602,268,c=>{
      rect(c,-296,-126,592,255,10,navy)
      rect(c,-295,-131,590,247,10,ivory,navy)
      rect(c,-277,-114,554,48,5,navy)
      text(c,'그 다음날   ·   BBS',-255,-89,25,gold,900,'left')
      rect(c,-275,-49,149,145,5,'#8ad0d5')
      atlas.draw(c,'hamma/idle',-183,63,108)
      for(let i=0;i<2;i++) sticker(c,items.bottle,-251+i*35,25-i*8,.67)
      rect(c,-275,52,149,44,4,'#e4ac64',edge)
      text(c,'BONGPANG',-201,75,19,edge,950)
      text(c,'눈물 젖은 맥주병',73,-16,37,navy,970)
      text(c,'두 아이의 엄마, 오늘도 봉팡 출근',73,30,24,navy,780)
      text(c,'잠깐만 이거 뭐야?',73,77,28,'#bf344e',950)
    })
  }

  draw(f:Frame,p:Phrase,rail:boolean) {
    if(p.pattern==='cut') return
    const {c,atlas}=this,{beat,chart,reactions:r}=f
    const {order,fixtures,front,lid,item}=this.orders[p.pattern]
    const {taps}=order, drill=drills[p.pattern]
    const {hop,miss,hit,age}=impact(f,p)
    const local=Math.max(0,beat-p.beat)
    const orders=phrasesIn(chart,'bongpang')
    const full=r.shipments.has(p.beat)
    const last=p.beat+taps[taps.length-1]
    const over=!!r.onBeat(last)
    const end=!f.practice && p===chart.phrases.at(-1) && f.sec>=chart.length*f.beatSec
    const bob=4*Math.sin(beat*tau)
    const first=chart.notes.findIndex(n=>n.beat===p.beat+taps[0])
    const cells=taps.map((_,i)=>r.events.get(first+i))
    const filled=cells.filter(row=>row && row.grade!=='Miss').length
    atlas.background(c,'bongpang')
    fixtures(c)
    const time=(Math.max(0,p.length-local)*f.beatSec).toFixed(1)
    text(c,'남은 시간 '+time+'초',578,150,17,ivory)
    text(c,full?'✓ 1/1':'0/1',752,150,23,full?mint:ivory,900)
    text(c,filled+' / '+taps.length,789,197,36,full?mint:drill.tint,960,'right')
    if(filled) rect(c,414,225,377*filled/taps.length,8,4,full?mint:drill.tint)
    text(c,r.shipments.size+' / '+orders.length+' 건',223,504,21,navy,910)

    atlas.draw(c,'kimong/'+(miss?'barely':hit?'hd-success':'hd-idle'),111,264+bob-hop*11,117,1)
    atlas.draw(c,miss?'kimong/glare':hit?'expr/idle_sparkle':'kimong/peek',234,263-bob-hop*12,hit?104:84)
    const pose=end?'shock':full?'cheer':miss?'miss':hit?'pack':'idle'
    c.save()
    c.beginPath();c.rect(920,327,360,275);c.clip()
    atlas.draw(c,'hamma/'+pose,1094,606+bob-hop*7,265,0,1,1,false,.025*hop)
    c.restore()
    this.lines[p.pattern][orders.indexOf(p)%2](c)

    // The animated cursor travels from the loose stack to the next socket.
    // Do not award the item until Judgement reports an actual successful tap.
    const next=cells.findIndex(row=>!row)
    const moving=next>=0 && taps[next]-local<=1
    for(let i=taps.length-1;i>=0;i--) {
      const row=cells[i]
      const {x,y,w,h,stockX,stockY}=slot(order,i)
      if(row && row.grade!=='Miss') {
        const pop=Math.sin(Math.PI*smooth((f.sec-row.at)/.23))
        sticker(c,item,x,y-5*pop,(order.rows===3?.81:.94)+pop*.065)
        continue
      }
      if(row) {
        rect(c,x-w/2+5,y-h/2+5,w-10,h-10,6,'#bb354955','#c83158')
        text(c,'×',x,y,47,'#a42047',960)
      }
      if(i===next && moving) continue
      sticker(c,item,stockX,stockY,.52)
    }
    if(moving) {
      const {x,y,w,h,stockX,stockY}=slot(order,next)
      const remaining=taps[next]-local
      const fly=smooth((1-remaining)*1.14)
      const u=x+(stockX-x)*(1-fly)
      const v=y+(stockY-y)*(1-fly)-65*Math.sin(fly*Math.PI)-13*fly
      const accent=remaining<.23?mint:gold
      rect(c,x-w/2+4,y-h/2+4,w-8,h-8,8,navy)
      rect(c,x-w/2+9,y-h/2+9,w-18,h-18,6,accent)
      sticker(c,item,u,v,.52+.29*fly)
      this.pointer(c,u+12,v+5)
    } else if(next>=0) {
      const {stockX,stockY}=slot(order,next)
      const previous=slot(order,Math.max(next-1,0))
      const back=next?smooth((local-taps[next-1])/.85):1
      this.pointer(c,previous.x+(stockX-previous.x)*back+12,previous.y+(stockY-previous.y)*back+5)
    }
    if(hit && !full && age<.26) {
      const {x,y}=slot(order,r.last!.slot)
      for(const d of [-1,1]) spark(c,x+d*(31+11*hop),y-29*hop,9+9*hop,ivory)
    }
    // Side flaps tuck first. The lid hinges over the actual filled tray.
    const elapsed=full?f.sec-r.onBeat(last)!.at:0
    const fold=smooth((elapsed-.11)/.25)
    if(front && fold<1) {
      const tuck=smooth(elapsed/.16)
      for(const d of [-1,1]) {
        const x=center+d*254, tip=x+d*(42-155*tuck)
        polygon(c,[x,271,tip,286,tip,510,x,526],'#edba79',edge)
      }
      c.save()
      c.translate(center,543);c.scale(1,.63-2.9*smooth((elapsed-.17)/.16))
      front(c)
      c.restore()
    }
    if(fold>0) {
      c.save()
      c.translate(center,hinge);c.scale(1,fold)
      lid(c)
      c.restore()
    }
    if(end) {
      c.save()
      c.translate(center-6,386);c.rotate(-.027)
      this.news(c)
      text(c,'포장 '+r.shipments.size+' / '+orders.length,193,-88,24,mint,920)
      c.restore()
    }
    const count=next<0?0:next%drill.count
    const action=end?'그 다음날…':over?full?'포장 완료!':'빈칸이 있어요':miss?'다음 칸!':
      moving?drill.name+'   '+(count+1)+' / '+drill.count:drill.prompt
    response(c,f,p,rail,action,'담기')
  }
}
