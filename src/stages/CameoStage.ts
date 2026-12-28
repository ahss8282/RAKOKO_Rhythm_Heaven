import type { AtlasManager } from '../engine/AtlasManager'
import type { Cameo } from '../engine/ChartLinter'
import { circle, clamp, ellipse, gold, layer, mint, polygon, rect, smooth, spark, tau, text, type Context } from './Drawing'
import { badge, cueStrip, night, red, sky, white } from './RemixStage'
import type { Frame } from './StageRenderer'

const peach='#ffb35f', marine='#20435c'
const actions:Record<Cameo,[string,string?]>={
  ch03:['6위 환호','7위 좌절'], ch05:['포상!','영차!!'], ch08:['출석'],
  ch09:['달리기'], ch10:['실행','취소'], ch11:['떼창']
}
const people=['expr/idle_sparkle','expr/idle_grin','expr/idle_blank','kimong/hd-success']

export class CameoStage {
  constructor(private c:Context,private atlas:AtlasManager) {
    for(let i=0;i<8;i++) this.soot.set(i,layer(-126,-224,252,224,ctx=>{
      ctx.filter='brightness(68%) saturate(54%)'
      atlas.draw(ctx,'kimong/run',0,0,222,i)
    }))
  }

  draw(f:Frame,id:Cameo) {
    const t=f.beat%8
    switch(id) {
      case 'ch03': this.fortune(f,t);break
      case 'ch05': this.chat(f,t);break
      case 'ch08': this.rollCall(f,t);break
      case 'ch09': this.sprint(f,t);break
      case 'ch10': this.apps(f,t);break
      case 'ch11': this.karaoke(f,t)
    }
    badge(this.c,f,id)
    cueStrip(this.c,f,...actions[id])
  }

  private fortune(f:Frame,t:number) {
    const {c,atlas}=this
    sky(c,'#68d8fb','#fff1b5',495)
    c.save()
    c.beginPath();c.rect(640,0,640,720);c.clip()
    sky(c,'#211a53','#9969be',500)
    c.restore()
    const dim=smooth((t-2.6)/1.1)
    circle(c,170,196+dim*156,67,'#fffaa7')
    circle(c,1100,305-dim*138,62,'#ffeba1')
    circle(c,1076,285-dim*138,59,'#554181')
    for(let i=0;i<14;i++) spark(c,674+i*44,60+(i*73)%254,5+i%6,white)
    for(let i=0;i<22;i++) {
      const x=i*60,h=50+(i*47)%136
      rect(c,x,511-h,56,h,2,i<11?'#74b3cc':'#39345e')
      rect(c,x+8,525-h,30,5,1,i<11?'#b9e9f6':'#f2c483')
    }
    rect(c,0,500,1280,220,0,'#3b3454')
    rect(c,632,0,16,594,0,white)
    rect(c,445,97,390,61,30,night,gold)
    text(c,'오하아사  /  서부 국경선',640,129,30,gold,930)
    for(let i=0;i<2;i++) {
      const x=320+640*i, active=!!i===(t>=3.5)
      const hit=f.reactions.onBeat(i?149:146)
      const ok=hit && hit.grade!=='Miss'
      const y=ok?30*Math.sin(Math.PI*clamp((f.sec-hit.at)/.38)):0
      const accent=i?red:mint
      rect(c,x-140,174,280,74,37,active?accent:night,night)
      text(c,i?'7위   좌절…':'6위   막차!',x,213,38,active?night:white,950)
      ellipse(c,x,523,139,15,'#110e384d')
      atlas.draw(c,ok?i?'kimong/splat':'kimong/hd-success':i?'kimong/barely':'expr/idle_sparkle',
        x,522-y,ok && i?173:243,0,1,1,!i)
      text(c,hit?.grade==='Miss'?'MISS':i?'내일 다시 도전':'오늘의 행운아',x,563,30,accent,940)
    }
  }

  private desk=layer(49,112,732,461,c=>{
    rect(c,52,115,724,454,29,'#101423','#566083')
    circle(c,95,160,9,mint)
    text(c,'양지 가면  /  실시간 채팅 단속',121,161,30,white,900,'left')
    text(c,'MOD',730,160,21,mint,900,'right')
    for(const [i,line] of ['저 오늘 처음 왔어요','잉쨔 한 번만 해 줘요','방장도 같이 영차!!'].entries()) {
      const y=254+114*i, color=[mint,peach,red][i]
      rect(c,77,y-48,675,96,14,'#21293d')
      rect(c,77,y-31,5,62,3,color)
      text(c,['첫방키몽','오늘도맑음','채팅속도위반'][i],112,y-16,20,color,760,'left')
      text(c,line,112,y+18,28,white,820,'left')
    }
  })

