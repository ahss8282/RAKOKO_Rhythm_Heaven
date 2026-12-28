import type { AtlasManager } from '../engine/AtlasManager'
import type { Frame } from './StageRenderer'
import { sheetIndex, survey, type Review } from './ch04_ecology'
import { keyGuide, keyLabels } from './KeyGuides'
import { clamp, circle, ellipse, gold, layer, rect, smooth, spark, tau, text, type Context } from './Drawing'

const blue='#1A73E8', ink='#22333a', green='#00C882', purple='#7C4DFF', dark='#161922', amber='#FFB736'
const review={
  reward:{label:'미자',stamp:'미자키몽!',angle:-6,color:green,print:'#08794c',bg:'#E6F4EA'},
  imcha:{label:'성인',stamp:'성인키몽!',angle:8,color:purple,print:'#5930bc',bg:'#F1ECFF'},
  yeongcha:{label:'익명',stamp:'익명 보호!',angle:-9,color:dark,print:'#5e4219',bg:'#fff4d7'}
}
const kinds:Review[]=['reward','imcha','yeongcha']

function outcome(f:Frame,base:number,kind:Review) {
  const a=f.reactions.onBeat(base+2), b=f.reactions.onBeat(base+3)
  const miss=a?.grade==='Miss'||b?.grade==='Miss'
  const complete=!!a && !miss && (kind!=='yeongcha' || !!b)
  const first=!!a && a.grade!=='Miss'
  return {miss,complete,event:b??a,first,second:first && !b && kind==='yeongcha'}
}

function symbol(c:Context,kind:Review,x:number,y:number,r:number) {
  c.save();c.translate(x,y)
  if(kind==='reward') {
    circle(c,0,0,r*.57,gold)
    for(let i=0;i<10;i++) {
      c.rotate(tau/10)
      rect(c,-r*.075,-r,r*.15,r*.3,r*.075,'#F9AA19')
    }
  } else if(kind==='imcha') {
    c.fillStyle='#C5AEFF'
    c.beginPath()
    c.arc(0,0,r,0,1.5*Math.PI)
    c.bezierCurveTo(-.3*r,-.3*r,.3*r,.3*r,r,0)
    c.closePath()
    c.fill()
    spark(c,r*.72,-r*.64,r*.29,'white')
  } else {
    rect(c,-r,-r,r*2,r*2,3,dark)
    rect(c,-r*.59,-2,1.18*r,4,1,amber)
  }
  c.restore()
}

// Only the last judgment in a row adds a vote, even for two-tap responses.
// Interpolate from the preceding tally using audio time so dropped frames,
// replays, practice resets and the main chart all show the same ratio.
export function surveyTally(f:Frame) {
  const counts={reward:0,imcha:0,yeongcha:0}
  let total=0, last:Review|undefined, at=-Infinity
  for(const [i,event] of f.reactions.events) {
    if(event.chapter!=='ch04') continue
    const beat=f.chart.notes[i].beat
    const kind=survey[sheetIndex(f.chart,beat)].kind
    if(kind==='yeongcha' && beat%4!==3) continue
    counts[kind]++
    total++
    last=kind
    at=event.at
  }
  const progress=smooth((f.sec-at)/.19)
  const ratios=kinds.map(kind=>{
    const from=(counts[kind]-Number(kind===last))/Math.max(1,total-1)
    return from+(counts[kind]/Math.max(1,total)-from)*progress
  })
  return {counts,total,ratios}
}

export class FieldNote {
  private flashed?:object
  private flashFrames=0
  constructor(private c:Context,private atlas:AtlasManager) {}

  private card=layer(-421,-139,842,286,c=>{
    c.shadowBlur=2;c.shadowColor='#32476333';c.shadowOffsetY=4
    rect(c,-390,-110,780,220,18,'white','#b9cbd3')
  })

  // The sheet chrome is already in the background. Cache the six pages of
  // response cells above the row tint and below the selection and redactions.
  private pages=Array.from({length:survey.length/4},(_,page)=>layer(36,172,697,249,c=>{
    for(let i=0;i<4;i++) {
      const n=4*page+i, row=survey[n], cy=203+i*62
      const {color,label,print}=review[row.kind]
      text(c,String(n+1).padStart(2,'0'),48,cy+1,14,ink,700)
      rect(c,59,cy-16,52,32,7,color)
      text(c,label,85,cy+1,17,row.kind==='reward'?dark:'white',900)
      for(const [j,s] of [row.job,row.source,row.detail].entries()) {
        c.font=(j===0?'820 19px':'680 18px')+' "Pretendard Variable", sans-serif'
        c.fillStyle=j===0?print:ink;c.textAlign='left';c.textBaseline='middle'
        c.fillText(s,[127,332,484][j],cy+1,[184,131,237][j])
      }
    }
    c.fillStyle='#d8e1df'
    for(const x of [116,321,473,732]) c.fillRect(x,173,1,247)
    for(const y of [234,296,358,420]) c.fillRect(36,y,697,1)
  }))