  private chat(f:Frame,t:number) {
    const {c,atlas}=this
    sky(c,'#101522','#383460')
    for(let i=0;i<10;i++) polygon(c,[790+52*i,0,811+52*i,0,739+52*i,380,716+52*i,380],'#ffffff08')
    this.desk(c)
    const second=f.reactions.onBeat(157)
    const bob=7*Math.cos(t*tau)
    circle(c,1015,330,195,'#252842','#8c77cf')
    circle(c,1015,330,179,'#3c3361','#62518d')
    atlas.draw(c,second?'rakoko/success':'rakoko/idle',1015,541+bob,410)
    rect(c,764,515,516,80,10,'#101423')
    rect(c,764,514,516,7,3,'#8b78df')
    for(const [i,x] of [880,1159].entries()) {
      const y=582+(i?bob:-bob)
      atlas.draw(c,'kimong/hd-idle',x,y,167,0,1,1,!!i)
      atlas.draw(c,'expr/sun_mask',x+(i?8:-8),y-49,113)
    }
    for(const [i,label] of ['[포상!]','[임차!]','[영차!!]'].entries()) {
      const hit=i===0?f.reactions.onBeat(154):second
      const dt=hit?f.sec-hit.at-(i===2?.085:0):-1
      const show=dt>=0, missed=hit?.grade==='Miss', color=[mint,peach,red][i]
      c.save()
      c.translate(613,254+114*i)
      c.rotate(show?(i===1?.08:-.089):0)
      const k=show?1+.4*Math.exp(-22*dt):.89
      c.scale(k,k)
      rect(c,-111,-38,222,76,10,show?color:night,color)
      rect(c,-104,-31,208,62,6,'transparent',show?night:color)
      text(c,missed?'MISS':label,0,2,38,show?night:color,970)
      c.restore()
    }
  }

  private chair=layer(-102,-218,204,329,c=>{
    const edge='#704033', wood='#d7814d'
    for(const x of [-75,59]) rect(c,x,-200,16,301,6,wood,edge)
    rect(c,-90,-211,180,74,17,'#ffb56a',edge)
    rect(c,-97,-9,194,28,9,'#fbad62',edge)
    rect(c,-75,46,150,14,4,wood,edge)
  })

  private rollCall(f:Frame,t:number) {
    const {c,atlas}=this
    sky(c,'#ffdd9f','#fff3dd')
    for(let i=0;i<16;i++) rect(c,i*84,0,2,720,0,'#ebb88f')
    rect(c,0,430,1280,290,0,'#dc9962')
    rect(c,0,415,1280,25,2,'#a76844')
    rect(c,401,104,478,92,21,'#126963','#815137')
    const count=[162,163,164,165].filter(b=>f.reactions.onBeat(b)).length
    text(c,'오늘의 출석    '+count+' / 3',640,152,46,white,940)
    for(let i=0;i<4;i++) {
      const x=i===3?1390-337*smooth((t-3.4)/1.6):191+i*272
      const row=f.reactions.onBeat(162+i)
      const hop=row?42*Math.sin(Math.PI*clamp((f.sec-row.at)/.42)):0
      ellipse(c,x,558,115,16,'#63372e42')
      if(i<3) this.chair(c,x,457)
      atlas.draw(c,row?.grade==='Miss'?'kimong/glare':row?people[i]:'kimong/hd-idle',
        x,(i===3?541:460)-hop,216,0,1,1,i>=2)
      text(c,i===3?'나도!':String(i+1),x,i===3?272:508,31,'#542936',950)
    }
    // The fourth lunch is on the floor beside the three occupied seats.
    if(t>4) {
      const x=1260-309*smooth(t-4)
      rect(c,x-45,514,104,54,12,white,night)
      rect(c,x-49,513,112,18,8,red,night)
      rect(c,x-6,510,20,61,5,'#f99834')
    }
  }

  private station=layer(-247,-196,494,221,c=>{
    for(const x of [-156,134]) {
      rect(c,x,-167,23,173,0,'#27646c',night)
      rect(c,x-22,-99,68,104,9,'#f9d79f',night)
      rect(c,x-14,-86,52,32,4,marine)
      text(c,'00.0',x+12,-69,17,white)
    }
    rect(c,-235,-183,470,69,8,'#fc704c',night)
    rect(c,-235,-133,470,10,0,'#ffde76')
    text(c,'★   BONGNU   OIL   ★',0,-154,29,'#fffbd4',950)
    rect(c,-210,4,420,14,5,'#ffc992',night)
  })