  draw(f:Frame) {
    const {c,atlas}=this
    atlas.background(c,'ch04')
    const beat=Math.max(0,f.beat), base=4*Math.floor(beat/4), t=beat-base
    const index=sheetIndex(f.chart,beat), row=survey[index], kind=row.kind
    const {event,miss,complete,first,second}=outcome(f,base,kind)
    const age=event?Math.max(0,f.sec-event.at):Infinity, pulse=Math.exp(-(t%1)*6)
    const {color,print,bg,stamp}=review[kind], urgent=kind==='yeongcha'
    const jolt=complete && urgent?5*(1-clamp(age/.26)):0
    if(urgent && complete && this.flashed!==event) {
      this.flashed=event
      this.flashFrames=2
    }
    c.save()
    if(jolt) c.translate(jolt*Math.cos(age*98),jolt*.52*Math.sin(age*73))
    this.cells(f,index,base)
    c.save()
    c.translate(437,f.practice?513:545)
    const scale=.965+.035*smooth(t/.2)
    c.scale(scale,scale*(f.practice?.72:1))
    this.card(c)
    rect(c,-389,-109,12,218,6,color)
    rect(c,-360,-89,urgent?202:158,40,9,kind==='imcha'?purple:bg)
    symbol(c,kind,-337,-69,13)
    text(c,stamp+(urgent?'! ×2':''),-313,-68,23,kind==='imcha'?'white':print,940,'left')
    text(c,'응답 '+String(index+1).padStart(2,'0')+' / 24',urgent?-141:-185,-68,19,'#65777e',760,'left')
    text(c,row.job,-356,-19,28,ink,850,'left')
    text(c,row.detail,-356,18,25,print,740,'left')
    if(urgent && first) this.redact(-20,'익명!',second?age:Infinity)
    if(urgent && complete) this.redact(18,'보호!',age)
    for(let i=0;i<4;i++) {
      const hit=i>1 && (i===2 || urgent)
      const lit=i===Math.floor(t), x=11+39*i
      const mark=f.reactions.onBeat(base+i)
      circle(c,x,-70,lit?17+pulse*2:15,lit?print:bg,lit?color:'white')
      text(c,mark?mark.grade==='Miss'?'×':'✓':hit?kind==='reward'?'L':'R':i<2?String(i+1):'·',
        x,-69,18,lit?'white':print,900)
    }
    keyGuide(c,f,-259,71,'left',kind==='reward',green)
    keyGuide(c,f,-41,71,'right',kind!=='reward',urgent?amber:'#C5AEFF')
    if(complete) this.stamp(kind,age)
    else {
      rect(c,157,-79,210,158,14,miss?'#f2f3f7':bg)
      const msg=miss?event?.wrongLane?'반대쪽!':'MISS':second?'한 번 더!':stamp+(urgent?'!':'')
      text(c,msg,262,-20,urgent?33:37,miss?'#576272':print,950)
      text(c,miss?'다음 응답으로':kind==='reward'?keyLabels.left:keyLabels.right+(urgent?' ×2':''),262,30,24,ink)
    }
    c.restore()
    this.donut(f)
    this.judge(f,kind,complete,miss,pulse,index,age)
    c.restore()
    if(this.flashFrames>0) {
      c.fillStyle=this.flashFrames===2?'#ffffff80':'#ffffff42'
      c.fillRect(0,0,1280,720)
      this.flashFrames--
    }
  }

  private cells(f:Frame,index:number,base:number) {
    const c=this.c, start=index-index%4
    for(let i=0;i<4;i++) {
      const n=start+i, row=survey[n], active=n===index, cy=203+i*62
      const {bg,stamp,print}=review[row.kind]
      const {miss,complete,second}=outcome(f,base+4*(n-index),row.kind)
      if(active || complete) rect(c,37,cy-30,802,60,0,bg)
      const result=miss?'MISS':complete?stamp:second?'1 / 2':active?'심사 중':'대기'
      text(c,result,786,cy+1,18,miss?'#b62332':complete?print:active?blue:'#738289',800)
    }
    this.pages[start/4](c)
    for(let i=0;i<4;i++) {
      const n=start+i, cy=203+i*62
      if(survey[n].kind!=='yeongcha') continue
      const {first,complete}=outcome(f,base+4*(n-index),'yeongcha')
      if(first) rect(c,123,cy-12,343,24,3,'#090b10')
      if(complete) rect(c,480,cy-12,245,24,3,'#090b10')
    }
    const cy=203+(index-start)*62
    c.strokeStyle=blue;c.lineWidth=3
    c.strokeRect(36,cy-31,804,62)
    rect(c,835,cy+26,10,10,1,blue,'white')
  }

  private redact(y:number,label:string,age:number) {
    const c=this.c
    c.save();c.translate(-135,y)
    const kick=Math.exp(-age*27)
    c.scale(1+kick*.045,1+kick*.31)
    rect(c,-225,-17,450,34,3,'#07080b')
    rect(c,-221,-14,5,28,1,amber)
    text(c,'██████',-113,0,25,'#17191f')
    text(c,label,183,1,21,amber,950)
    c.restore()
  }