  private soot=new Map<number,ReturnType<typeof layer>>()
  private sprint(f:Frame,t:number) {
    const {c,atlas}=this
    sky(c,'#535394','#fd9476',356)
    circle(c,640,255,152,'#ffe28b')
    for(let i=0;i<6;i++) rect(c,460,222+i*25,360,3+i*2,0,'#ffa373')
    polygon(c,[0,359,0,230,111,263,235,171,504,308,642,275,767,308,907,202,1196,293,1280,219,1280,359],'#855583')
    rect(c,0,347,1280,373,0,'#fcb870')
    this.station(c,271,360)
    this.station(c,1009,360)
    rect(c,0,391,1280,329,0,'#363852')
    rect(c,0,400,1280,8,0,peach)
    for(let i=0;i<10;i++) rect(c,i*170-t*220%170,550,99,12,1,'#ffe89a')
    rect(c,393,104,494,63,31,night)
    text(c,'주유소  2곳     /     차량  0대',640,138,33,peach,950)
    const puff=clamp(t/1.72)
    if(puff<1) {
      c.save();c.globalAlpha=1-smooth(puff)
      for(let i=0;i<11;i++) circle(c,640+Math.cos(i*2.4)*puff*475,336+Math.sin(i*2.4)*puff*211,96+puff*68,i%2?'#655878':'#4a3b59')
      text(c,'펑!!',640,318,104,gold,980)
      c.restore()
    }
    const step=Math.floor(t*7)
    for(let i=0;i<4;i++) {
      const x=206+i*274+23*(t-4), y=505+36*(i%2)
      const row=f.reactions.onBeat(170+i)
      const leap=row?48*Math.sin(Math.PI*clamp((f.sec-row.at)/.38)):0
      ellipse(c,x,y,112,15,'#14152977')
      for(let j=0;j<3;j++) circle(c,x-103-j*25,y-13-j*7,13-j*3,'#c9bdc984')
      if(row?.grade==='Miss') atlas.draw(c,'kimong/splat',x,y,140)
      else {
        const frame=(step+i)%8
        this.soot.get(frame)!(c,x,y-leap)
        if(leap>1) {
          rect(c,x-69,y-278,138,47,20,night)
          text(c,'후다닥!',x,y-253,27,white,920)
        }
      }
    }
  }

  private apps(f:Frame,t:number) {
    const {c,atlas}=this
    sky(c,'#6384ee','#c4dcff')
    rect(c,118,107,1044,456,27,white,'#27578f')
    rect(c,150,138,980,61,16,'#e3ecfb')
    text(c,'도전! 기특벨    /    플레이할 게임을 선택하세요',640,170,30,marine,920)
    for(let i=0;i<2;i++) {
      const x=i?874:406, color=i?red:mint
      const row=f.reactions.onBeat(i?181:178)
      const active=!!i===(t>=3.45)
      rect(c,x-210,224,420,306,24,active?night:'#e4eaf9',active?color:'#d1def3')
      rect(c,x-67,252,134,127,31,i?'#93c9ff':'#78df93')
      if(i) {
        rect(c,x-38,279,76,78,5,white,marine)
        for(let j=0;j<4;j++) rect(c,x-27,298+j*13,51,4,1,'#6f9eca')
      } else {
        circle(c,x,319,46,'#258260')
        circle(c,x+10,311,26,'#d1fa71')
        circle(c,x+19,307,10,night)
        circle(c,x-20,326,16,'#258260','#b2ffb9',6)
      }
      const label=i?'메모장':'멧챠 카멜레온'
      text(c,label,x,424,36,active?white:night,920)
      const caption=row?.grade==='Miss'
        ? row.wrongLane?(i?'메모장을 켰네 ㅋㅋ 기특해':'게임을 취소했어 ㅋㅋ'):'한 박 놓쳤다!'
        : i?'멧챠 카멜라떼도 취소!':'정답! 게임 실행'
      text(c,caption,x,477,25,active?color:marine)
      circle(c,x+102,285,36,row?.grade==='Miss'?'#adb6c3':color,night,3)
      text(c,i?'✕':'✓',x+102,286,38,night,960)
    }
    atlas.draw(c,'kimong/peek',640,573-8*Math.cos(t*tau),100)
  }

  private karaoke(f:Frame,t:number) {
    const {c,atlas}=this
    const lyric=['라','하','!!!']
    for(let i=0;i<3;i++) {
      const x=216+424*i
      const color=[red,mint,gold][i]
      rect(c,x-214,0,428,720,0,['#963564','#166f75','#6650ae'][i])
      rect(c,x-212,0,6,720,0,night)
      polygon(c,[x-25,0,x+25,0,x+195,577,x-195,577],'#ffffff17')
      const hit=f.reactions.onBeat(186+[0,1,3][i])
      const hop=42*Math.sin(Math.PI*((t+i*.17)%1))
      ellipse(c,x,564,139,16,'#26183970')
      circle(c,x,480-hop,88,color,white,4)
      ellipse(c,x,480-hop,87,24,'transparent','#1d193632',5)
      atlas.draw(c,i===1?'rakoko/success':people[i],x,423-hop,i===1?261:195,0,1,1,i===2)
      text(c,hit?lyric[i]:'♪',x,i===1?66:129,hit?62:47,hit?gold:white,970)
      for(const d of [-1,1]) spark(c,x+d*142,195+hop*2,15,color)
    }
  }
}