  private stamps={
    reward:layer(-92,-92,184,184,c=>{
      circle(c,0,0,86,'#fffdf4',green,8)
      circle(c,0,0,74,'transparent',gold,5)
      symbol(c,'reward',0,-36,27)
      for(let i=-1;i<2;i++) circle(c,16*i,54,3,green)
    },2),
    yeongcha:layer(-105,-56,210,112,c=>{
      rect(c,-102,-53,204,106,8,dark,amber)
      rect(c,-94,-45,188,90,4,'transparent',amber)
      for(let i=-5;i<=5;i++) for(const dy of [-32,32]) rect(c,14*i-4,dy-2,8,4,0,amber)
    },2),
    imcha:layer(-97,-72,194,144,c=>{
      rect(c,-94,-69,188,138,32,'#44248e',purple)
      rect(c,-87,-62,174,124,26,'transparent','#C5AEFF')
      symbol(c,'imcha',0,-28,25)
      for(const d of [-1,1]) spark(c,d*51,-25,9,'#C5AEFF')
    },2)
  }

  private stamp(kind:Review,age:number) {
    const c=this.c, sunny=kind==='reward', privacy=kind==='yeongcha'
    c.save()
    const {stamp,angle}=review[kind]
    c.translate(259,2);c.rotate(angle*Math.PI/180)
    const k=1+(privacy?.25:.15)*Math.exp(-age*16)
    c.scale(k,k)
    if(age<.38) for(let i=0;i<16;i++) {
      const a=tau*i/16, d=84+age*173+(i%3)*7
      c.globalAlpha=1-clamp((age-.18)/.2)
      if(sunny) spark(c,Math.cos(a)*d,Math.sin(a)*d,10,gold)
      else circle(c,Math.cos(a)*d,Math.sin(a)*d*.69,2+i%5,privacy?amber:purple)
    }
    c.globalAlpha=1
    this.stamps[kind](c)
    if(sunny) text(c,stamp,0,18,31,'#008455',960)
    else if(privacy) text(c,stamp,0,1,38,amber,960)
    else text(c,stamp,0,24,39,'white',960)
    c.restore()
  }

  private donut(f:Frame) {
    const {counts,total,ratios}=surveyTally(f), c=this.c
    rect(c,861,105,378,114,16,'white','#c4dfd2')
    text(c,'성인 비율',882,142,22,ink,800,'left')
    text(c,Math.round(ratios[1]*100)+'%',985,142,33,review.imcha.print,940,'left')
    let angle=-tau/4
    const ring=(begin:number,end:number,color:string,width:number)=>{
      c.beginPath();c.arc(1174,162,39,begin,end)
      c.lineWidth=width;c.strokeStyle=color;c.stroke()
    }
    ring(0,tau,'#edf2f0',13)
    for(const [i,kind] of kinds.entries()) {
      const {color,label}=review[kind], x=887+i*79
      circle(c,x,187,5,color)
      text(c,label+' '+counts[kind],x+10,188,16,ink,740,'left')
      const end=angle+tau*ratios[i]
      if(end>angle) {
        ring(angle,end,color,13)
        if(i===2) ring(angle,end,amber,3)
      }
      angle=end
    }
    text(c,total+'건',1174,163,18,ink,900)
  }

  private judge(f:Frame,kind:Review,complete:boolean,miss:boolean,pulse:number,index:number,age:number) {
    const {c,atlas}=this
    const pose=miss?'squint':complete?age<.22?'nod':'smile':f.beat%4>=1?'squint':'read'
    const dip=pose==='nod'?10*Math.sin(Math.PI*age/.22):0
    atlas.draw(c,'ch04-review/'+pose,1050,546,265-dip-pulse*3)
    for(const side of [-1,1]) {
      const jump=complete && kind==='reward'?38*Math.sin(Math.PI*clamp(age/.39)):0
      const x=1050+side*100, bottom=642-10*pulse-jump
      const name=miss?'kimong/glare':!complete?'kimong/hd-idle':kind==='reward'?'kimong/hd-success':
        kind==='imcha' && side<0?'kimong/barely':'expr/idle_grin'
      ellipse(c,x,644,67,10,'#335d4833')
      atlas.draw(c,name,x,bottom,123,Math.floor(f.beat*4),1,1,side===1)
    }
    const event=f.reactions.last
    const msg=miss
      ? event?.wrongLane?'옆 칸에 꾹 찍었네 ㅋㅋ 기특해':'어라? 다시 볼까요?'
      : complete?survey[index].quip:'어디 한번 볼까요?'
    rect(c,880,229,340,43,20,'white','#b3d8c3')
    text(c,msg,1050,252,22,review[kind].print,850)
    if(event && f.sec-event.at<.4 && !f.practice?.demo) {
      rect(c,983,559,134,36,17,miss?'#b62332':'#146141')
      text(c,event.wrongLane?'MISS · 방향':event.grade.toUpperCase(),1050,578,16,'white',920)
    }
  }
}
